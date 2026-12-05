import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildDailyReviewInput, inputRows } from '../src/features/ai-review/input.ts';
import { buildReviewResult, neckCva } from '../src/features/ai-review/reviewResult.ts';

const bundle = await build({ entryPoints: ['src/features/ai-review/ReviewCards.tsx'], bundle: true, write: false, logLevel: 'error',
  platform: 'node', format: 'cjs', jsx: 'automatic', loader: { '.css': 'empty' }, external: ['react', 'react-dom', 'recharts'] });
const compiled = { exports: {} };
new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(compiled, compiled.exports, createRequire(import.meta.url));
const ReviewCards = compiled.exports.default;
const eyeBundle = await build({ entryPoints: ['src/features/ai-review/dailyEye.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const { loadDailyEye } = await import('data:text/javascript;base64,' + Buffer.from(eyeBundle.outputFiles[0].text).toString('base64'));

const date = '2026-11-28', yesterday = '2026-11-27';
const record = (nearbyCredit, counts) => ({ counts, record: { nearbyCredit } });
const count = (date, code, verdict, n) => ({ date, code, context: 'plain', finger: 'left:index', verdict, reason: verdict, count: n });
const eye = (date, validMs, blinks) => ({ date, validMs, blinks });

test('only the selected date can enable the review', () => {
  assert.equal(buildDailyReviewInput(date, null, [], []), null);
  assert.equal(buildDailyReviewInput(date, null, [eye(yesterday, 60_000, 14)],
    [record(70, [count(yesterday, 'KeyA', 'preferred', 20)])]), null);
});

test('every observation on the selected date contributes to the frequency, regardless of session', () => {
  const result = buildDailyReviewInput(date, null, [eye(date, 60_000, 12), eye(date, 120_000, 30), eye(yesterday, 60_000, 100)], []);
  assert.deepEqual(result, { date, posture: null, keyboard: null, eye: { blinkRate: 14, validMinutes: 3 } });
  assert.deepEqual(buildDailyReviewInput(date, null, [eye(date, 15_000, 3)], []).eye, { blinkRate: null, validMinutes: 0.25 });
});

function mockEyeApi(t, responder) {
  const fetch = globalThis.fetch;
  globalThis.localStorage = { getItem: () => JSON.stringify({ token: 'eye-test', user: { id: '1' } }) };
  globalThis.fetch = async (path, options) => {
    assert.equal(options.headers.Authorization, 'Bearer eye-test');
    options.signal.throwIfAborted();
    return responder(new URL(path, 'https://example.test'));
  };
  t.after(() => { globalThis.fetch = fetch; delete globalThis.localStorage; });
}

const localEye = (id, validMs, blinks) => ({ id, rows: [eye(date, validMs, blinks)] });
const detailEye = (status, validMs, blinks) => Response.json({
  record: { status, offsetMinutes: -540 },
  buckets: [{ minute: Date.parse(date + 'T09:00:00+09:00'), validMs, blinks }],
});

test('eye totals include all sessions, counting complete, pending and local-only observations once', async t => {
  mockEyeApi(t, url => {
    if (url.pathname.endsWith('/done')) return detailEye('finished', 60_000, 10);
    if (url.pathname.endsWith('/pending')) return detailEye('running', 20_000, 3);
    if (url.pathname.endsWith('/unsynced')) return Response.json({}, { status: 404 });
    assert.equal(url.searchParams.get('from'), date);
    assert.equal(url.searchParams.get('to'), date);
    return Response.json([eye(date, 200_000, 33)]);
  });
  const signal = new AbortController().signal;
  const local = [localEye('done', 60_000, 10), localEye('pending', 50_000, 8), localEye('unsynced', 10_000, 2)];
  assert.deepEqual(await loadDailyEye('1', date, local, signal), [eye(date, 240_000, 40)]);
  await assert.rejects(loadDailyEye('2', date, local, signal), /계정/);
});

test('an eye session that syncs during the aggregate read is reconciled against the fresh cloud totals', async t => {
  let reads = 0;
  mockEyeApi(t, url => {
    if (url.pathname.endsWith('/saving')) return reads === 0 ? Response.json({}, { status: 404 }) : detailEye('finished', 30_000, 6);
    return Response.json(++reads === 1 ? [eye(date, 60_000, 9)] : [eye(date, 90_000, 15)]);
  });
  const result = await loadDailyEye('1', date, [localEye('saving', 30_000, 6)], new AbortController().signal);
  assert.deepEqual(result, [eye(date, 90_000, 15)]);
  assert.equal(reads, 2);
});

test('keyboard combines selected-date sessions using the credits applied to each press', () => {
  const result = buildDailyReviewInput(date, null, [], [
    record(70, [
      count(yesterday, 'KeyZ', 'preferred', 500),
      count(date, 'KeyA', 'preferred', 10), count(date, 'KeyA', 'nearby', 5), count(date, 'KeyA', 'mismatch', 5),
    ]),
    record(50, [count(date, 'KeyB', 'preferred', 5), count(date, 'KeyB', 'nearby', 5), count(date, 'KeyB', 'mismatch', 10)]),
  ]);
  assert.deepEqual(result.keyboard, { score: 52.5, judged: 40, coverage: 100, consistency: 100,
    frequentKeys: [{ code: 'KeyB', differentRate: 75 }, { code: 'KeyA', differentRate: 50 }] });
});

test('the selected-date preview preserves separate balance and older shoulder labels', () => {
  const score = (metric, mean) => ({ metric, mean, validMinutes: 10, beforeLastTen: null, lastTen: null, periods: [] });
  const posture = { sessions: 3, measuredMinutes: 29.7, scores: [score('neck', 85.5), score('balance', 75), score('shoulder', 60)] };
  const rows = inputRows({ date, posture, keyboard: null, eye: { blinkRate: null, validMinutes: 0.4 } });
  assert.deepEqual(rows, [
    { mode: 'upper', name: '상체', text: '목 85.5점 · 좌우 균형 75점 · 어깨 60점 · 측정 30분 · 3회' },
    { mode: 'eye', name: '안구', text: '깜빡임 자료 부족 · 유효 관찰 1분 미만' },
  ]);
});

const review = {
  headline: '마지막 10분에 목 점수가 내려갔어요.',
  sections: [
    { key: 'overall', title: '11월 28일 총평', text: '상체를 30분 동안 측정했어요. 측정 후반에 턱이 앞으로 나오는지 확인해 보세요.' },
    { key: 'upper', title: '목·좌우 균형', text: '목 점수는 평균 81점이었어요.' },
  ],
  strengths: ['이날 상체를 세 번 측정했어요.'], weaknesses: ['마지막 10분에 목 점수가 내려갔어요.'],
  goals: ['측정 후반에 턱이 앞으로 나오는지 확인하기'],
  caution: '좌우 균형은 관찰 시간이 짧았어요.', model: 'gemma3:4b', adviceSource: 'record', generatedAt: '2026-11-28T05:12:00.000Z',
};

const E19 = 'upper-body-neck-e19-v1-test', BALANCE = 'upper-body-balance-v1-test';
const MIN = 60_000;
const posture = (sessions, measuredMinutes, scores) => ({ sessions, measuredMinutes, scores: scores.map(([metric, policyVersion, mean, validMinutes]) =>
  ({ metric, policyVersion, mean, validMinutes, beforeLastTen: null, lastTen: null, periods: [] })) });
const stat = (date, mode, scorePolicyVersion, { run = 0, valid = 0, score = 0 } = {}) => ({ date, hour: '10', mode, scorePolicyVersion,
  habitPolicyVersion: 'habit', runMs: run, validMs: valid, scoreTimeSum: score * valid, deviationMs: 0, deviationEpisodeCount: 0,
  longestContinuousMs: 0, sessionCount: 1, recordIds: [] });
const eyeStat = (date, policyVersion, validMs, blinks) => ({ date, hour: '10', policyVersion, runMs: validMs, validMs, blinks, breaks: 0,
  nearReminders: 0, openReminders: 0, sessionCount: 1 });
const bin = (minute, score, valid) => ({ minute, weighted: score * valid, valid });
const noKeys = { counts: [], credit: 70, policyVersion: '' };

test('several chosen days average by observed time, keep one score policy and compare with the week before', () => {
  const days = [
    { date: '2026-12-01', keyboard: null, eye: { blinkRate: 6, validMinutes: 40 },
      posture: posture(2, 60, [['neck', 'upper-body-neck-v3', 40, 50], ['balance', BALANCE, 80, 50]]) },
    { date: '2026-12-02', keyboard: null, eye: { blinkRate: 12, validMinutes: 20 },
      posture: posture(1, 30, [['neck', E19, 80, 25], ['balance', BALANCE, 60, 25]]) },
    { date: '2026-12-03', keyboard: null, eye: { blinkRate: null, validMinutes: 0.2 },
      posture: posture(1, 20, [['neck', E19, 90, 50]]) },
  ];
  const statistics = [
    stat('2026-11-28', 'turtle', E19, { valid: 10 * MIN, score: 94 }),
    stat('2026-11-28', 'turtle', 'upper-body-neck-v3', { valid: 10 * MIN, score: 10 }),
    stat('2026-11-28', 'balance', BALANCE, { valid: 10 * MIN, score: 85 }),
    stat('2026-11-29', 'balance', BALANCE, { valid: 10 * MIN, score: 85 }),
    stat('2026-12-01', 'turtle', E19, { run: 60 * MIN, valid: 50 * MIN }),
    stat('2026-12-02', 'balance', BALANCE, { run: 30 * MIN, valid: 15 * MIN }),
  ];
  const eye = [eyeStat('2026-11-27', 'eye-v1', 10 * MIN, 200), eyeStat('2026-11-28', 'eye-v2', 10 * MIN, 50), eyeStat('2026-12-02', 'eye-v2', MIN, 10)];
  const result = buildReviewResult({ from: '2026-12-01', days, sessions: [], posture: statistics, eye, keyboard: noKeys, alert: 70 });
  assert.deepEqual(result.measured, { minutes: 110, sessions: 4, validRate: (50 * MIN + 15 * MIN) * 100 / (90 * MIN) });
  const byKey = Object.fromEntries(result.rows.map(row => [row.key, row]));
  assert.deepEqual(result.rows.map(row => row.key), ['neck', 'balance', 'blink']);
  // The first day used an older neck policy, so only the E19 days count: (80 × 25 + 90 × 50) / 75.
  const neck = (80 * 25 + 90 * 50) / 75;
  assert.equal(byKey.neck.value, Math.round(neckCva(neck)));
  assert.equal(byKey.neck.valueText, `${Math.round(neckCva(neck))}°`);
  // 86.7 points is about 45° at the default 기준 CVA of 52°: just under 주의.
  assert.equal(Math.round(neckCva(neck)), 45);
  assert.deepEqual(byKey.neck.chip, { text: '개선 필요', good: false });
  assert.equal(byKey.neck.sub, '목 점수 86.7점');
  assert.equal(byKey.neck.estimate, true);
  assert.deepEqual(byKey.neck.marks, [{ at: 52.5, label: '20대 평균 52.5°' }]);
  // Each band names its numbers as shown: whole degrees, so 주의 ends at 48°.
  assert.deepEqual(byKey.neck.bands.map(band => `${band.label} ${band.range}`), ['개선 필요 46° 미만', '주의 46~48°', '좋음 49° 이상']);
  assert.deepEqual([byKey.neck.min, byKey.neck.max], [34, 58]);
  assert.equal(byKey.neck.desc, '옆에서 본 목 각도, 클수록 좋아요');
  assert.deepEqual(byKey.neck.usual, { at: neckCva(94), text: `이전 7일 ${Math.round(neckCva(94))}°` });
  assert.equal(byKey.balance.valueText, '73.3');
  assert.deepEqual(byKey.balance.chip, { text: '좋음', good: true });
  assert.deepEqual(byKey.balance.usual, { at: 85, text: '이전 7일 85.0점' });
  assert.deepEqual(byKey.balance.bands.map(band => band.range), ['70점 미만', '70점 이상']);
  // Blink: the day without a rate is left out; 평소 uses only the latest eye policy. Whole numbers, so 8 is 주의.
  assert.equal(byKey.blink.valueText, '8');
  assert.deepEqual(byKey.blink.chip, { text: '주의', good: false });
  assert.equal(byKey.blink.sub, '이전 7일 5회');
  assert.deepEqual(byKey.blink.marks, [{ at: 15, label: '평균 15회' }]);
  assert.deepEqual(byKey.blink.bands.map(band => `${band.label} ${band.range}`), ['개선 필요 8회 미만', '주의 8~11회', '좋음 12회 이상']);

  // 기준 CVA from 환경설정 moves every estimated angle by the same degrees.
  const higher = buildReviewResult({ from: '2026-12-01', days, sessions: [], posture: statistics, eye, keyboard: noKeys, alert: 70, baseCva: 55 });
  assert.equal(higher.rows[0].value, Math.round(neckCva(neck, 55)));
  assert.equal((neckCva(neck, 55) - neckCva(neck)).toFixed(6), '3.000000');
  assert.deepEqual(higher.rows[0].chip, { text: '주의', good: false });

  const stricter = buildReviewResult({ from: '2026-12-01', days, sessions: [], posture: statistics, eye, keyboard: noKeys, alert: 75 });
  assert.deepEqual(stricter.rows.find(row => row.key === 'balance').chip, { text: '주의', good: false });
  assert.deepEqual(stricter.rows.find(row => row.key === 'balance').bands.map(band => band.range), ['75점 미만', '75점 이상']);
  const offline = buildReviewResult({ from: '2026-12-01', days, sessions: [], posture: null, eye: null, keyboard: noKeys, alert: 70 });
  assert.deepEqual(offline.rows.map(row => [row.key, row.usual, row.sub]), [['neck', null, '목 점수 86.7점'], ['balance', null, null], ['blink', null, null]]);
  assert.equal(offline.measured.validRate, null);
});

test('the neck curve joins a session across midnight and needs a minute of observation per point', () => {
  const day = { date: '2026-12-02', keyboard: null, eye: null, posture: posture(2, 40, [['neck', E19, 80, 30]]) };
  const sessions = [
    { id: 'a', policy: E19, bins: [bin(0, 90, 4 * MIN), bin(5, 90, 4 * MIN), bin(20, 70, 5 * MIN)] },
    { id: 'b', policy: E19, bins: [bin(0, 80, MIN), bin(5, 50, MIN / 2)] },
    { id: 'old', policy: 'upper-body-neck-v3', bins: [bin(0, 10, 5 * MIN)] },
    { id: 'a', policy: E19, bins: [bin(25, 60, 5 * MIN)] },
  ];
  const statistics = [stat('2026-11-30', 'turtle', E19, { valid: 10 * MIN, score: 94 })];
  const { curve } = buildReviewResult({ from: '2026-12-02', days: [day], sessions, posture: statistics, eye: null, keyboard: noKeys, alert: 70 });
  assert.deepEqual(curve.keys, ['s0', 's1']);
  assert.deepEqual(curve.rows, [
    { minute: 2.5, s0: neckCva(90), s1: neckCva(80), average: neckCva((90 * 4 * MIN + 80 * MIN) / (5 * MIN)) },
    { minute: 7.5, s0: neckCva(90), s1: null, average: neckCva((90 * 4 * MIN + 50 * MIN / 2) / (4.5 * MIN)) },
    { minute: 12.5, s0: null, s1: null, average: null },
    { minute: 17.5, s0: null, s1: null, average: null },
    { minute: 22.5, s0: neckCva(70), s1: null, average: neckCva(70) },
    { minute: 27.5, s0: neckCva(60), s1: null, average: neckCva(60) },
  ]);
  assert.equal(curve.first, neckCva((90 * 8 * MIN + 80 * MIN + 50 * MIN / 2) / (9.5 * MIN)));
  assert.equal(curve.after, neckCva(65));
  assert.equal(curve.usual, neckCva(94));
  assert.deepEqual(curve.alert, { at: neckCva(70), score: 70 });

  const older = { ...day, posture: posture(1, 20, [['neck', 'upper-body-neck-v3', 72.25, 20]]) };
  const scores = buildReviewResult({ from: '2026-12-02', days: [older], sessions, posture: null, eye: null, keyboard: noKeys, alert: 70 });
  assert.deepEqual(scores.rows.map(row => [row.name, row.valueText, row.unit, row.chip, row.bands.length]), [['목 점수', '72.3', '점', null, 1]]);
  assert.equal(scores.curve.estimate, false);
  assert.deepEqual(scores.curve.rows, [{ minute: 2.5, s0: 10, average: 10 }]);
});

test('daily results show the result table, overview and feedback without generation annotations', () => {
  const day = { date, keyboard: null, eye: { blinkRate: 5, validMinutes: 30 }, posture: posture(3, 30, [['neck', E19, 88, 28], ['balance', BALANCE, 75, 28]]) };
  const statistics = [stat(yesterday, 'turtle', E19, { valid: 10 * MIN, score: 94 }), stat(date, 'turtle', E19, { run: 30 * MIN, valid: 27 * MIN })];
  const result = buildReviewResult({ from: date, days: [day], sessions: [], posture: statistics,
    eye: null, keyboard: { counts: [count(date, 'KeyA', 'preferred', 12)], credit: 70, policyVersion: '' }, alert: 70 });
  const out = renderToStaticMarkup(createElement(ReviewCards, { review, result, title: '11월 28일' }));
  for (const title of ['총평', '결과표', '잘한 점', '아쉬운 점', '다음 목표', '키보드']) assert.match(out, new RegExp(`<section aria-label="${title}"`));
  assert.match(out, /11월 28일 결과예요/);
  assert.match(out, /측정 30분 · 3회 · 제대로 측정한 시간 90%/);
  assert.ok(out.indexOf(review.headline) < out.indexOf('상체를 30분 동안 측정했어요.'));
  assert.ok(out.indexOf('상체를 30분 동안 측정했어요.') < out.indexOf('aria-label="결과표"'));
  assert.match(out, /11월 28일 총평/);
  // The table replaces the server's area paragraphs.
  assert.doesNotMatch(out, /목 점수는 평균 81점이었어요/);
  assert.match(out, /목 각도<span class="review-est">추정 CVA<\/span><span class="review-pos-desc">옆에서 본 목 각도, 클수록 좋아요<\/span>/);
  // 88 points is about 46°, the lower edge of 주의: the band follows the whole number on screen.
  assert.equal(Math.round(neckCva(88)), 46);
  assert.match(out, new RegExp(`aria-label="목 각도 46°, 주의, 이전 7일 ${Math.round(neckCva(94))}°"`));
  // The pin carries the value itself and each band its numbers, instead of 오늘 · 이날 · 이 기간.
  assert.match(out, /<em>46°<\/em>/);
  assert.match(out, /주의<small>46~48°<\/small>/);
  assert.match(out, /좋음<small>49° 이상<\/small>/);
  assert.doesNotMatch(out, /이 기간|이날<|가장 긴 연속 측정|평소|성인 평균/);
  assert.match(out, /20대 평균 52.5°/);
  assert.match(out, /aria-label="깜빡임 5회\/분, 개선 필요"/);
  assert.match(out, /<em>5회\/분<\/em>/);
  assert.match(out, /1분에 깜빡인 횟수/);
  assert.match(out, /키별 히트맵/);
  assert.match(out, /<li[^>]*>측정 후반에 턱이 앞으로 나오는지 확인하기<\/li>/);
  assert.match(out, /좌우 균형은 관찰 시간이 짧았어요/);
  assert.match(out, /목 각도는 목 점수로 추정한 값이고, 좋음·주의 구간과 평균은 비교를 위한 참고값이에요. 진단이 아니에요./);
  assert.doesNotMatch(out, /gemma3:4b|기본 습관 제안|AI 코멘트/);
});
