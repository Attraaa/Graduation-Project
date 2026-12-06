import type { FaceLandmarkerResult } from '@mediapipe/tasks-vision';

/**
 * FaceLandmarker options shared by the worker and the main-thread fallback. The head matrix is extra output for the
 * neck model (E19); two faces let blink measurement withhold frames that show another person (observation.ts).
 */
export const FACE_OPTIONS = {
  runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
  minFaceDetectionConfidence: 0.6, minFacePresenceConfidence: 0.6, minTrackingConfidence: 0.6,
} as const;

export type FaceResult = Pick<FaceLandmarkerResult, 'faceLandmarks' | 'faceBlendshapes' | 'facialTransformationMatrixes'>;
export type FaceRequest = { type: 'init'; wasm: string; model: string } | { type: 'detect'; id: number; bitmap: ImageBitmap; t: number };
export type FaceReply = { type: 'ready' } | { type: 'result'; id: number; result: FaceResult } | { type: 'error'; id?: number; message: string };
