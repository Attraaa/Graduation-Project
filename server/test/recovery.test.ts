import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import type { AddressInfo } from 'node:net';
import express from 'express';
import mysql from 'mysql2/promise';
import type { Pool } from 'mysql2/promise';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { comparePassword, createAuth, hashPassword } from '../src/auth.js';
import { handleError } from '../src/http.js';
import { createAuthRouter } from '../src/routes/auth.js';
import { createDatabaseAuth } from '../src/db.js';
import { limit, memoryRequestLimits, mysqlRequestLimits, type RequestLimits } from '../src/services/requestLimits.js';
import { createRecoveryRouter } from '../src/routes/recovery.js';
import type { Mailer, MailMessage } from '../src/services/mail.js';

/**
 * The same scenarios run against an in-memory stand-in and, when MOTI_TEST_MYSQL_URL is set, against a
 * temporary MySQL database that is dropped afterwards (as in records-repository.test.ts).
 */
const url = process.env.MOTI_TEST_MYSQL_URL;
const SKIP_MYSQL = url ? false : 'set MOTI_TEST_MYSQL_URL to run against a temporary MySQL database';
const EXPIRED = { status: 400, message: '인증 코드가 만료되었거나 입력 횟수를 넘었습니다. 인증 코드를 다시 받아 주세요.' };
const WRONG = { status: 400, message: '인증 코드가 맞지 않습니다.' };

interface Database {
  pool: Pool;
  addUser(username: string, email: string | null): Promise<number>;
  passwordHash(userId: number): Promise<string>;
  storedCode(userId: number): Promise<string | null>;
  expire(userId: number): Promise<void>;
  /** undefined when no account has the username. */
  userEmail(username: string): Promise<string | null | undefined>;
  storedEmailCode(address: string): Promise<string | null>;
  expireEmailCode(address: string): Promise<void>;
}
type Open = (t: TestContext) => Promise<Database>;

