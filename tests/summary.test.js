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
