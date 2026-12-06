/**
 * Browser stand-ins for worker clients (frame encoder, face analysis): a Worker that records what it is sent and
 * answers only when the test says so, createImageBitmap snapshots, and a document canvas for the toBlob fallback.
 */
export class FakeWorker {
  posted = [];
  terminated = false;
  onmessage = null;
  onerror = null;
  postMessage(message, transfer) { this.posted.push({ message, transfer }); }
  terminate() { this.terminated = true; }
  reply(data) { this.onmessage?.({ data }); }
}

/** Lets createImageBitmap promises and the awaits behind them settle. */
export const settle = () => new Promise(resolve => setImmediate(resolve));

/** Installs the globals until the test ends (once per test); `worker: false` leaves Worker and OffscreenCanvas absent. */
export function useBrowserGlobals(t, { worker = true } = {}) {
  const names = ['Worker', 'OffscreenCanvas', 'createImageBitmap', 'document'];
  const saved = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  t.after(() => names.forEach((name, index) => {
    if (saved[index]) Object.defineProperty(globalThis, name, saved[index]); else delete globalThis[name];
  }));
  const define = (name, value) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  const bitmaps = [], canvases = [];
  if (worker) { define('Worker', FakeWorker); define('OffscreenCanvas', class {}); } else { delete globalThis.Worker; delete globalThis.OffscreenCanvas; }
  define('createImageBitmap', async source => {
    const bitmap = { source, closed: false, close() { this.closed = true; } };
    bitmaps.push(bitmap);
    return bitmap;
  });
  define('document', { createElement: () => {
    const canvas = { width: 0, height: 0, drawn: [],
      getContext: () => ({ drawImage: (...args) => canvas.drawn.push(args) }),
      toBlob: (resolve, type, quality) => resolve({ type, quality, width: canvas.width, height: canvas.height }) };
    canvases.push(canvas);
    return canvas;
  } });
  return { bitmaps, canvases };
}