/** Follows the statements in routes/recovery.ts and the email-related ones in routes/auth.ts; any other statement fails the test. */
function memoryDatabase(): Database & { queries: () => number; failNext: (prefix: string) => void } {
  const users: { id: number; username: string; email: string | null; passwordHash: string; version: number }[] = [];
  const codes = new Map<number, { hash: string; expiresAt: number; attempts: number }>();
  const emailCodes = new Map<string, { hash: string; expiresAt: number; attempts: number }>();
  let queries = 0;
  let failPrefix: string | null = null;
  const changed = (affectedRows: number) => [{ affectedRows }];
  const query = async (sql: string, [first, second, third, fourth]: unknown[] = []) => {
    queries += 1;
    if (failPrefix && sql.startsWith(failPrefix)) { failPrefix = null; throw new Error('synthetic account write failure'); }
    if (sql.startsWith('SELECT username FROM users WHERE email = ?')) {
      return [users.filter(user => user.email === first).map(({ username }) => ({ username }))];
    }
    if (sql.startsWith('SELECT id FROM users WHERE username = ? AND email = ?')) {
      return [users.filter(user => user.username === first && user.email === second).map(({ id }) => ({ id }))];
    }
    if (sql.startsWith('SELECT id FROM users WHERE username = ?')) return [users.filter(user => user.username === first).map(({ id }) => ({ id }))];
    if (sql.startsWith('INSERT INTO password_reset_codes')) {
      codes.set(first as number, { hash: second as string, expiresAt: Date.now() + 600_000, attempts: 0 });
      return changed(1);
    }
    if (sql.startsWith('UPDATE password_reset_codes SET attempts = attempts + 1')) {
      const code = codes.get(first as number);
      if (!code || code.attempts >= (second as number) || code.expiresAt <= Date.now()) return changed(0);
      code.attempts += 1;
      return changed(1);
    }
    if (sql.startsWith('UPDATE password_reset_codes SET attempts = attempts - 1')) {
      const code = codes.get(first as number);
      if (!code || code.attempts <= 0) return changed(0);
      code.attempts -= 1;
      return changed(1);
    }
    if (sql.startsWith('SELECT user_id FROM password_reset_codes WHERE user_id = ? AND code_hash = ?')) {
      return [codes.get(first as number)?.hash === second ? [{ user_id: first }] : []];
    }
    if (sql.startsWith('DELETE FROM password_reset_codes')) {
      if (!codes.has(first as number) || (second !== undefined && codes.get(first as number)?.hash !== second)) return changed(0);
      codes.delete(first as number);
      return changed(1);
    }
    if (sql.startsWith('UPDATE users SET password_hash = ?')) {
      const user = users.find(({ id, passwordHash }) => id === second && (!third || passwordHash === third));
      if (user) { user.passwordHash = first as string; user.version++; }
      return changed(user ? 1 : 0);
    }
    if (sql.startsWith('DELETE FROM email_verification_codes WHERE expires_at <= NOW()')) {
      for (const [address, code] of emailCodes) if (code.expiresAt <= Date.now()) emailCodes.delete(address);
      return changed(0);
    }
    if (sql.startsWith('INSERT INTO email_verification_codes')) {
      emailCodes.set(first as string, { hash: second as string, expiresAt: Date.now() + 600_000, attempts: 0 });
      return changed(1);
    }
    if (sql.startsWith('UPDATE email_verification_codes SET attempts = attempts + 1')) {
      const code = emailCodes.get(first as string);
      if (!code || code.attempts >= (second as number) || code.expiresAt <= Date.now()) return changed(0);
      code.attempts += 1;
      return changed(1);
    }
    if (sql.startsWith('DELETE FROM email_verification_codes WHERE email = ? AND code_hash = ?')) {
      if (emailCodes.get(first as string)?.hash !== second) return changed(0);
      emailCodes.delete(first as string);
      return changed(1);
    }
    if (sql.startsWith('INSERT INTO users (username, nickname, email, password_hash)')) {
      if (users.some(user => user.username === first)) throw Object.assign(new Error('duplicate account'), { code: 'ER_DUP_ENTRY' });
      users.push({ id: users.length + 1, username: first as string, email: third as string, passwordHash: fourth as string, version: 0 });
      return [{ affectedRows: 1, insertId: users.length }];
    }
    if (sql.startsWith('SELECT password_hash FROM users WHERE id = ?')) {
      return [users.filter(({ id }) => id === first).map(({ passwordHash }) => ({ password_hash: passwordHash }))];
    }
    if (sql.startsWith('SELECT session_version FROM users WHERE id = ?')) {
      return [users.filter(({ id }) => id === first).map(({ version }) => ({ session_version: version }))];
    }
    if (sql.startsWith('SELECT id, username, nickname, password_hash, session_version')) {
      return [users.filter(user => user.username === first).map(user => ({ id: user.id, username: user.username, nickname: user.username,
        password_hash: user.passwordHash, session_version: user.version }))];
    }
    if (sql.startsWith('SELECT id, username, nickname, email FROM users')) {
      return [users.filter(({ id }) => id === first).map(user => ({ id: user.id, username: user.username, nickname: user.username, email: user.email }))];
    }
    if (sql.startsWith('UPDATE users SET email = ? WHERE id = ?')) {
      const user = users.find(({ id, passwordHash }) => id === second && (!third || passwordHash === third));
      if (user) user.email = first as string;
      return changed(user ? 1 : 0);
    }
    throw new Error(`unexpected query: ${sql}`);
  };
  let queue = Promise.resolve();
  const getConnection = async () => {
    const earlier = queue;
    let release = () => {};
    queue = new Promise<void>(resolve => { release = resolve; });
    await earlier;
    const before = structuredClone({ users, codes, emailCodes });
    return { query, beginTransaction: async () => {}, commit: async () => {},
      rollback: async () => {
        users.splice(0, users.length, ...before.users);
        codes.clear(); for (const [key, value] of before.codes) codes.set(key, value);
        emailCodes.clear(); for (const [key, value] of before.emailCodes) emailCodes.set(key, value);
      }, release };
  };
  return {
    pool: { query, getConnection } as unknown as Pool,
    queries: () => queries,
    failNext: prefix => { failPrefix = prefix; },
    addUser: async (username, email) => {
      users.push({ id: users.length + 1, username, email, passwordHash: await hashPassword('old-password'), version: 0 });
      return users.length;
    },
    passwordHash: async userId => users.find(({ id }) => id === userId)!.passwordHash,
    storedCode: async userId => codes.get(userId)?.hash ?? null,
    expire: async userId => { codes.get(userId)!.expiresAt = 0; },
    userEmail: async username => users.find(user => user.username === username)?.email,
    storedEmailCode: async address => emailCodes.get(address)?.hash ?? null,
    expireEmailCode: async address => { emailCodes.get(address)!.expiresAt = 0; },
  };
}

