import assert from 'node:assert/strict';
import { once } from 'node:events';
import { connect } from 'node:net';
import test from 'node:test';
import { createApp } from '../src/server.js';

async function rawGet(port, target) {
  const socket = connect(port, '127.0.0.1');
  try {
    await once(socket, 'connect');
    socket.setTimeout(3000, () => socket.destroy(new Error('HTTP response timeout')));
    socket.write(`GET ${target} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`);
    const chunks = [];
    for await (const chunk of socket) chunks.push(chunk);
    return Buffer.concat(chunks).toString('utf8');
  } finally {
    socket.destroy();
  }
}

test('malformed request targets return 400 without taking down the API', async t => {
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const port = server.address().port;

  // Node's HTTP parser accepts this malformed absolute-form request target,
  // but the WHATWG URL parser rejects it before routing.
  const malformed = await rawGet(port, 'http://[');
  assert.match(malformed, /^HTTP\/1\.1 400 /);
  assert.match(malformed, /\{"error":"invalid request target"\}/);
  assert.doesNotMatch(malformed, /http:\/\/\[|ERR_INVALID_URL/);

  const healthy = await fetch(`http://127.0.0.1:${port}/health`);
  assert.equal(healthy.status, 200);
  assert.deepEqual(await healthy.json(), { status: 'ok' });
  const pipelines = await fetch(`http://127.0.0.1:${port}/api/pipelines`);
  assert.equal(pipelines.status, 200);
  assert.equal((await pipelines.json()).pagination.total, 3);
});
