// JPEG-encodes one scaled keyboard-camera frame off the page's main thread.
import type { EncodeReply, EncodeRequest } from './frameEncoder.ts';

let canvas: OffscreenCanvas | null = null;

self.onmessage = async (event: MessageEvent<EncodeRequest>) => {
  const { id, bitmap, quality } = event.data;
  let reply: EncodeReply;
  try {
    if (!canvas || canvas.width !== bitmap.width || canvas.height !== bitmap.height) canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('bitmaprenderer');
    if (!context) throw new Error('bitmaprenderer context unavailable');
    // Hands the frame to the canvas without another copy; the bitmap is detached afterwards.
    context.transferFromImageBitmap(bitmap);
    reply = { id, blob: await canvas.convertToBlob({ type: 'image/jpeg', quality }) };
  } catch (error) {
    reply = { id, error: error instanceof Error ? error.message : String(error) };
  } finally {
    bitmap.close();
  }
  self.postMessage(reply);
};