async function mysqlDatabase(t: TestContext, schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8')): Promise<Database> {
  const name = `moti_recovery_test_${randomBytes(6).toString('hex')}`;
  const admin = await mysql.createConnection({ uri: url, multipleStatements: true });
  await admin.query(`CREATE DATABASE \`${name}\``);
  t.after(async () => { await admin.query(`DROP DATABASE \`${name}\``); await admin.end(); });
  await admin.query(`USE \`${name}\``);
  await admin.query(schema);
  const pool = mysql.createPool({ uri: url, database: name, connectionLimit: 4 });
  t.after(() => pool.end());
  const one = async (sql: string, key: number | string) => (await pool.query<RowDataPacket[]>(sql, [key]))[0][0];
  return {
    pool,
    addUser: async (username, email) => {
      const [result] = await pool.query<ResultSetHeader>(
        'INSERT INTO users (username, nickname, email, password_hash) VALUES (?, ?, ?, ?)',
        [username, username, email, await hashPassword('old-password')],
      );
      return result.insertId;
    },
    passwordHash: async userId => (await one('SELECT password_hash FROM users WHERE id = ?', userId)).password_hash,
    storedCode: async userId => (await one('SELECT code_hash FROM password_reset_codes WHERE user_id = ?', userId))?.code_hash ?? null,
    expire: async userId => { await pool.query('UPDATE password_reset_codes SET expires_at = NOW() - INTERVAL 1 SECOND WHERE user_id = ?', [userId]); },
    userEmail: async username => (await one('SELECT email FROM users WHERE username = ?', username))?.email,
    storedEmailCode: async address => (await one('SELECT code_hash FROM email_verification_codes WHERE email = ?', address))?.code_hash ?? null,
    expireEmailCode: async address => {
      await pool.query('UPDATE email_verification_codes SET expires_at = NOW() - INTERVAL 1 SECOND WHERE email = ?', [address]);
    },
  };
}

function mailbox() {
  const sent: MailMessage[] = [];
  const mailer: Mailer = async message => { sent.push(message); };
  return { sent, mailer, code: () => /인증 코드: (\d{6})/.exec(sent.at(-1)!.text)![1] };
}
const otherCode = (code: string) => code === '000000' ? '000001' : '000000';

const jwt = { secret: 'test-only-secret-012345678901234567890', expiresIn: 3600 };
const auth = createAuth(jwt);

