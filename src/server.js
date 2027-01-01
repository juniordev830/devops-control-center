import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const samplePipelines = Object.freeze([
  { id: 101, repository: 'sample-api', status: 'success', durationSeconds: 92 },
  { id: 102, repository: 'sample-web', status: 'failure', durationSeconds: 18 },
  { id: 103, repository: 'sample-worker', status: 'running', durationSeconds: 12 },
]);

const statuses = ['success', 'failure', 'running'];

function validateSnapshot(pipelines) {
  if (!Array.isArray(pipelines)) throw new TypeError('invalid demo snapshot: expected an array');
  // Reject malformed fixtures before creating a server. The snapshot stays
  // independent of later mutations by the caller.
  let snapshot;
  try {
    snapshot = structuredClone(pipelines);
  } catch {
    throw new TypeError('invalid demo snapshot: rows must be cloneable');
  }
  const byId = new Map();
  for (const [index, row] of snapshot.entries()) {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) {
      throw new TypeError('invalid demo snapshot: expected a row object');
    }
    const { id, repository, status, durationSeconds } = row;
    if (typeof repository !== 'string' || !repository.trim()) {
      throw new TypeError('invalid demo snapshot: repository must be a nonempty string');
    }
    if (!statuses.includes(status)) {
      throw new TypeError('invalid demo snapshot: unsupported status');
    }
    if (durationSeconds != null && (!Number.isFinite(durationSeconds) || durationSeconds < 0)) {
      throw new TypeError('invalid demo snapshot: invalid duration');
    }
    if (id != null) {
      if (!Number.isSafeInteger(id) || id <= 0) {
        throw new TypeError('invalid demo snapshot: invalid pipeline id');
      }
      if (byId.has(id)) throw new TypeError(`duplicate pipeline id: ${id}`);
    }

    // Store the JSON representation, not just a serializability check.
    // Even structuredClone can retain shared backing memory in typed views;
    // materializing JSON here keeps list and detail independent of the caller.
    try {
      snapshot[index] = JSON.parse(JSON.stringify(row));
    } catch {
      throw new TypeError('invalid demo snapshot: rows must be JSON serializable');
    }
    if (id != null) byId.set(id, snapshot[index]);
  }
  return { snapshot, byId };
}

