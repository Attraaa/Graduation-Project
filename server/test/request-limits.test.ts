import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { Pool } from 'mysql2/promise';
import { limit, memoryRequestLimits, mysqlRequestLimits } from '../src/services/requestLimits.js';

function limitsWithHits(t: TestContext, hits: number[]) {
  const increment = t.mock.fn((_bucket: unknown) => []);
  const poolQuery = t.mock.fn(async (_sql: string, _params?: unknown[]) => []);
  const connection = {
    beginTransaction: t.mock.fn(async () => {}),
    commit: t.mock.fn(async () => {}),
    rollback: t.mock.fn(async () => {}),
    release: t.mock.fn(),
    query: async (sql: string, params?: unknown[]) => {
      if (sql.startsWith('SELECT UNIX_TIMESTAMP')) return [[{ epoch: 1000 }]];
      if (sql.startsWith('INSERT INTO request_limits')) return [];
      if (sql.startsWith('SELECT hits')) return [[{ hits: hits.shift() }]];
      if (sql.startsWith('UPDATE request_limits')) return increment(params?.[0]);
      assert.fail(`Unexpected query: ${sql}`);
    },
  };
  const pool = { getConnection: async () => connection, query: poolQuery } as unknown as Pool;
  const refunds = () => poolQuery.mock.calls.filter(call => call.arguments[0].startsWith('UPDATE request_limits'));
  return { limits: mysqlRequestLimits(pool), connection, increment, refunds };
}

const rules = [limit('account', 2, 600), limit('ip', 2, 600)];

test('a blocked reservation rolls back the transaction, keeps the retry time and has nothing to refund', async t => {
  const { limits, connection, increment, refunds } = limitsWithHits(t, [0, 2]);
  const reservation = await limits.reserve(rules);
  assert.equal(reservation.wait, 200);
  assert.equal(connection.rollback.mock.callCount(), 1);
  assert.equal(connection.commit.mock.callCount(), 0);
  assert.equal(increment.mock.callCount(), 0);
  assert.equal(connection.release.mock.callCount(), 1);
  await reservation.refund();
  assert.equal(refunds().length, 0);
});

test('an accepted reservation commits the increment for every bucket', async t => {
  const { limits, connection, increment } = limitsWithHits(t, [0, 1]);
  assert.equal((await limits.reserve(rules)).wait, 0);
  assert.equal(connection.commit.mock.callCount(), 1);
  assert.equal(connection.rollback.mock.callCount(), 0);
  assert.equal(increment.mock.callCount(), rules.length);
  assert.equal(connection.release.mock.callCount(), 1);
});

test('a refund takes the hit back from the same buckets without going below zero', async t => {
  const { limits, increment, refunds } = limitsWithHits(t, [0, 1]);
  await (await limits.reserve(rules)).refund();
  const counted = increment.mock.calls.map(call => call.arguments[0]);
  assert.deepEqual(refunds().map(call => call.arguments[1]?.[0]), counted);
  for (const call of refunds()) assert.match(call.arguments[0], /hits = hits - 1 .*AND hits > 0/);
});

test('the in-memory window takes a refund only in the window that counted it', async () => {
  let now = 1000;
  const limits = memoryRequestLimits(() => now);
  const total = [limit('total', 1, 600)];
  const first = await limits.reserve(total);
  assert.equal(first.wait, 0);
  assert.equal((await limits.reserve(total)).wait, 200);
  await first.refund();
  const second = await limits.reserve(total);
  assert.equal(second.wait, 0);
  now = 1200;
  assert.equal((await limits.reserve(total)).wait, 0);
  // Counted in the window that ended at 1200, so the new window stays full.
  await second.refund();
  assert.equal((await limits.reserve(total)).wait, 600);
});
