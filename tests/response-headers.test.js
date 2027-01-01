import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/server.js';

test('demo snapshots and error responses are marked no-store', async t => {
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const [path, status] of [
    ['/health', 200],
    ['/api/pipelines', 200],
    ['/api/pipelines/101', 200],
    ['/api/summary', 200],
    ['/api/durations', 200],
    ['/api/duration-budget?seconds=60', 200],
    ['/api/pipelines?limit=0', 400],
    ['/api/pipelines/9999', 404],
    ['/missing', 404],
  ]) {
    const response = await fetch(base + path);
    assert.equal(response.status, status, path);
    assert.equal(response.headers.get('cache-control'), 'no-store', path);
    await response.json();
  }
});

test('unsupported methods advertise GET and prevent response storage', async t => {
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const method of ['POST', 'PUT', 'DELETE']) {
    const response = await fetch(base + '/api/pipelines', { method });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { error: 'method not allowed' });
  }
});
