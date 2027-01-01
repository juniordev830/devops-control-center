import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/server.js';

test('explicit invalid filters do not broaden the list or summary', async t => {
  const server = createApp([
    { id: 1, repository: 'synthetic/api', status: 'success' },
    { id: 2, repository: 'synthetic/web', status: 'failure' },
  ]).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const route of ['/api/pipelines', '/api/summary']) {
    for (const input of ['', '   ', '\t', '\napi', 'api\u0085', 'api\u2028']) {
      const response = await fetch(base + route + '?repository=' + encodeURIComponent(input));
      assert.equal(response.status, 400, JSON.stringify([route, input]));
      assert.deepEqual(await response.json(), { error: 'invalid repository filter' });
    }
  }
  for (const input of ['', ' ', '\t']) {
    const response = await fetch(base + '/api/pipelines?status=' + encodeURIComponent(input));
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'invalid status' });
  }
  const valid = await fetch(base + '/api/pipelines?repository=%20API%20&status=success');
  assert.equal(valid.status, 200);
  assert.deepEqual((await valid.json()).pipelines.map(row => row.id), [1]);
  const unfiltered = await fetch(base + '/api/summary');
  assert.equal((await unfiltered.json()).total, 2);
  const empty = await fetch(base + '/api/pipelines?repository=nonexistent');
  assert.deepEqual((await empty.json()).pipelines, []);
  assert.equal((await fetch(base + '/health')).status, 200);
});

test('malformed URI escapes and UTF-8 cannot silently alter pipeline queries', async t => {
  const server = createApp([
    { repository: 'demo/ação%', status: 'success' },
    { repository: 'demo/\uFFFD', status: 'failure' },
  ]).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const route of ['/api/pipelines', '/api/summary', '/api/durations']) {
    for (const query of ['repository=%FF', 'repository=%C3', 'repository=%GG',
      'repository=%', 'repository=%ED%A0%80', 'reposit%FFory=ação']) {
      const response = await fetch(base + route + '?' + query);
      assert.equal(response.status, 400, route + '?' + query);
      assert.deepEqual(await response.json(), { error: 'invalid query encoding' });
    }
  }
  const valid = await fetch(base + '/api/pipelines?repository=' + encodeURIComponent('ação%'));
  assert.equal(valid.status, 200);
  assert.equal((await valid.json()).pagination.total, 1);
  const replacement = await fetch(base + '/api/pipelines?repository=%EF%BF%BD');
  assert.equal(replacement.status, 200);
  assert.equal((await replacement.json()).pagination.total, 1);
  const healthy = await fetch(base + '/health');
  assert.equal(healthy.status, 200);
});
