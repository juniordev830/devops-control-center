import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/server.js';

test('repository summary groups exact names without exposing individual runs', async t => {
  const app = createApp([
    { id: 1, repository: 'demo-z', status: 'running', durationSeconds: 2, note: 'secret-demo' },
    { id: 2, repository: 'demo-a', status: 'success' },
    { id: 3, repository: 'demo-a', status: 'failure' },
    { id: 4, repository: 'demo-A', status: 'success' },
    { id: 5, repository: '__proto__', status: 'failure' },
  ]).listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => new Promise(resolve => app.close(resolve)));
  const get = query => fetch('http://127.0.0.1:' + app.address().port + '/api/repository-summary' + query);
  const response = await get('?repository=DEMO');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    demo: true, total: 4, repositories: [
      { repository: 'demo-A', total: 1, counts: {success: 1, failure: 0, running: 0}, successRate: 100 },
      { repository: 'demo-a', total: 2, counts: {success: 1, failure: 1, running: 0}, successRate: 50 },
      { repository: 'demo-z', total: 1, counts: {success: 0, failure: 0, running: 1}, successRate: null },
    ],
  });
  const all = await (await get('')).json();
  assert.equal(all.total, 5);
  assert.equal(all.repositories[0].repository, '__proto__');
  assert.equal(all.repositories[0].successRate, 0);
  assert.deepEqual(await (await get('?repository=absent')).json(), {demo: true, total: 0, repositories: []});
  for (const query of ['?repository=', '?repository=%FF', '?repository=a&repository=b', '?limit=1', '?status=success', '?repository='+'x'.repeat(101)]) {
    const invalid = await get(query);
    assert.equal(invalid.status, 400, query);
    await invalid.json();
  }
});