/** Serves the recovery routes and the account routes that spend email codes. A userId signs the request in as that user. */
async function start(t: TestContext, pool: Pool, mailer: Mailer | null, limits: RequestLimits = memoryRequestLimits(() => 1_800_000_001)) {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', createAuthRouter(pool, createDatabaseAuth(jwt, pool), limits));
  app.use('/api/auth', createRecoveryRouter(pool, mailer, limits));
  app.use(handleError);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth`;
  const request = async (path: string, body: unknown, method = 'POST', bearer?: string) => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (bearer) headers.authorization = `Bearer ${bearer}`;
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
    return response;
  };
  const post = async (path: string, body: unknown, method = 'POST', userId?: number) => {
    const response = await request(path, body, method, userId ? auth.signToken({ userId, username: 'member' }) : undefined);
    return { status: response.status, message: (await response.json() as { message: string }).message };
  };
  return Object.assign(post, { request });
}

test('without SMTP settings the three mail routes answer 503 before reading the database', async t => {
  const db = memoryDatabase();
  const post = await start(t, db.pool, null);
  for (const [path, body] of [['/find-id', { email: 'a@example.com' }], ['/password-reset', { username: 'a', email: 'a@example.com' }],
    ['/email-verification', { email: 'a@example.com' }]] as const) {
    assert.deepEqual(await post(path, body), { status: 503, message: '메일 발송이 아직 설정되지 않았습니다. 관리자에게 문의해 주세요.' });
  }
  assert.equal(db.queries(), 0);
});

test('malformed addresses, codes and passwords are rejected before reading the database', async t => {
  const db = memoryDatabase();
  const post = await start(t, db.pool, mailbox().mailer);
  for (const email of ['member', 'a@b', '"a>b"@example.com', 'a;b@example.com', 'a@example.com (comment)']) {
    assert.equal((await post('/find-id', { email })).status, 400, email);
    assert.equal((await post('/password-reset', { username: 'member', email })).status, 400, email);
    assert.equal((await post('/email-verification', { email })).status, 400, email);
  }
  for (const body of [{ code: '12345', newPassword: 'new-password' }, { code: 'abcdef', newPassword: 'new-password' },
    { code: '1234567', newPassword: 'new-password' }, { code: '123456' }]) {
    assert.equal((await post('/password-reset/confirm', { username: 'member', ...body })).status, 400, JSON.stringify(body));
  }
  for (const body of [{ code: '12345' }, { code: 'abcdef' }, { code: '1234567' }, {}]) {
    assert.equal((await post('/password-reset/verify', { username: 'member', ...body })).status, 400, JSON.stringify(body));
  }
  assert.equal(db.queries(), 0);
});

test('a failed recovery mail returns the same message as an unknown account and still counts toward the retry limit', async t => {
  t.mock.method(console, 'error', () => undefined);
  const db = memoryDatabase();
  await db.addUser('member', 'member@example.com');
  const sent: MailMessage[] = [];
  let failures = 1;
  const post = await start(t, db.pool, async message => {
    if (failures-- > 0) throw new Error('SMTP unavailable');
    sent.push(message);
  });
  assert.deepEqual(await post('/find-id', { email: 'member@example.com' }), await post('/find-id', { email: 'unknown@example.com' }));
  assert.equal((await post('/find-id', { email: 'member@example.com' })).status, 429);
  assert.equal(sent.length, 0);
});

test('a failed account write preserves the valid code and concurrent reuse only succeeds once', async t => {
  t.mock.method(console, 'error', () => undefined);
  const db = memoryDatabase();
  const user = await db.addUser('member', 'member@example.com');
  const messages = mailbox();
  const post = await start(t, db.pool, messages.mailer);
  const legacyToken = auth.signToken({ userId: user, username: 'member' });
  assert.equal((await post.request('/me', undefined, 'GET', legacyToken)).status, 200);
  await post('/password-reset', { username: 'member', email: 'member@example.com' });
  const input = { username: 'member', code: messages.code(), newPassword: 'changed-password' };
  db.failNext('UPDATE users SET password_hash = ?');
  assert.equal((await post('/password-reset/confirm', input)).status, 500);
  assert.ok(await db.storedCode(user));
  const results = await Promise.all([post('/password-reset/confirm', input), post('/password-reset/confirm', input)]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 400]);
  assert.equal((await post.request('/me', undefined, 'GET', legacyToken)).status, 401);
  const signIn = await post.request('/login', { username: 'member', password: input.newPassword });
  assert.equal(signIn.status, 200);
  const { token } = await signIn.json();
  assert.equal((await post.request('/me', undefined, 'GET', token)).status, 200);
});

test('two API processes share the same login and mail limits and tell callers when to retry', async t => {
  const db = memoryDatabase();
  let now = 1_800_000_001;
  const limits = memoryRequestLimits(() => now);
  const first = await start(t, db.pool, mailbox().mailer, limits);
  const second = await start(t, db.pool, mailbox().mailer, limits);
  for (let attempt = 0; attempt < 15; attempt++) {
    assert.equal((await (attempt % 2 ? first : second)('/login', { username: 'demo', password: 'fixture' })).status, 401);
  }
  const blocked = await second.request('/login', { username: 'DEMO', password: 'fixture' });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('retry-after'), '599');
  assert.equal((await first('/find-id', { email: 'fixture@example.test' })).status, 200);
  assert.equal((await second('/find-id', { email: 'fixture@example.test' })).status, 429);
  now += 600;
  assert.equal((await second('/login', { username: 'demo', password: 'fixture' })).status, 401);
});

test('MySQL persists rate counters across API instances and atomically limits concurrent AI work', { skip: SKIP_MYSQL }, async t => {
  const db = await mysqlDatabase(t);
  const first = mysqlRequestLimits(db.pool), second = mysqlRequestLimits(db.pool);
  const rules = [limit('test:account', 4, 3600), limit('test:global', 6, 3600)];
  const results = await Promise.all(Array.from({ length: 9 }, (_, index) => (index % 2 ? first : second).reserve(rules)));
  const accepted = results.filter(({ wait }) => wait === 0);
  assert.equal(accepted.length, 4);
  const restarted = mysqlRequestLimits(db.pool);
  assert.ok((await restarted.reserve(rules)).wait > 0);
  // A refund from one instance frees exactly one slot for every instance.
  await accepted[0].refund();
  assert.equal((await restarted.reserve(rules)).wait, 0);
  assert.ok((await first.reserve(rules)).wait > 0);
  const leases = await Promise.all([first.lease('test:ai', 2, 60), second.lease('test:ai', 2, 60), restarted.lease('test:ai', 2, 60)]);
  const release = leases.filter(lease => lease !== null);
  assert.equal(release.length, 2);
  await release[0]();
  const newLease = await restarted.lease('test:ai', 2, 60);
  assert.ok(newLease);
  await Promise.all([release[1](), newLease()]);
});

test('004 adds the reset-code table to a database at 003 and keeps its users', { skip: SKIP_MYSQL }, async t => {
  const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  const db = await mysqlDatabase(t, schema.split('-- 17.')[0]);
  const id = await db.addUser('member', 'member@example.com');
  await assert.rejects(db.storedCode(id), /password_reset_codes/);
  await db.pool.query(readFileSync(new URL('../migrations/004_password_reset_codes.sql', import.meta.url), 'utf8'));
  assert.equal(await db.storedCode(id), null);
  assert.equal(await comparePassword('old-password', await db.passwordHash(id)), true);
});

test('005 adds the email-code table to a database at 004 and keeps its users', { skip: SKIP_MYSQL }, async t => {
  const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  const db = await mysqlDatabase(t, schema.split('-- 18.')[0]);
  const id = await db.addUser('member', 'member@example.com');
  await assert.rejects(db.storedEmailCode('member@example.com'), /email_verification_codes/);
  await db.pool.query(readFileSync(new URL('../migrations/005_email_verification_codes.sql', import.meta.url), 'utf8'));
  assert.equal(await db.storedEmailCode('member@example.com'), null);
  assert.equal(await db.userEmail('member'), 'member@example.com');
  assert.equal(await comparePassword('old-password', await db.passwordHash(id)), true);
});

test('006 keeps existing users and accepts their unversioned sessions while enabling SQL limits', { skip: SKIP_MYSQL }, async t => {
  const before = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8')
    .replaceAll('\r\n', '\n')
    .replace(/^  session_version [^\n]*\n/m, '')
    .replace(/^CREATE TABLE request_(?:limits|leases) \([\s\S]*?^\);\n?/gm, '');
  assert.doesNotMatch(before, /CREATE TABLE request_(?:limits|leases)/);
  const db = await mysqlDatabase(t, before);
  const id = await db.addUser('member', 'member@example.com');
  const original = auth.signToken({ userId: id, username: 'member' });
  const migration = readFileSync(new URL('../migrations/006_account_protection.sql', import.meta.url), 'utf8');
  for (const statement of migration.split(';').map(part => part.trim()).filter(Boolean)) await db.pool.query(statement);
  const [[row]] = await db.pool.query<RowDataPacket[]>('SELECT session_version FROM users WHERE id = ?', [id]);
  assert.equal(row.session_version, 0);
  assert.equal(await comparePassword('old-password', await db.passwordHash(id)), true);
  const limits = mysqlRequestLimits(db.pool);
  const request = await start(t, db.pool, mailbox().mailer, limits);
  const profile = await request.request('/me', undefined, 'GET', original);
  assert.equal(profile.status, 200);
  assert.equal((await profile.json()).email, 'member@example.com');
  const rules = [limit('migration:member', 1, 3600)];
  assert.equal((await limits.reserve(rules)).wait, 0);
  assert.ok((await limits.reserve(rules)).wait > 0);
});

const backends: [string, Open, false | string][] = [
  ['memory', async () => memoryDatabase(), false],
  ['MySQL', t => mysqlDatabase(t), SKIP_MYSQL],
];

for (const [label, open, skip] of backends) {
  test(`${label}: finding an ID mails every ID of the address and answers the same when none match`, { skip }, async t => {
    const db = await open(t);
    await db.addUser('first', 'shared@example.com');
    await db.addUser('second', 'shared@example.com');
    await db.addUser('other', 'other@example.com');
    const mail = mailbox();
    const post = await start(t, db.pool, mail.mailer);
    const found = await post('/find-id', { email: ' Shared@Example.COM ' });
    assert.deepEqual(found, { status: 200, message: '입력한 이메일로 가입한 아이디가 있으면 메일로 보냈습니다. 메일함을 확인해 주세요.' });
    assert.equal(mail.sent.length, 1);
    assert.equal(mail.sent[0].to, 'shared@example.com');
    assert.match(mail.sent[0].text, /- first\n- second\n/);
    assert.doesNotMatch(mail.sent[0].text, /- other/);
    assert.deepEqual(await post('/find-id', { email: 'nobody@example.com' }), found);
    assert.equal(mail.sent.length, 1);
    assert.equal((await post('/find-id', { email: 'shared@example.com' })).status, 429);
  });

  test(`${label}: a reset code is mailed once a minute and only its hash is stored`, { skip }, async t => {
    const db = await open(t);
    const id = await db.addUser('member', 'member@example.com');
    const mail = mailbox();
    const post = await start(t, db.pool, mail.mailer);
    const sent = await post('/password-reset', { username: 'member', email: 'MEMBER@example.com' });
    assert.deepEqual(sent, { status: 200, message: '아이디와 이메일이 맞으면 인증 코드를 메일로 보냈습니다. 10분 안에 입력해 주세요.' });
    assert.equal(mail.sent.length, 1);
    assert.equal(mail.sent[0].to, 'member@example.com');
    const stored = await db.storedCode(id);
    assert.match(stored ?? '', /^[0-9a-f]{64}$/);
    assert.deepEqual(await post('/password-reset', { username: 'member', email: 'wrong@example.com' }), sent);
    assert.deepEqual(await post('/password-reset', { username: 'nobody', email: 'member@example.com' }), sent);
    assert.equal(mail.sent.length, 1);
    assert.equal((await post('/password-reset', { username: 'member', email: 'member@example.com' })).status, 429);
  });

  test(`${label}: the right code resets the password once`, { skip }, async t => {
    const db = await open(t);
    const id = await db.addUser('member', 'member@example.com');
    const mail = mailbox();
    const post = await start(t, db.pool, mail.mailer);
    await post('/password-reset', { username: 'member', email: 'member@example.com' });
    const code = mail.code();
    assert.deepEqual(await post('/password-reset/confirm', { username: 'member', code: otherCode(code), newPassword: 'new-password' }),
      { status: 400, message: '인증 코드가 맞지 않습니다.' });
    assert.equal(await comparePassword('old-password', await db.passwordHash(id)), true);
    assert.deepEqual(await post('/password-reset/confirm', { username: 'member', code, newPassword: 'new-password' }),
      { status: 200, message: '비밀번호를 재설정했습니다. 새 비밀번호로 로그인해 주세요.' });
    assert.equal(await comparePassword('new-password', await db.passwordHash(id)), true);
    assert.equal(await db.storedCode(id), null);
    assert.deepEqual(await post('/password-reset/confirm', { username: 'member', code, newPassword: 'other-password' }), EXPIRED);
    assert.equal(await comparePassword('new-password', await db.passwordHash(id)), true);
  });

  test(`${label}: checking the code first keeps it for the new password and gives a right check its attempt back`, { skip }, async t => {
    const db = await open(t);
    const id = await db.addUser('member', 'member@example.com');
    const mail = mailbox();
    const post = await start(t, db.pool, mail.mailer);
    await post('/password-reset', { username: 'member', email: 'member@example.com' });
    const code = mail.code();
    for (let attempt = 0; attempt < 4; attempt += 1) {
      assert.deepEqual(await post('/password-reset/verify', { username: 'member', code: otherCode(code) }),
        { status: 400, message: '인증 코드가 맞지 않습니다.' });
    }
    // Four misses and a right check leave one attempt, which the confirmation spends.
    assert.deepEqual(await post('/password-reset/verify', { username: 'member', code }),
      { status: 200, message: '인증되었습니다. 새 비밀번호를 입력해 주세요.' });
    assert.equal(await comparePassword('old-password', await db.passwordHash(id)), true);
    assert.equal((await post('/password-reset/confirm', { username: 'member', code, newPassword: 'new-password' })).status, 200);
    assert.equal(await comparePassword('new-password', await db.passwordHash(id)), true);
    assert.deepEqual(await post('/password-reset/verify', { username: 'member', code }), EXPIRED);
  });

  test(`${label}: five wrong codes or an expired code need a new code`, { skip }, async t => {
    const db = await open(t);
    const guessed = await db.addUser('guessed', 'guessed@example.com');
    const late = await db.addUser('late', 'late@example.com');
    const mail = mailbox();
    const post = await start(t, db.pool, mail.mailer);
    await post('/password-reset', { username: 'guessed', email: 'guessed@example.com' });
    const code = mail.code();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      assert.equal((await post('/password-reset/confirm', { username: 'guessed', code: otherCode(code), newPassword: 'new-password' })).status, 400);
    }
    assert.deepEqual(await post('/password-reset/verify', { username: 'guessed', code }), EXPIRED);
    assert.deepEqual(await post('/password-reset/confirm', { username: 'guessed', code, newPassword: 'new-password' }), EXPIRED);
    await post('/password-reset', { username: 'late', email: 'late@example.com' });
    const lateCode = mail.code();
    await db.expire(late);
    assert.deepEqual(await post('/password-reset/verify', { username: 'late', code: lateCode }), EXPIRED);
    assert.deepEqual(await post('/password-reset/confirm', { username: 'late', code: lateCode, newPassword: 'new-password' }), EXPIRED);
    assert.deepEqual(await post('/password-reset/confirm', { username: 'nobody', code: lateCode, newPassword: 'new-password' }), EXPIRED);
    for (const id of [guessed, late]) assert.equal(await comparePassword('old-password', await db.passwordHash(id)), true);
  });

  test(`${label}: registering needs a code mailed to the address, and the code works once`, { skip }, async t => {
    const db = await open(t);
    await db.addUser('taken', null);
    const mail = mailbox();
    const post = await start(t, db.pool, mail.mailer);
    const member = { username: 'member', nickname: '회원', password: 'secret1', email: ' Member@Example.com ' };
    assert.deepEqual(await post('/register', { ...member, code: '123456' }), EXPIRED);
    assert.deepEqual(await post('/email-verification', { email: ' MEMBER@example.com ' }),
      { status: 200, message: '인증 코드를 메일로 보냈습니다. 10분 안에 입력해 주세요.' });
    assert.equal(mail.sent.length, 1);
    assert.equal(mail.sent[0].to, 'member@example.com');
    assert.equal(mail.sent[0].subject, '[Moti] 이메일 인증 코드');
    assert.match(await db.storedEmailCode('member@example.com') ?? '', /^[0-9a-f]{64}$/);
    assert.equal((await post('/email-verification', { email: 'member@example.com' })).status, 429);
    assert.equal(mail.sent.length, 1);
    const code = mail.code();
    assert.deepEqual(await post('/register', { ...member, code: otherCode(code) }), WRONG);
    assert.deepEqual(await post('/register', { ...member, email: 'other@example.com', code }), EXPIRED);
    // A taken ID is refused before the code is spent.
    assert.equal((await post('/register', { ...member, username: 'taken', code })).status, 409);
    assert.equal(await db.userEmail('member'), undefined);
    assert.equal((await post('/register', { ...member, code })).status, 201);
    assert.equal(await db.userEmail('member'), 'member@example.com');
    assert.equal(await db.storedEmailCode('member@example.com'), null);
    assert.deepEqual(await post('/register', { ...member, username: 'second', code }), EXPIRED);
    assert.equal(await db.userEmail('second'), undefined);
  });

  test(`${label}: changing the email needs the current password and a code mailed to the new address`, { skip }, async t => {
    const db = await open(t);
    const id = await db.addUser('member', 'old@example.com');
    const mail = mailbox();
    const request = await start(t, db.pool, mail.mailer);
    const change = (body: Record<string, string>) => request('/me/email', body, 'PUT', id);
    await request('/email-verification', { email: 'new@example.com' });
    const code = mail.code();
    assert.deepEqual(await change({ email: 'new@example.com', code, currentPassword: 'wrong-password' }),
      { status: 400, message: '현재 비밀번호를 확인해 주세요.' });
    assert.deepEqual(await change({ email: 'new@example.com', code: otherCode(code), currentPassword: 'old-password' }), WRONG);
    assert.equal(await db.userEmail('member'), 'old@example.com');
    assert.deepEqual(await change({ email: ' New@Example.com ', code, currentPassword: 'old-password' }),
      { status: 200, message: '이메일이 변경되었습니다.' });
    assert.equal(await db.userEmail('member'), 'new@example.com');
    assert.deepEqual(await change({ email: 'new@example.com', code, currentPassword: 'old-password' }), EXPIRED);
  });

  test(`${label}: five wrong email codes or an expired one need a new code, and expired codes are cleared`, { skip }, async t => {
    const db = await open(t);
    const mail = mailbox();
    const post = await start(t, db.pool, mail.mailer);
    const member = { username: 'member', nickname: '회원', password: 'secret1', email: 'guessed@example.com' };
    await post('/email-verification', { email: 'guessed@example.com' });
    const code = mail.code();
    for (let attempt = 0; attempt < 5; attempt += 1) assert.deepEqual(await post('/register', { ...member, code: otherCode(code) }), WRONG);
    assert.deepEqual(await post('/register', { ...member, code }), EXPIRED);
    await post('/email-verification', { email: 'late@example.com' });
    const late = mail.code();
    await db.expireEmailCode('late@example.com');
    assert.deepEqual(await post('/register', { ...member, email: 'late@example.com', code: late }), EXPIRED);
    assert.equal(await db.userEmail('member'), undefined);
    await post('/email-verification', { email: 'next@example.com' });
    assert.equal(await db.storedEmailCode('late@example.com'), null);
    assert.notEqual(await db.storedEmailCode('next@example.com'), null);
  });
}
