import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReadCache } from '../service/read-cache.js';

test('a snapshot stays until a fresh read replaces it; live reads coalesce', async () => {
  let calls = 0;
  const cache = createReadCache();
  const fetch = async () => ++calls;
  assert.equal(cache.snapshot('first'), null);
  assert.deepEqual(await Promise.all([cache.read('first', fetch), cache.read('first', fetch)]), [1, 1]);
  assert.equal(cache.snapshot('first'), 1);
  assert.equal(cache.snapshot('second'), null);
  assert.equal(await cache.read('second', fetch), 2);
  assert.equal(await cache.read('first', fetch), 3);
  assert.equal(cache.snapshot('first'), 3);
});

test('temporary failures keep the last snapshot, lost access evicts it', async () => {
  const cache = createReadCache();
  await cache.read('board', async () => 'last successful read');
  await assert.rejects(cache.read('board', async () => { throw new Error('offline'); }));
  assert.equal(cache.snapshot('board'), 'last successful read');
  await assert.rejects(cache.read('board', async () => { throw Object.assign(new Error('no access'), { status: 403 }); }));
  assert.equal(cache.snapshot('board'), null);
});

test('reads that started before an edit cannot refill the cache after invalidation', async () => {
  const cache = createReadCache();
  let complete;
  const stale = cache.read('board', () => new Promise((resolve) => { complete = resolve; }));
  await Promise.resolve();
  cache.clear();
  assert.equal(await cache.read('board', async () => 'updated'), 'updated');
  complete('old');
  assert.equal(await stale, 'old');
  assert.equal(cache.snapshot('board'), 'updated');
});
