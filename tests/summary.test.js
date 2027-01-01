import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';

test('summarizes runs and combines repository and status filters', async () => {
  const pipelines = [
    { id: 1, repository: 'team/WEB', status: 'success', durationSeconds: 3 },
    { id: 2, repository: 'team/web', status: 'failure', durationSeconds: 2 },
    { id: 3, repository: 'team/api', status: 'running', durationSeconds: 1 },
  ];
  const server = createApp(pipelines).listen(0, '127.0.0.1');
  try {
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const summary = await (await fetch(`${base}/api/summary`)).json();
    assert.deepEqual(summary, {
      demo: true, total: 3, counts: { success: 1, failure: 1, running: 1 }, successRate: 50,
    });
    const filtered = await (await fetch(`${base}/api/pipelines?status=failure&repository=WEB`)).json();
    assert.deepEqual(filtered.pipelines.map(item => item.id), [2]);
    assert.equal((await fetch(`${base}/api/pipelines?repository=${'x'.repeat(101)}`)).status, 400);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('returns a null success rate when no runs are complete', async () => {
  const server = createApp([]).listen(0, '127.0.0.1');
  try {
    await new Promise(resolve => server.once('listening', resolve));
    const summary = await (await fetch(`http://127.0.0.1:${server.address().port}/api/summary`)).json();
    assert.equal(summary.total, 0);
    assert.equal(summary.successRate, null);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('summarizes all matching repositories independently of pagination and status', async () => {
  const server = createApp([
    { repository: 'app/WEB-alpha', status: 'success' },
    { repository: 'app/web-beta', status: 'failure' },
    { repository: 'app/web-beta', status: 'running' },
    { repository: 'app/api', status: 'success' },
  ]).listen(0, '127.0.0.1');
  try {
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/summary`;
    const filtered = await fetch(`${base}?repository=%20WeB%20&limit=1&status=success`);
    assert.equal(filtered.status, 200);
    assert.deepEqual(await filtered.json(), {
      demo: true, total: 3, counts: { success: 1, failure: 1, running: 1 }, successRate: 50,
    });
    const missing = await fetch(`${base}?repository=other`);
    assert.deepEqual(await missing.json(), {
      demo: true, total: 0, counts: { success: 0, failure: 0, running: 0 }, successRate: null,
    });
    const invalid = await fetch(`${base}?repository=${'x'.repeat(101)}`);
    assert.equal(invalid.status, 400);
    assert.deepEqual(await invalid.json(), { error: 'repository filter too long' });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('keeps each demo instance isolated from changes to the source fixture', async () => {
  const fixture = [
    { id: 1, repository: 'synthetic/a', status: 'success', durationSeconds: 8,
      metadata: { tags: ['original'] } },
  ];

  const listen = () => {
    const server = createApp(fixture).listen(0, '127.0.0.1');
    return server;
  };
  const first = listen();
  let second;
  try {
    await new Promise(resolve => first.once('listening', resolve));
    const get = async (server, path) => {
      const base = `http://127.0.0.1:${server.address().port}`;
      const response = await fetch(base + path);
      assert.equal(response.status, 200);
      return response.json();
    };

    const original = await get(first, '/api/pipelines/1');
    fixture[0].status = 'failure';
    fixture[0].metadata.tags[0] = 'second';
    fixture.push({ id: 2, repository: 'synthetic/b', status: 'running', durationSeconds: 4 });
    second = listen();
    await new Promise(resolve => second.once('listening', resolve));
    fixture[0].metadata.tags.push('late');
    fixture.pop();

    const firstList = await get(first, '/api/pipelines');
    assert.deepEqual(firstList.pipelines, [original.pipeline]);
    assert.deepEqual(await get(first, '/api/pipelines/1'), original);
    assert.deepEqual(await get(first, '/api/summary'), {
      demo: true, total: 1, counts: { success: 1, failure: 0, running: 0 }, successRate: 100,
    });

    const secondList = await get(second, '/api/pipelines');
    assert.deepEqual(secondList.pipelines.map(row => row.id), [1, 2]);
    const secondDetail = (await get(second, '/api/pipelines/1')).pipeline;
    assert.deepEqual(secondDetail.metadata.tags, ['second']);
    assert.equal(secondDetail.status, 'failure');
    assert.deepEqual(await get(second, '/api/summary'), {
      demo: true, total: 2, counts: { success: 0, failure: 1, running: 1 }, successRate: 0,
    });
  } finally {
    await Promise.all([first, second].filter(Boolean)
      .map(server => new Promise(resolve => server.close(resolve))));
  }
});

test('completed duration summary counts missing measurements and excludes running runs', async t => {
  const source = [
    { repository: 'sample/WEB', status: 'success', durationSeconds: 0 },
    { repository: 'sample/web', status: 'failure', durationSeconds: 10 },
    { repository: 'sample/web', status: 'success', durationSeconds: null },
    { repository: 'sample/web', status: 'failure' },
    { repository: 'sample/web', status: 'running', durationSeconds: 100 },
    { repository: 'sample/other', status: 'success', durationSeconds: 30 },
    { repository: 'sample/unmeasured', status: 'success' },
  ];
  const server = createApp(source).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/durations';
  source[1].durationSeconds = 1000;
  const response = await fetch(base + '?repository=%20WEB%20');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    demo: true, completed: 4, measured: 2, missing: 2,
    minSeconds: 0, maxSeconds: 10, averageSeconds: 5,
  });
  const empty = await fetch(base + '?repository=unknown');
  assert.deepEqual(await empty.json(), {
    demo: true, completed: 0, measured: 0, missing: 0,
    minSeconds: null, maxSeconds: null, averageSeconds: null,
  });
  const unmeasured = await fetch(base + '?repository=unmeasured');
  assert.deepEqual(await unmeasured.json(), {
    demo: true, completed: 1, measured: 0, missing: 1,
    minSeconds: null, maxSeconds: null, averageSeconds: null,
  });
  for (const filter of ['repository=', 'repository=%0Aweb',
    'repository=web&repository=web', 'repository=' + 'x'.repeat(101), 'status=running']) {
    const invalid = await fetch(base + '?' + filter);
    assert.equal(invalid.status, 400, filter);
  }
});

test('duration mean remains finite even when the sum would overflow', async t => {
  const server = createApp([
    { repository: 'sample', status: 'success', durationSeconds: Number.MAX_VALUE },
    { repository: 'sample', status: 'failure', durationSeconds: Number.MAX_VALUE },
  ]).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/durations');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    demo: true, completed: 2, measured: 2, missing: 0,
    minSeconds: Number.MAX_VALUE, maxSeconds: Number.MAX_VALUE, averageSeconds: Number.MAX_VALUE,
  });
});

test('duration summary compares successful and failed runs without returning individual rows', async t => {
  const server = createApp([
    { repository: 'sample/WEB', status: 'success', durationSeconds: 12 },
    { repository: 'sample/web', status: 'success' },
    { repository: 'sample/web', status: 'failure', durationSeconds: 2 },
    { repository: 'sample/web', status: 'failure', durationSeconds: 4 },
    { repository: 'sample/web', status: 'running', durationSeconds: 100 },
    { repository: 'sample/other', status: 'success', durationSeconds: 90 },
  ]).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/durations';
  for (const [status, expected] of [
    ['success', { demo: true, completed: 2, measured: 1, missing: 1,
      minSeconds: 12, maxSeconds: 12, averageSeconds: 12 }],
    ['failure', { demo: true, completed: 2, measured: 2, missing: 0,
      minSeconds: 2, maxSeconds: 4, averageSeconds: 3 }],
  ]) {
    const response = await fetch(base + '?repository=%20WEB%20&status=' + status);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), expected);
  }
  const empty = await fetch(base + '?repository=other&status=failure');
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), {
    demo: true, completed: 0, measured: 0, missing: 0,
    minSeconds: null, maxSeconds: null, averageSeconds: null,
  });
  for (const query of ['status=', 'status=running', 'status=SUCCESS', 'status=success&status=failure',
    'status=failure&limit=1']) {
    assert.equal((await fetch(base + '?' + query)).status, 400, query);
  }
});

