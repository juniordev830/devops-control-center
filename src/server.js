import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const samplePipelines = Object.freeze([
  { id: 101, repository: 'sample-api', status: 'success', durationSeconds: 92 },
  { id: 102, repository: 'sample-web', status: 'failure', durationSeconds: 18 },
  { id: 103, repository: 'sample-worker', status: 'running', durationSeconds: 12 },
]);

export function createApp(pipelines = samplePipelines) {
  // Keep every read on this server tied to its initial demo snapshot.
  const snapshot = structuredClone(pipelines);
  // Only positive integer IDs are addressable through the detail route.
  const ids = new Set();
  for (const { id } of snapshot) {
    if (!Number.isInteger(id) || id <= 0) continue;
    if (ids.has(id)) throw new TypeError(`duplicate pipeline id: ${id}`);
    ids.add(id);
  }
  return createServer((req, res) => {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    let url;
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1');
    } catch {
      res.writeHead(400); res.end(JSON.stringify({ error: 'invalid request target' })); return;
    }
    if (req.method !== 'GET') {
      res.writeHead(405); res.end(JSON.stringify({ error: 'method not allowed' })); return;
    }
    if (url.pathname === '/health') {
      res.end(JSON.stringify({ status: 'ok' })); return;
    }
    if (url.pathname.startsWith('/api/pipelines/')) {
      const rawId = url.pathname.slice('/api/pipelines/'.length);
      if (!/^[1-9]\d*$/.test(rawId)) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'invalid pipeline id' })); return;
      }
      const pipeline = snapshot.find(item => item.id === Number(rawId));
      if (!pipeline) {
        res.writeHead(404); res.end(JSON.stringify({ error: 'pipeline not found' })); return;
      }
      res.end(JSON.stringify({ demo: true, pipeline })); return;
    }
    const isList = url.pathname === '/api/pipelines';
    const isSummary = url.pathname === '/api/summary';
    const scalarParams = isList ? ['repository', 'status', 'limit', 'offset']
      : isSummary ? ['repository'] : [];
    const duplicate = scalarParams.find(name => url.searchParams.getAll(name).length > 1);
    if (duplicate) {
      res.writeHead(400); res.end(JSON.stringify({ error: `duplicate parameter: ${duplicate}` })); return;
    }
    const repository = isList || isSummary
      ? (url.searchParams.get('repository') ?? '').trim().toLowerCase()
      : '';
    const matchesRepository = item => !repository || item.repository.toLowerCase().includes(repository);
    if (isList) {
      const status = url.searchParams.get('status');
      if (status && !['success', 'failure', 'running'].includes(status)) {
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
    res.writeHead(404); res.end(JSON.stringify({ error: 'not found' }));
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(3000, '127.0.0.1', () => console.log('Demo API em http://127.0.0.1:3000'));
}
