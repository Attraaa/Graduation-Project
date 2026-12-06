import type { NeckFrame } from './model.ts';

/**
 * [역할: 같은 캔버스 프레임의 포즈와 얼굴 결과를 E19 입력 한 장으로 묶기]
 * 앱은 포즈(PostureMonitor)와 얼굴(EyeMonitor)을 서로 다른 주기로 돌리므로, 얼굴 결과를 캡처 시각과 함께 잠깐 보관했다가
 * 포즈가 본 것과 같은 영상 프레임(videoTime)의 얼굴을 고릅니다. 같은 프레임이 없으면 가장 가까운 시각(최대 70ms)의 얼굴을 씁니다.
 * 2026-12-07부터 얼굴 분석은 Worker에서 돌아 포즈 결과보다 늦게 끝날 수 있습니다. 그래서 포즈 분석은 얼굴 분석을 보낸 직후에
 * 같은 캔버스 프레임을 잡고(afterSend, 얼굴 전송이 FACE_SEND_WAIT_MS 동안 없으면 혼자 진행), 결과가 나오면 70ms 안에 보낸 얼굴 분석이
 * 끝날 때까지(최대 FACE_WAIT_MS) 기다린 뒤 짝을 고릅니다. 두 분석이 한 스레드에서 돌던 때처럼 같은 프레임끼리 묶입니다.
 */
export interface Landmark { x: number; y: number; z?: number; visibility?: number }
export interface FaceSample {
  /** 얼굴 분석에 넘긴 캡처 시각(performance.now 기준). */
  t: number;
  /** 그때 캔버스에 그려져 있던 영상 시각(같은 프레임 판별용). */
  videoTime: number;
  generation?: number;
  faces: readonly (readonly Landmark[])[];
  matrices: readonly { data: ArrayLike<number> }[];
}

export const FACE_MATCH_MS = 70;
/** 포즈 프레임이 같은 무렵 보낸 얼굴 분석을 기다리는 최대 시간(얼굴 Worker 응답 p95는 약 24–47ms였습니다). */
export const FACE_WAIT_MS = 150;
/** 포즈 분석이 다음 프레임을 잡기 전에 얼굴 분석 전송을 기다리는 최대 시간(그동안 없으면 혼자 다음 프레임을 잡습니다). */
export const FACE_SEND_WAIT_MS = 100;

export function createFaceBuffer(size = 12) {
  let items: FaceSample[] = [];
  // 보냈지만 아직 답이 없는 얼굴 분석(캡처 시각·세대)과, 그것을 기다리는 포즈 프레임.
  let running: { t: number; generation?: number }[] = [];
  let waiters: (() => void)[] = [];
  // 다음 얼굴 분석 전송 직후에 같은 프레임을 잡으려는 포즈 분석.
  let senders: (() => void)[] = [];
  const wake = () => { const ready = waiters; waiters = []; ready.forEach(check => check()); };
  const settle = (t: number) => {
    if (!running.some(item => item.t === t)) return;
    running = running.filter(item => item.t !== t);
    wake();
  };
  return {
    push(sample: FaceSample) { items = [...items.slice(1 - size), sample]; settle(sample.t); },
    /** 캡처 시각 t의 얼굴 분석을 보냈습니다. 결과 없이 끝나면 돌려준 함수를 부릅니다(같은 t의 push도 끝냅니다). */
    expect(t: number, generation?: number) {
      running = [...running.slice(-7), { t, generation }];
      // After the sender's current task (it snapshots the canvas first), still on the same canvas frame.
      const ready = senders; senders = [];
      ready.forEach(next => queueMicrotask(next));
      return () => settle(t);
    },
    /** 다음 얼굴 분석을 보낸 직후(같은 캔버스 프레임) next를 부르고, limitMs 안에 보내지 않으면 그때 부릅니다. 취소 함수를 돌려줍니다. */
    afterSend(next: () => void, limitMs = FACE_SEND_WAIT_MS) {
      let done = false;
      const run = () => { if (done) return; done = true; clearTimeout(timer); senders = senders.filter(item => item !== run); next(); };
      const timer = setTimeout(run, limitMs);
      senders.push(run);
      return () => { done = true; clearTimeout(timer); senders = senders.filter(item => item !== run); };
    },
    clear() { items = []; running = []; wake(); },
    /**
     * 캡처 시각 t의 포즈 프레임과 maxGapMs 안에 보낸 얼굴 분석(같은 세대)이 아직 돌고 있으면, 모두 끝나거나 limitMs가 지나면 풀립니다.
     * 기다릴 분석이 없으면 null이라 바로 match합니다.
     */
    settled(t: number, generation?: number, maxGapMs = FACE_MATCH_MS, limitMs = FACE_WAIT_MS): Promise<void> | null {
      const related = () => running.some(item => (generation === undefined || item.generation === generation) && Math.abs(item.t - t) <= maxGapMs);
      if (!related()) return null;
      return new Promise(resolve => {
        let done = false;
        const finish = () => { if (!done) { done = true; clearTimeout(timer); resolve(); } };
        const check = () => { if (done) return; if (related()) waiters.push(check); else finish(); };
        const timer = setTimeout(finish, limitMs);
        waiters.push(check);
      });
    },
    /** 같은 영상 프레임의 얼굴 결과, 없으면 maxGapMs 이내에서 캡처 시각이 가장 가까운 결과. */
    match(t: number, videoTime: number, maxGapMs = FACE_MATCH_MS, generation?: number): FaceSample | null {
      const current = generation === undefined ? items : items.filter(item => item.generation === generation);
      const same = current.findLast(item => item.videoTime === videoTime);
      if (same) return same;
      let best: FaceSample | null = null;
      for (const item of current) if (Math.abs(item.t - t) <= maxGapMs && (!best || Math.abs(item.t - t) < Math.abs(best.t - t))) best = item;
      return best;
    },
  };
}
export type FaceBuffer = ReturnType<typeof createFaceBuffer>;

/** 얼굴이 여럿이면 얼굴 1번 점(코끝)이 포즈 코(0번)와 가장 가까운 얼굴을 고릅니다(정규화 좌표 거리). */
export function neckFrame(t: number, pose: readonly Landmark[] | undefined, face: FaceSample | null, imageW: number, imageH: number): NeckFrame {
  const points = pose && pose.length >= 13 ? pose.slice(0, 13).map(p => [p.x, p.y, p.z ?? 0, p.visibility ?? 0]) : null;
  let best = -1;
  if (points && face) {
    let distance = Infinity;
    face.faces.forEach((mesh, index) => {
      const d = Math.hypot(mesh[1].x - points[0][0], mesh[1].y - points[0][1]);
      if (d < distance && face.matrices[index]) { distance = d; best = index; }
    });
  }
  return {
    t, pose: points, imageW, imageH,
    face: best < 0 ? null : face!.faces[best].map(p => [p.x, p.y, p.z ?? 0]),
    fmat: best < 0 ? null : Array.from(face!.matrices[best].data),
  };
}
