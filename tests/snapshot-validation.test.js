import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/server.js';

const row = { repository: 'synthetic/api', status: 'success' };

for (const [description, fixture] of [
  ['non-array', new Set([row])],
  ['null row', [null]],
  ['missing repository', [{ status: 'success' }]],
  ['non-string repository', [{ repository: 17, status: 'success' }]],
  ['blank repository', [{ repository: '   ', status: 'success' }]],
  ['unknown status', [{ ...row, status: 'SYNTHETIC_UNKNOWN' }]],
  ['negative duration', [{ ...row, durationSeconds: -1 }]],
  ['non-finite duration', [{ ...row, durationSeconds: Infinity }]],
  ['non-numeric duration', [{ ...row, durationSeconds: '2' }]],
  ['non-positive ID', [{ ...row, id: 0 }]],
  ['unsafe ID', [{ ...row, id: Number.MAX_SAFE_INTEGER + 1 }]],
  ['string ID', [{ ...row, id: '7' }]],
  ['non-JSON metadata', [{ ...row, metadata: { sample: 1n } }]],
]) {
  test('rejects ' + description + ' in the fixture before exposing an HTTP server', () => {
    assert.throws(() => createApp(fixture), error => {
      assert.equal(error.name, 'TypeError');
      assert.match(error.message, /^invalid demo snapshot:/);
      assert.doesNotMatch(error.message, /SYNTHETIC_UNKNOWN|synthetic\/api/);
      return true;
    });
  });
}

test('rejects cyclic metadata at startup instead of failing to serialize a response', () => {
  const metadata = {};
  metadata.self = metadata;
  assert.throws(() => createApp([{ ...row, metadata }]), {
    name: 'TypeError', message: 'invalid demo snapshot: rows must be JSON serializable',
  });
});

test('safe integer IDs, summary-only rows and a zero duration survive round-trip', async t => {
  const fixture = [
    { ...row, id: Number.MAX_SAFE_INTEGER, durationSeconds: 0, metadata: { labels: ['sample'] } },
    { ...row, id: null },
    { ...row },
  ];
  const server = createApp(fixture).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const root = 'http://127.0.0.1:' + server.address().port;
  const detail = await fetch(root + '/api/pipelines/' + Number.MAX_SAFE_INTEGER);
  assert.equal(detail.status, 200);
  assert.deepEqual((await detail.json()).pipeline, fixture[0]);
  const listing = await fetch(root + '/api/pipelines');
  assert.deepEqual((await listing.json()).pipelines, fixture);
  const summary = await fetch(root + '/api/summary');
  assert.equal((await summary.json()).total, 3);
  const unsafe = await fetch(root + '/api/pipelines/9007199254740992');
  assert.equal(unsafe.status, 400);
  assert.deepEqual(await unsafe.json(), { error: 'invalid pipeline id' });
  assert.equal((await fetch(root + '/health')).status, 200);
});

test('shared-memory metadata cannot change a server snapshot after initialization', async t => {
  const labels = new Uint8Array(new SharedArrayBuffer(2));
  labels.set([7, 9]);
  const fixture = [{ ...row, id: 1, metadata: { labels } }];
  const server = createApp(fixture).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const root = 'http://127.0.0.1:' + server.address().port;

  // structuredClone copies the view, but still shares the underlying memory.
  labels.set([11, 13]);
  const detail = await fetch(root + '/api/pipelines/1');
  assert.equal(detail.status, 200);
  assert.deepEqual((await detail.json()).pipeline.metadata.labels, { 0: 7, 1: 9 });
  const list = await fetch(root + '/api/pipelines');
  assert.equal(list.status, 200);
  assert.deepEqual((await list.json()).pipelines[0].metadata.labels, { 0: 7, 1: 9 });
});