test('duration budget reports measured compliance without counting missing or running work', async t => {
  const server = createApp([
    { id: 1, repository: 'sample/WEB', status: 'success', durationSeconds: 10 },
    { id: 2, repository: 'sample/web', status: 'success', durationSeconds: 0 },
    { id: 3, repository: 'sample/web', status: 'failure', durationSeconds: 10.1 },
    { id: 4, repository: 'sample/web', status: 'failure' },
    { id: 5, repository: 'sample/web', status: 'running', durationSeconds: 100 },
    { id: 6, repository: 'sample/other', status: 'success', durationSeconds: 200 },
  ]).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/duration-budget';
  const get = async query => {
    const response = await fetch(base + '?' + query);
    assert.equal(response.status, 200);
    return response.json();
  };
  assert.deepEqual(await get('seconds=10&repository=%20WEB%20'), {
    demo: true, budgetSeconds: 10, completed: 4, measured: 3, missing: 1,
    within: 2, exceeded: 1, withinRate: 66.67,
  });
  assert.deepEqual(await get('seconds=0&repository=web&status=success'), {
    demo: true, budgetSeconds: 0, completed: 2, measured: 2, missing: 0,
    within: 1, exceeded: 1, withinRate: 50,
  });
  assert.deepEqual(await get('seconds=1&repository=unknown'), {
    demo: true, budgetSeconds: 1, completed: 0, measured: 0, missing: 0,
    within: 0, exceeded: 0, withinRate: null,
  });
});

test('duration budget rejects malformed and ambiguous filters before reporting', async t => {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/duration-budget';
  for (const query of ['', 'seconds=', 'seconds=-1', 'seconds=1.5', 'seconds=01',
    'seconds=1e3', 'seconds=1%0A', 'seconds=-0', 'seconds=%2B1', 'seconds=9007199254740992', 'seconds=1&seconds=2',
    'seconds=1&repository=%FF', 'seconds=1&repository=', 'seconds=1&status=running',
    'seconds=1&status=success&status=failure', 'seconds=1&limit=1']) {
    const response = await fetch(base + '?' + query);
    assert.equal(response.status, 400, query);
    assert.equal(Object.hasOwn(await response.json(), 'completed'), false);
  }
  const response = await fetch(base + '?seconds=9007199254740991');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).within, 2);
});
