import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';

const base = { repository: 'fixture-api', status: 'success', durationSeconds: 1 };

test('rejects duplicate detail identifiers before listening', () => {
  assert.throws(() => createApp([
    { ...base, id: 7 }, { ...base, id: 7, repository: 'fixture-web' },
  ]), { name: 'TypeError', message: 'duplicate pipeline id: 7' });
});

test('distinct details and summary-only rows remain available', async () => {
  const server = createApp([
    { ...base, id: 7 }, { ...base, id: 8, repository: 'fixture-web' }, base, base,
  ]).listen(0, '127.0.0.1');
  try {
    await new Promise(resolve => server.once('listening', resolve));
    const root = 'http://127.0.0.1:' + server.address().port;
    for (const [id, expected] of [[7, 'fixture-api'], [8, 'fixture-web']]) {
      const response = await fetch(root + '/api/pipelines/' + id);
      assert.equal(response.status, 200);
      assert.equal((await response.json()).pipeline.repository, expected);
    }
    assert.equal((await (await fetch(root + '/api/summary')).json()).total, 4);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
