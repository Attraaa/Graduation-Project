/**
 * Keyboard analysis frames are JPEG-encoded in a worker (2026-12-06). Chromium's HTMLCanvasElement.toBlob encodes in
 * the page's idle time, so while the upper body was analysed on a slower PC a frame waited 100–800 ms and the
 * one-frame pipeline fell to 3–5 frames a second. The frame is still scaled on the page (a GPU draw, as before);
 * only that small frame goes to the worker to be read back and encoded. Without workers it uses toBlob.
 */
export type EncodeRequest = { id: number; bitmap: ImageBitmap; quality: number };
export type EncodeReply = { id: number; blob?: Blob; error?: string };

export function createFrameEncoder(createWorker: () => Worker = () => new Worker(new URL('./frameEncoder.worker.ts', import.meta.url), { type: 'module' })) {
  let worker: Worker | null = null;
  let failed = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined';
  let closed = false, next = 0;
  let scaled: HTMLCanvasElement | null = null;
  const pending = new Map<number, (blob: Blob | null) => void>();
  const settle = () => { for (const resolve of pending.values()) resolve(null); pending.clear(); };
  const ready = () => {
    if (worker || failed || closed) return worker;
    try {
      const created = createWorker();
      // A broken worker drops the frames it holds; later frames use toBlob.
      const fail = () => { failed = true; created.terminate(); if (worker === created) worker = null; settle(); };
      created.onmessage = (event: MessageEvent<EncodeReply>) => {
        if (event.data.error !== undefined) { fail(); return; }
        const resolve = pending.get(event.data.id);
        pending.delete(event.data.id);
        resolve?.(event.data.blob ?? null);
      };
      created.onerror = fail;
      worker = created;
    } catch { failed = true; }
    return worker;
  };
  return {
    /** Scales `source` now and resolves with the JPEG, or null when the frame was dropped. */
    async encode(source: HTMLCanvasElement, width: number, height: number, quality: number): Promise<Blob | null> {
      if (closed) return null;
      const target = ready();
      const canvas = scaled ??= document.createElement('canvas');
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      const context = canvas.getContext('2d');
      if (!context) return null;
      context.drawImage(source, 0, 0, width, height);
      if (!target) return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      const bitmap = await createImageBitmap(canvas);
      if (closed || worker !== target) { bitmap.close(); return null; }
      const id = ++next;
      return new Promise(resolve => {
        pending.set(id, resolve);
        target.postMessage({ id, bitmap, quality } satisfies EncodeRequest, [bitmap]);
      });
    },
    close() { closed = true; worker?.terminate(); worker = null; settle(); },
  };
}
