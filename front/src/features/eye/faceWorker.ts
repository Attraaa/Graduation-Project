// FaceLandmarker off the page's main thread (2026-12-06): the same model, options and frames as before.
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { FACE_OPTIONS, type FaceReply, type FaceRequest } from './faceProtocol.ts';

// tasks-vision runs its wasm loader with importScripts, and in a module worker with self.import(url). The loader is a
// classic script whose top-level ModuleFactory has to become a global, so run it as a module that publishes it.
// As a module it is strict: its log helper declares custom_dbg inside an if block, which strict code cannot see
// outside the block. The same helper (console.warn) is defined here, so the loader finds it.
Object.assign(self, { custom_dbg: (...args: unknown[]) => console.warn(...args) });
(self as unknown as { import: (url: string) => Promise<unknown> }).import = async url => {
  const code = await (await fetch(url)).text();
  const href = URL.createObjectURL(new Blob([code, '\n;self.ModuleFactory = ModuleFactory;\n'], { type: 'text/javascript' }));
  try { return await import(/* @vite-ignore */ href); } finally { URL.revokeObjectURL(href); }
};

let model: FaceLandmarker | null = null;
const post = (reply: FaceReply) => self.postMessage(reply);
const text = (error: unknown) => (error instanceof Error ? error.message : String(error));

self.onmessage = async (event: MessageEvent<FaceRequest>) => {
  const message = event.data;
  if (message.type === 'init') {
    try {
      const files = await FilesetResolver.forVisionTasks(message.wasm);
      model = await FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: message.model, delegate: 'CPU' }, ...FACE_OPTIONS });
      post({ type: 'ready' });
    } catch (error) { post({ type: 'error', message: text(error) }); }
    return;
  }
  const { id, bitmap, t } = message;
  try {
    if (!model) throw new Error('얼굴 모델이 준비되지 않았습니다.');
    const { faceLandmarks, faceBlendshapes, facialTransformationMatrixes } = model.detectForVideo(bitmap, t);
    post({ type: 'result', id, result: { faceLandmarks, faceBlendshapes, facialTransformationMatrixes: facialTransformationMatrixes ?? [] } });
  } catch (error) {
    post({ type: 'error', id, message: text(error) });
  } finally {
    bitmap.close();
  }
};
