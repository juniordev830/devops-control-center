import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/server.js';

async function start(t) {
  const app = createApp([
    { id: 11, repository: 'demo-a', status: 'success', durationSeconds: 1 },
    { id: 12, repository: 'demo-b', status: 'failure', durationSeconds: 2 },
  ]);
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    app.close(error => error ? reject(error) : resolve());
  }));
  const port = app.address().port;
  return path => fetch(`http://127.0.0.1:${port}${path}`, {
    signal: AbortSignal.timeout(3000),
  });
}

test('pipeline listing rejects duplicated scalar query fields over HTTP', async t => {
  const get = await start(t);
  for (const [name, values] of Object.entries({
    repository: 'repository=demo-a&repository=demo-b',
    status: 'status=success&status=failure',
    limit: 'limit=1&limit=1',
    offset: 'offset=0&offset=1',
  })) {
    const res = await get('/api/pipelines?' + values);
    const body = await res.json();
    assert.equal(res.status, 400, name);
    assert.deepEqual(body, { error: `duplicate parameter: ${name}` });
  }
});

test('summary rejects ambiguous repository but keeps single filters', async t => {
  const get = await start(t);
  const repeated = await get('/api/summary?repository=demo-b&repository=demo-a');
  const rejected = await repeated.json();
  assert.equal(repeated.status, 400);
  assert.deepEqual(rejected, { error: 'duplicate parameter: repository' });

  const one = await get('/api/summary?repository=demo-b&unused=a&unused=b');
  const body = await one.json();
  assert.equal(one.status, 200);
  assert.deepEqual(body.counts, { success: 0, failure: 1, running: 0 });
  assert.equal(body.successRate, 0);
});
