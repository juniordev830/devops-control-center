import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/server.js';

const pipelines = [
  { id: 1, repository: 'sample-api', status: 'success', durationSeconds: 17 },
  { id: 2, repository: 'sample-web', status: 'failure', durationSeconds: 21 },
  { id: 3, repository: 'sample-web', status: 'success', durationSeconds: 33 },
  { id: 4, repository: 'sample-worker', status: 'success', durationSeconds: 54 },
];

async function start(t) {
  const server = createApp(pipelines);
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return path => fetch(`http://127.0.0.1:${server.address().port}${path}`);
}

test('gets one pipeline by ID and distinguishes invalid and absent IDs', async t => {
  const get = await start(t);
  const found = await get('/api/pipelines/2');
  assert.equal(found.status, 200);
  assert.deepEqual(await found.json(), { demo: true, pipeline: pipelines[1] });

  for (const [id, status, message] of [
    ['abc', 400, 'invalid pipeline id'],
    ['16', 404, 'pipeline not found'],
  ]) {
    const response = await get(`/api/pipelines/${id}`);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { error: message });
  }
});

test('filters before paginating and marks the last page', async t => {
  const get = await start(t);
  const query = '/api/pipelines?status=success&repository=SAMPLE&limit=2';
  for (const [offset, expected, hasNext] of [
    [0, [pipelines[0], pipelines[2]], true],
    [2, [pipelines[3]], false],
    [3, [], false],
  ]) {
    const response = await get(`${query}&offset=${offset}`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      demo: true,
      pipelines: expected,
      pagination: { total: 3, offset, limit: 2, hasNext },
    });
  }
});

test('rejects pagination values outside the documented ranges', async t => {
  const get = await start(t);
  for (const [query, message] of [
    ['limit=0', 'limit must be between 1 and 100'],
    ['limit=101', 'limit must be between 1 and 100'],
    ['offset=-1', 'offset must be between 0 and 100000'],
    ['offset=100001', 'offset must be between 0 and 100000'],
  ]) {
    const response = await get(`/api/pipelines?${query}`);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: message });
  }
});
