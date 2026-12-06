import { initializeMediaPipe } from '../session/mediaPipeInitialization.ts';
import { FACE_OPTIONS, type FaceReply, type FaceRequest, type FaceResult } from './faceProtocol.ts';

/**
 * FaceLandmarker for blink measurement and the neck model (2026-12-06). It runs in a worker: on the page's main thread
 * its CPU inference took about a third of the time, which with the upper body and keyboard both running left a slower
 * PC no time for keyboard frames and input. Where a worker cannot start it, it runs on the page as before.
 */
export interface FaceAnalysis {
  readonly inWorker: boolean;
  /** Analyses what `source` shows now; `t` is that capture time (performance.now), strictly increasing. */
  detect(source: HTMLCanvasElement | HTMLVideoElement, t: number): Promise<FaceResult>;
  close(): void;
}
export type FacePaths = { wasm: string; model: string };

const READY_LIMIT_MS = 30_000;
const defaultWorker = () => new Worker(new URL('./faceWorker.ts', import.meta.url), { type: 'module' });

export async function createFaceAnalysis(paths: FacePaths, createWorker: () => Worker = defaultWorker,
  fallback: (paths: FacePaths) => Promise<FaceAnalysis> = mainThreadFace): Promise<FaceAnalysis> {
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined') {
    let worker: Worker | null = null;
    try {
      worker = createWorker();
      return await workerFace(worker, paths);
    } catch {
      worker?.terminate();
    }
  }
  return fallback(paths);
}

function workerFace(worker: Worker, paths: FacePaths): Promise<FaceAnalysis> {
  return new Promise((resolve, reject) => {
    let next = 0, ready = false, closed = false;
    const pending = new Map<number, { resolve: (result: FaceResult) => void; reject: (error: Error) => void }>();
    const failAll = (error: Error) => { for (const request of pending.values()) request.reject(error); pending.clear(); };
    const timer = setTimeout(() => reject(new Error('얼굴 분석 작업자가 시작되지 않았습니다.')), READY_LIMIT_MS);
    const analysis: FaceAnalysis = {
      inWorker: true,
      async detect(source, t) {
        if (closed) throw new Error('얼굴 분석을 종료했습니다.');
        const bitmap = await createImageBitmap(source);
        if (closed) { bitmap.close(); throw new Error('얼굴 분석을 종료했습니다.'); }
        const id = ++next;
        return new Promise<FaceResult>((resolveResult, rejectResult) => {
          pending.set(id, { resolve: resolveResult, reject: rejectResult });
          worker.postMessage({ type: 'detect', id, bitmap, t } satisfies FaceRequest, [bitmap]);
        });
      },
      close() { closed = true; clearTimeout(timer); worker.terminate(); failAll(new Error('얼굴 분석을 종료했습니다.')); },
    };
    worker.onmessage = (event: MessageEvent<FaceReply>) => {
      const reply = event.data;
      if (reply.type === 'ready') { ready = true; clearTimeout(timer); resolve(analysis); return; }
      if (reply.type === 'result') { const request = pending.get(reply.id); pending.delete(reply.id); request?.resolve(reply.result); return; }
      const error = new Error(reply.message);
      if (!ready) { clearTimeout(timer); reject(error); return; }
      if (reply.id === undefined) { failAll(error); return; }
      const request = pending.get(reply.id); pending.delete(reply.id); request?.reject(error);
    };
    worker.onerror = event => {
      const error = new Error(event.message || '얼굴 분석 작업자가 멈췄습니다.');
      if (!ready) { clearTimeout(timer); reject(error); } else failAll(error);
    };
    worker.postMessage({ type: 'init', ...paths } satisfies FaceRequest);
  });
}

async function mainThreadFace(paths: FacePaths): Promise<FaceAnalysis> {
  const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(paths.wasm);
  const model = await initializeMediaPipe(() => FaceLandmarker.createFromOptions(files,
    { baseOptions: { modelAssetPath: paths.model, delegate: 'CPU' }, ...FACE_OPTIONS }), true);
  return { inWorker: false, detect: async (source, t) => model.detectForVideo(source, t), close: () => model.close() };
}
