import { averageScore } from '../../../../database/contracts.ts';
import type { RecordMode, StatisticsRow } from '../../../../database/contracts.ts';
import { eyeRate } from '../../../../database/eye.ts';
import type { EyeStatisticsRow } from '../../../../database/eye.ts';
import { keyboardSummary } from '../../../../database/keyboard.ts';
import type { KeyboardCount } from '../../../../database/keyboard.ts';
import type { DailyPostureScore, DailyReviewInput } from '../../../../database/localReview.ts';
import { latestPolicyGroups } from '../dashboard/summary.ts';
import { BASE_CVA, estimatedCva, neckLoadPct } from '../posture/modes/turtle.ts';
import type { NeckSession } from '../records/dailyPostureReview.ts';

/**
 * AI 총평 결과표 (시안 6, 2026-12-05): each value of the chosen 1–7 days against short reference bands, and the neck
 * curve since the start of each measurement. Code makes every number here; the server review only adds its text.
 * The bases of the bands are in docs/ai-review.md. They are reference values for comparison, not diagnoses.
 */
/** `range` is the band's numbers as shown, e.g. 40~45° for a whole-degree value. */
export type Band = { from: number; to: number; label: string; range?: string; good?: boolean };
export type Chip = { text: string; good: boolean };
export interface ResultRow {
  key: 'neck' | 'balance' | 'shoulder' | 'blink';
  name: string;
  /** One line on what the value is. */
  desc: string;
  /** The value is the estimated CVA converted from the neck score. */
  estimate: boolean;
  value: number; valueText: string; unit: string;
  chip: Chip | null; sub: string | null;
  min: number; max: number; bands: Band[];
  marks: { at: number; label: string; align?: 'start' }[];
  usual: { at: number; text: string } | null;
}
export type CurveRow = { minute: number; average: number | null } & Record<string, number | null>;
export interface NeckCurve {
  estimate: boolean;
  /** One row per five minutes since the start (at the middle of the bin); `s0`… are the sessions. */
  rows: CurveRow[]; keys: string[];
  usual: number | null;
  /** The alert line in the curve's unit, and the score it stands for. */
  alert: { at: number; score: number };
  first: number | null; after: number | null;
}
export interface KeyboardResult {
  counts: KeyboardCount[]; credit: number; policyVersion: string;
  score: number | null; consistency: number | null; judged: number;
}
export interface ReviewResult {
  measured: { minutes: number; sessions: number; validRate: number | null } | null;
  rows: ResultRow[];
  curve: NeckCurve | null;
  keyboard: KeyboardResult | null;
}
export interface ResultSources {
  /** First chosen date: statistics rows before it are 평소. */
  from: string;
  days: DailyReviewInput[];
  sessions: NeckSession[];
  /** Statistics rows from USUAL_DAYS before `from` to the last chosen date; null when they could not be read. */
  posture: StatisticsRow[] | null;
  eye: EyeStatisticsRow[] | null;
  keyboard: Pick<KeyboardResult, 'counts' | 'credit' | 'policyVersion'>;
  /** The user's alert line for neck and balance scores. */
  alert: number;
  /** The user's 기준 CVA (Settings): the estimated angle of a neck score of 100. */
  baseCva?: number;
}

export const USUAL_DAYS = 7;
/**
 * Neck angle grades in estimated CVA degrees from seated 18–25-year-olds (Zárate-Tejero 2024, 52.55° ± 6.78):
 * 좋음 from about the mean − 0.5 SD (49°), 개선 필요 below about the mean − 1 SD (46°). The track runs 34–58°.
 */
export const NECK_BANDS: Band[] = [
  { from: 34, to: 46, label: '개선 필요', range: '46° 미만' }, { from: 46, to: 49, label: '주의', range: '46~48°' },
  { from: 49, to: 58, label: '좋음', range: '49° 이상', good: true },
];
const YOUNG_CVA = 52.5;
/** Everyday blinks per minute of adults. */
const BLINK_AVERAGE = 15;
/**
 * Blinks per minute, shown whole: 12 keeps a blink at least every 5 s (a tear break-up time of 5 s or less is a dry-eye
 * criterion), and under 8 is as low as screen work brings it (about 6–7).
 */
