import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import { createApp } from '../src/server.js';

// Fixed fictitious input, no dependencies or external network access.
for (const size of [3, 1000, 10000]) {
  const fixture = Array.from({ length: size }, (_, index) => ({
    id: index + 1,
    repository: 'sample-' + (index % 20),
    status: ['success', 'failure', 'running'][index % 3],
    durationSeconds: index % 180,
  }));
  const start = performance.now();
  const server = createApp(fixture).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    console.log(size, 'rows, startup incl. bind:', (performance.now() - start).toFixed(3), 'ms');
    const root = 'http://127.0.0.1:' + server.address().port;
    for (const [name, path] of [
      ['list', '/api/pipelines?limit=10'],
      ['summary', '/api/summary'],
      ['detail', '/api/pipelines/' + size],
    ]) {
      const read = async () => {
        const response = await fetch(root + path, { signal: AbortSignal.timeout(5000) });
        if (!response.ok) throw new Error(name + ' returned ' + response.status);
        const result = await response.json();
        if (name === 'detail' && result.pipeline.id !== size) {
          throw new Error('incorrect detail ID');
        }
      };
      await read(); // warmup
      const times = [];
      for (let index = 0; index < 30; index++) {
        const begin = performance.now();
        await read();
        times.push(performance.now() - begin);
      }
      times.sort((left, right) => left - right);
      const p50 = (times[14] + times[15]) / 2;
      const p95 = times[Math.ceil(times.length * 0.95) - 1];
      console.log(name, 'p50:', p50.toFixed(3), 'ms; p95:', p95.toFixed(3), 'ms');
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}