export function createApp(pipelines = samplePipelines) {
  const { snapshot, byId } = validateSnapshot(pipelines);
  return createServer((req, res) => {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    // A later process can serve a different demo snapshot at the same URL.
    res.setHeader('cache-control', 'no-store');
    let url;
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1');
    } catch {
      res.writeHead(400); res.end(JSON.stringify({ error: 'invalid request target' })); return;
    }
    if (req.method !== 'GET') {
      res.setHeader('allow', 'GET');
      res.writeHead(405); res.end(JSON.stringify({ error: 'method not allowed' })); return;
    }
    if (url.pathname === '/health') {
      res.end(JSON.stringify({ status: 'ok' })); return;
    }
    if (url.pathname.startsWith('/api/pipelines/')) {
      const rawId = url.pathname.slice('/api/pipelines/'.length);
      const id = Number(rawId);
      if (!/^[1-9]\d*$/.test(rawId) || !Number.isSafeInteger(id)) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'invalid pipeline id' })); return;
      }
      const pipeline = byId.get(id);
      if (!pipeline) {
        res.writeHead(404); res.end(JSON.stringify({ error: 'pipeline not found' })); return;
      }
      res.end(JSON.stringify({ demo: true, pipeline })); return;
    }
    const isList = url.pathname === '/api/pipelines';
    const isSummary = url.pathname === '/api/summary';
    const isRepositorySummary = url.pathname === '/api/repository-summary';
    const isDurations = url.pathname === '/api/durations';
    const isDurationBudget = url.pathname === '/api/duration-budget';
    const isDurationBands = url.pathname === '/api/duration-bands';
    if (isList || isSummary || isRepositorySummary || isDurations || isDurationBudget || isDurationBands) {
      // URLSearchParams is forgiving: malformed escapes are retained and
      // invalid UTF-8 becomes U+FFFD. Validate the encoded query before
      // interpreting it, without changing valid percent-encoded text.
      try {
        decodeURIComponent(url.search);
      } catch {
        res.writeHead(400); res.end(JSON.stringify({ error: 'invalid query encoding' })); return;
      }
    }
    const scalarParams = isList ? ['repository', 'status', 'limit', 'offset']
      : isDurationBudget ? ['repository', 'status', 'seconds']
      : (isDurations || isDurationBands) ? ['repository', 'status'] : (isSummary || isRepositorySummary) ? ['repository'] : [];
    const duplicate = scalarParams.find(name => url.searchParams.getAll(name).length > 1);
    if (duplicate) {
      res.writeHead(400); res.end(JSON.stringify({ error: `duplicate parameter: ${duplicate}` })); return;
    }
    if (isRepositorySummary && [...url.searchParams.keys()].some(name => !scalarParams.includes(name))) {
      res.writeHead(400); res.end(JSON.stringify({ error: 'unsupported repository summary parameter' })); return;
    }
    if ((isDurations || isDurationBudget || isDurationBands) && [...url.searchParams.keys()].some(name => !scalarParams.includes(name))) {
      res.writeHead(400); res.end(JSON.stringify({ error: 'unsupported duration parameter' })); return;
    }
    const rawRepository = isList || isSummary || isRepositorySummary || isDurations || isDurationBudget || isDurationBands ? url.searchParams.get('repository') : null;
    // An omitted filter means all repositories; an explicitly malformed
    // filter must not silently broaden the query.
    if (rawRepository !== null &&
        (!rawRepository.trim() || /[\x00-\x1f\x7f-\x9f\u2028\u2029]/u.test(rawRepository))) {
      res.writeHead(400); res.end(JSON.stringify({ error: 'invalid repository filter' })); return;
    }
    const repository = (rawRepository ?? '').trim().toLowerCase();
    const matchesRepository = item => !repository || item.repository.toLowerCase().includes(repository);
    if (isList) {
      const status = url.searchParams.get('status');
      if (status !== null && !statuses.includes(status)) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'invalid status' })); return;
      }
      if (repository.length > 100) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'repository filter too long' })); return;
      }
      const limitRaw = url.searchParams.get('limit');
      const offsetRaw = url.searchParams.get('offset');
      if (limitRaw !== null && (!/^[1-9]\d*$/.test(limitRaw) || Number(limitRaw) > 100)) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'limit must be between 1 and 100' })); return;
      }
      if (offsetRaw !== null && (!/^(0|[1-9]\d*)$/.test(offsetRaw) || Number(offsetRaw) > 100000)) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'offset must be between 0 and 100000' })); return;
      }
      const entries = snapshot.filter(item =>
        (!status || item.status === status) &&
        matchesRepository(item)
      );
      const offset = offsetRaw === null ? 0 : Number(offsetRaw);
      const limit = limitRaw === null ? entries.length : Number(limitRaw);
      const page = entries.slice(offset, offset + limit);
      res.end(JSON.stringify({
        demo: true,
        pipelines: page,
        pagination: { total: entries.length, offset, limit: limitRaw === null ? null : limit, hasNext: offset + page.length < entries.length },
      })); return;
    }
    if (isRepositorySummary) {
      if (repository.length > 100) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'repository filter too long' })); return;
      }
      const groups = new Map();
      let total = 0;
      for (const pipeline of snapshot) {
        if (!matchesRepository(pipeline)) continue;
        total++;
        const name = pipeline.repository;
        if (!groups.has(name)) groups.set(name, { repository: name, total: 0, counts: { success: 0, failure: 0, running: 0 } });
        const group = groups.get(name);
        group.total++;
        group.counts[pipeline.status]++;
      }
      const repositories = [...groups.values()].map(group => {
        const completed = group.counts.success + group.counts.failure;
        return { ...group, successRate: completed ? Math.round((group.counts.success / completed) * 10000) / 100 : null };
      }).sort((a, b) => a.repository < b.repository ? -1 : a.repository > b.repository ? 1 : 0);
      res.end(JSON.stringify({ demo: true, total, repositories })); return;
    }
    if (isSummary) {
      if (repository.length > 100) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'repository filter too long' })); return;
      }
      let total = 0;
      const counts = { success: 0, failure: 0, running: 0 };
      for (const pipeline of snapshot) {
        if (!matchesRepository(pipeline)) continue;
        total++;
        if (Object.hasOwn(counts, pipeline.status)) counts[pipeline.status]++;
      }
      const completed = counts.success + counts.failure;
      const successRate = completed ? Math.round((counts.success / completed) * 10000) / 100 : null;
      res.end(JSON.stringify({ demo: true, total, counts, successRate })); return;
    }
    if (isDurations || isDurationBudget || isDurationBands) {
      if (repository.length > 100) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'repository filter too long' })); return;
      }
      const status = url.searchParams.get('status');
      if (status !== null && status !== 'success' && status !== 'failure') {
        res.writeHead(400); res.end(JSON.stringify({ error: 'invalid completed status' })); return;
      }
      const rawBudget = isDurationBudget ? url.searchParams.get('seconds') : null;
      const budgetSeconds = Number(rawBudget);
      if (isDurationBudget && (rawBudget === null || rawBudget !== String(budgetSeconds) || budgetSeconds < 0
          || !Number.isSafeInteger(budgetSeconds))) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'seconds must be a nonnegative safe integer' })); return;
      }
      let completed = 0, measured = 0, average = 0, within = 0;
      let min = Infinity, max = -Infinity;
      const bands = { upTo30: 0, over30To60: 0, over60To300: 0, over300: 0 };
      for (const pipeline of snapshot) {
        if (pipeline.status === 'running' || (status !== null && pipeline.status !== status) || !matchesRepository(pipeline)) continue;
        completed++;
        const duration = pipeline.durationSeconds;
        if (duration == null) continue;
        measured++;
        if (isDurationBudget) {
          if (duration <= budgetSeconds) within++;
          continue;
        }
        if (isDurationBands) {
          if (duration <= 30) bands.upTo30++;
          else if (duration <= 60) bands.over30To60++;
          else if (duration <= 300) bands.over60To300++;
          else bands.over300++;
          continue;
        }
        min = Math.min(min, duration);
        max = Math.max(max, duration);
        // Incremental mean of nonnegative finite durations avoids an overflowing sum.
        average += (duration - average) / measured;
      }
      if (isDurationBudget) {
        res.end(JSON.stringify({
          demo: true, budgetSeconds, completed, measured, missing: completed - measured,
          within, exceeded: measured - within,
          withinRate: measured ? Math.round((within / measured) * 10000) / 100 : null,
        })); return;
      }
      if (isDurationBands) {
        res.end(JSON.stringify({ demo: true, completed, measured, missing: completed - measured, bands })); return;
      }
      res.end(JSON.stringify({
        demo: true, completed, measured, missing: completed - measured,
        minSeconds: measured ? min : null, maxSeconds: measured ? max : null,
        averageSeconds: measured ? average : null,
      })); return;
    }
    res.writeHead(404); res.end(JSON.stringify({ error: 'not found' }));
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(3000, '127.0.0.1', () => console.log('Demo API em http://127.0.0.1:3000'));
}