const BLINK_BANDS: Band[] = [
  { from: 0, to: 8, label: '개선 필요', range: '8회 미만' }, { from: 8, to: 12, label: '주의', range: '8~11회' },
  { from: 12, to: 30, label: '좋음', range: '12회 이상', good: true },
];
/** Name of 평소 on screen: the days it covers. */
const BEFORE = `이전 ${USUAL_DAYS}일`;
/** Short on purpose: what the number is and which way is better, nothing more. */
const DESC = {
  angle: '옆에서 본 목 각도, 클수록 좋아요', neck: '높을수록 좋아요', balance: '높을수록 좋아요', shoulder: '높을수록 좋아요',
  blink: '1분에 깜빡인 횟수',
};
export const FIRST_MINUTES = 20;
const BIN_MINUTES = 5;
/** A curve point needs a minute of observed time in its five minutes. */
const MIN_POINT_MS = 60_000;

const E19_NECK = 'upper-body-neck-e19-';
const one = (value: number) => Math.round(value * 10) / 10;
const sum = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((total, row) => total + pick(row), 0);
/** The band of the number on screen, so a value shown as 46° is never called 주의. */
const chipOf = (bands: Band[], shown: number): Chip => {
  const band = bands.find(item => shown < item.to) ?? bands[bands.length - 1];
  return { text: band.label, good: !!band.good };
};
export const neckCva = (score: number, baseCva: number = BASE_CVA.default) => estimatedCva(baseCva, neckLoadPct(score));

/** Days in date order; only the policy of the latest day counts, so different scores are never averaged together. */
function rangeScore(days: DailyReviewInput[], metric: DailyPostureScore['metric']) {
  const scores = days.flatMap(day => day.posture?.scores.filter(score => score.metric === metric) ?? []);
  const policy = scores.at(-1)?.policyVersion;
  const same = scores.filter(score => score.policyVersion === policy);
  const valid = sum(same, score => score.validMinutes);
  return valid > 0 ? { policy, mean: sum(same, score => score.mean * score.validMinutes) / valid } : null;
}

function usualScore(rows: StatisticsRow[] | null, from: string, mode: RecordMode, policy: string | undefined) {
  const usual = (rows ?? []).filter(row => row.date < from && row.mode === mode && row.scorePolicyVersion === policy);
  return averageScore({ validMs: sum(usual, row => row.validMs), scoreTimeSum: sum(usual, row => row.scoreTimeSum) });
}

function scoreRow(key: 'neck' | 'shoulder', name: string, mean: number, usual: number | null): ResultRow {
  // Older score policies have no reference bands: the score sits on a plain 0–100 track.
  return { key, name, desc: DESC[key], estimate: false, value: mean, valueText: one(mean).toFixed(1), unit: '점', chip: null, sub: null,
    min: 0, max: 100, bands: [{ from: 0, to: 100, label: '' }], marks: [],
    usual: usual === null ? null : { at: usual, text: `${BEFORE} ${one(usual).toFixed(1)}점` } };
}

function neckCurve(sessions: NeckSession[], policy: string | undefined, convert: (score: number) => number) {
  const bySession = new Map<string, Map<number, { weighted: number; valid: number }>>();
  for (const session of sessions) {
    if (session.policy !== policy) continue;
    // A session that runs past midnight comes in once per day; its bins count from the same start.
    const bins = bySession.get(session.id) ?? new Map<number, { weighted: number; valid: number }>();
    for (const bin of session.bins) {
      const total = bins.get(bin.minute) ?? { weighted: 0, valid: 0 };
      total.weighted += bin.weighted;
      total.valid += bin.valid;
      bins.set(bin.minute, total);
    }
    bySession.set(session.id, bins);
  }
  if (!bySession.size) return null;
  const all = [...bySession.values()];
  const keys = all.map((_, index) => `s${index}`);
  const end = Math.max(...all.flatMap(bins => [...bins.keys()])) + BIN_MINUTES;
  const early = { weighted: 0, valid: 0 }, late = { weighted: 0, valid: 0 };
  const point = (total: { weighted: number; valid: number }) => total.valid >= MIN_POINT_MS ? convert(total.weighted / total.valid) : null;
  const rows: CurveRow[] = [];
  for (let minute = 0; minute < end; minute += BIN_MINUTES) {
    const row: CurveRow = { minute: minute + BIN_MINUTES / 2, average: null };
    const total = { weighted: 0, valid: 0 };
    all.forEach((bins, index) => {
      const bin = bins.get(minute);
      row[keys[index]] = bin ? point(bin) : null;
      if (!bin) return;
      const part = minute < FIRST_MINUTES ? early : late;
      for (const target of [total, part]) { target.weighted += bin.weighted; target.valid += bin.valid; }
    });
    row.average = point(total);
    rows.push(row);
  }
  const mean = (part: { weighted: number; valid: number }) => part.valid > 0 ? convert(part.weighted / part.valid) : null;
  return { rows, keys, first: mean(early), after: mean(late) };
}

