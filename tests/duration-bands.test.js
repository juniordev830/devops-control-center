import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/server.js';

async function start(t) {
  const rows = [
    ...[0, 30, 30.01, 60, 60.01, 300, 300.01, Number.MAX_VALUE, null].map((durationSeconds, i) =>
      ({id: i + 1, repository: 'synthetic/a', status: 'success', durationSeconds, note: 'private-demo'})),
    {id: 10, repository: 'synthetic/a', status: 'failure', durationSeconds: 2},
    {id: 11, repository: 'synthetic/a', status: 'running', durationSeconds: 999},
    {id: 12, repository: 'synthetic/b', status: 'success'},
  ];
  const app = createApp(rows).listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => new Promise(resolve => app.close(resolve)));
  return query => fetch('http://127.0.0.1:' + app.address().port + '/api/duration-bands' + query);
}

test('duration bands account for all measured and missing completed runs with inclusive boundaries', async t => {
  const get = await start(t);
  const response = await get('?repository=%20SYNTHETIC%2Fa%20&status=success');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    demo: true, completed: 9, measured: 8, missing: 1,
    bands: { upTo30: 2, over30To60: 2, over60To300: 2, over300: 2 },
  });
  assert.deepEqual(await (await get('')).json(), {
    demo: true, completed: 11, measured: 9, missing: 2,
    bands: { upTo30: 3, over30To60: 2, over60To300: 2, over300: 2 },
  });
  assert.deepEqual(await (await get('?repository=absent')).json(), {
    demo: true, completed: 0, measured: 0, missing: 0,
    bands: { upTo30: 0, over30To60: 0, over60To300: 0, over300: 0 },
  });
  assert.deepEqual(await (await get('?repository=synthetic%2Fb')).json(), {
    demo: true, completed: 1, measured: 0, missing: 1,
    bands: { upTo30: 0, over30To60: 0, over60To300: 0, over300: 0 },
  });
});

test('duration bands reject unsupported and malformed filters instead of broadening the report', async t => {
  const get = await start(t);
  for (const query of ['?repository=', '?repository=%FF', '?repository=a&repository=b',
    '?status=running', '?status=', '?status=success&status=failure', '?limit=1',
    '?seconds=30', '?repository=' + 'x'.repeat(101)]) {
    const response = await get(query);
    assert.equal(response.status, 400, query);
    assert.equal(typeof (await response.json()).error, 'string');
  }
  assert.equal((await get('?status=failure')).status, 200);
});
