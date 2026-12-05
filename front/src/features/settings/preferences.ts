import { BASE_CVA } from '../posture/modes/turtle.ts';

export const UPPER_MEASUREMENT = Object.freeze({ balanceSensitivity: 10, eyeSensitivity: 'normal' } as const);

/**
 * 기준 CVA(°): 바른 자세(목 점수 100점)일 때의 화면 추정 CVA, 40–60의 정수(기본 52°). 환경설정의 상체 측정에서 바꿉니다.
 * 표시에만 쓰므로 바꾸면 바로 반영되고 저장된 점수는 그대로입니다. 2026-11-27부터 50°로 고정했던 것을 12-05에 설정으로
 * 되살렸고, 예전 키(`moti.settings.baseCva`)에 남은 50° 시절 값이 새 기본값을 가리지 않게 새 키를 씁니다.
 */
export const BASE_CVA_KEY = 'postureAI.baseCva';
export const BASE_CVA_CHANGED = 'moti:base-cva-changed';

export function normalizeBaseCva(value: unknown) {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.min(BASE_CVA.max, Math.max(BASE_CVA.min, Math.round(number))) : BASE_CVA.default;
}
export function readBaseCva(store?: Pick<Storage, 'getItem'>) {
  try { return normalizeBaseCva((store ?? localStorage).getItem(BASE_CVA_KEY)); }
  catch { return BASE_CVA.default; }
}
/** For useSyncExternalStore: 환경설정 sends BASE_CVA_CHANGED after saving a new value. */
export function subscribeBaseCva(listener: () => void) {
  window.addEventListener(BASE_CVA_CHANGED, listener);
  return () => window.removeEventListener(BASE_CVA_CHANGED, listener);
}