export function buildReviewResult({ from, days, sessions, posture, eye, keyboard, alert, baseCva }: ResultSources): ReviewResult {
  const cva = (score: number) => neckCva(score, baseCva);
  const rows: ResultRow[] = [];
  const current = (posture ?? []).filter(row => row.date >= from);
  let curve: NeckCurve | null = null;

  const neck = rangeScore(days, 'neck');
  if (neck) {
    const usual = usualScore(posture, from, 'turtle', neck.policy);
    const estimate = !!neck.policy?.startsWith(E19_NECK);
    const convert = estimate ? cva : (score: number) => score;
    if (estimate) {
      const degrees = Math.round(cva(neck.mean));
      rows.push({ key: 'neck', name: '목 각도', desc: DESC.angle, estimate, value: degrees, valueText: `${degrees}°`, unit: '',
        chip: chipOf(NECK_BANDS, degrees), sub: `목 점수 ${one(neck.mean).toFixed(1)}점`,
        min: NECK_BANDS[0].from, max: NECK_BANDS[NECK_BANDS.length - 1].to, bands: NECK_BANDS,
        marks: [{ at: YOUNG_CVA, label: `20대 평균 ${YOUNG_CVA}°` }],
        usual: usual === null ? null : { at: cva(usual), text: `${BEFORE} ${Math.round(cva(usual))}°` } });
    } else rows.push(scoreRow('neck', '목 점수', neck.mean, usual));
    const line = neckCurve(sessions, neck.policy, convert);
    if (line) curve = { estimate, ...line, usual: usual === null ? null : convert(usual), alert: { at: convert(alert), score: alert } };
  }

  for (const metric of ['balance', 'shoulder'] as const) {
    const side = rangeScore(days, metric);
    if (!side) continue;
    const usual = usualScore(posture, from, 'balance', side.policy);
    if (metric === 'shoulder') { rows.push(scoreRow('shoulder', '어깨', side.mean, usual)); continue; }
    const bands: Band[] = [
      { from: 0, to: alert, label: '주의', range: `${alert}점 미만` }, { from: alert, to: 100, label: '좋음', range: `${alert}점 이상`, good: true },
    ];
    const shown = one(side.mean);
    rows.push({ key: 'balance', name: '좌우 균형', desc: DESC.balance, estimate: false, value: side.mean, valueText: shown.toFixed(1), unit: '점',
      chip: chipOf(bands, shown), sub: null, min: 0, max: 100, bands, marks: [],
      usual: usual === null ? null : { at: usual, text: `${BEFORE} ${one(usual).toFixed(1)}점` } });
  }

  const eyes = days.flatMap(day => day.eye && day.eye.blinkRate !== null ? [{ rate: day.eye.blinkRate, minutes: day.eye.validMinutes }] : []);
  const eyeMinutes = sum(eyes, day => day.minutes);
  if (eyeMinutes > 0) {
    const rate = Math.round(sum(eyes, day => day.rate * day.minutes) / eyeMinutes);
    const earlier = latestPolicyGroups({ posture: null, eye, keyboard: null }).eye.filter(row => row.date < from);
    const usual = eyeRate({ validMs: sum(earlier, row => row.validMs), blinks: sum(earlier, row => row.blinks) });
    rows.push({ key: 'blink', name: '깜빡임', desc: DESC.blink, estimate: false, value: rate, valueText: String(rate), unit: '회/분',
      chip: chipOf(BLINK_BANDS, rate), sub: usual === null ? null : `${BEFORE} ${Math.round(usual)}회`, min: 0, max: 30,
      bands: BLINK_BANDS, marks: [{ at: BLINK_AVERAGE, label: `평균 ${BLINK_AVERAGE}회` }], usual: null });
  }

  const postureDays = days.flatMap(day => day.posture ? [day.posture] : []);
  const run = sum(current, row => row.runMs);
  const summary = keyboard.counts.length ? keyboardSummary(keyboard.counts, keyboard.credit) : null;
  return {
    measured: postureDays.length ? {
      minutes: sum(postureDays, day => day.measuredMinutes), sessions: sum(postureDays, day => day.sessions),
      validRate: run > 0 ? Math.min(100, sum(current, row => row.validMs) * 100 / run) : null,
    } : null,
    rows, curve,
    keyboard: summary && { ...keyboard, score: summary.score, consistency: summary.consistency, judged: summary.valid },
  };
}
