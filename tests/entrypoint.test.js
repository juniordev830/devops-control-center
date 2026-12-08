import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('starts the demo when its script path contains a number sign', { timeout: 5000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'devops-#-'));
  const script = join(directory, 'server.mjs');
  let child;
  let exited;
  try {
    await copyFile(new URL('../src/server.js', import.meta.url), script);
    child = spawn(process.execPath, [script], { stdio: ['ignore', 'pipe', 'ignore'] });
    exited = once(child, 'exit');
    const ready = await Promise.race([
      once(child.stdout, 'data', { signal: AbortSignal.timeout(2500) }).then(([data]) => data.toString()),
      exited.then(([code]) => { throw new Error('Demo exited before startup: ' + code); }),
    ]);
    assert.match(ready, /127\.0\.0\.1:3000/);
    const response = await fetch('http://127.0.0.1:3000/health', { signal: AbortSignal.timeout(2000) });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });

    const ambiguous = await fetch('http://127.0.0.1:3000/api/pipelines?limit=1&limit=2', {
      signal: AbortSignal.timeout(2000),
    });
    assert.equal(ambiguous.status, 400);
    assert.deepEqual(await ambiguous.json(), { error: 'duplicate parameter: limit' });
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) child.kill();
    if (exited) await exited;
    await rm(directory, { recursive: true, force: true });
  }
});
