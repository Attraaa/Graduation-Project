import assert from 'node:assert/strict';
import test from 'node:test';
import { createFrameEncoder } from '../src/features/keyboard/frameEncoder.ts';
import { FakeWorker, settle, useBrowserGlobals } from './fixtures/fake-worker.mjs';

const source = { width: 1280, height: 720 };

test('frames are scaled on the page, encoded in the worker, and each answer resolves its own frame', async t => {
  const { canvases } = useBrowserGlobals(t);
  let worker;
  const encoder = createFrameEncoder(() => (worker = new FakeWorker()));
  const first = encoder.encode(source, 960, 540, .72);
  const second = encoder.encode(source, 960, 540, .72);
  await settle();
  assert.equal(canvases.length, 1);
  assert.deepEqual([canvases[0].width, canvases[0].height], [960, 540]);
  assert.deepEqual(canvases[0].drawn, [[source, 0, 0, 960, 540], [source, 0, 0, 960, 540]]);
  const [a, b] = worker.posted;
  assert.deepEqual({ ...a.message, bitmap: 'snapshot' }, { id: 1, bitmap: 'snapshot', quality: .72 });
  assert.equal(a.message.bitmap.source, canvases[0]);
  assert.deepEqual(a.transfer, [a.message.bitmap]);
  worker.reply({ id: b.message.id, blob: 'jpeg-2' });
  worker.reply({ id: a.message.id, blob: 'jpeg-1' });
  assert.equal(await first, 'jpeg-1');
  assert.equal(await second, 'jpeg-2');
});

test('a worker that fails or cannot encode drops the frames it holds and later frames use toBlob', async t => {
  useBrowserGlobals(t);
  for (const fail of [worker => worker.onerror(new Event('error')), worker => worker.reply({ id: 1, error: 'bitmaprenderer context unavailable' })]) {
    let worker;
    const encoder = createFrameEncoder(() => (worker = new FakeWorker()));
    const held = encoder.encode(source, 960, 540, .72);
    await settle();
    fail(worker);
    assert.equal(await held, null);
    assert.equal(worker.terminated, true);
    assert.deepEqual(await encoder.encode(source, 960, 540, .72), { type: 'image/jpeg', quality: .72, width: 960, height: 540 });
    assert.equal(worker.posted.length, 1);
  }
});

test('without worker support the frame is encoded with toBlob', async t => {
  useBrowserGlobals(t, { worker: false });
  const encoder = createFrameEncoder(() => assert.fail('no worker without OffscreenCanvas'));
  assert.deepEqual(await encoder.encode(source, 640, 360, .72), { type: 'image/jpeg', quality: .72, width: 640, height: 360 });
});

test('a worker that cannot be created leaves encoding to toBlob', async t => {
  useBrowserGlobals(t);
  const encoder = createFrameEncoder(() => { throw new Error('blocked by policy'); });
  assert.deepEqual(await encoder.encode(source, 640, 360, .72), { type: 'image/jpeg', quality: .72, width: 640, height: 360 });
});

test('close drops frames in flight, releases a snapshot taken meanwhile and refuses later frames', async t => {
  const { bitmaps } = useBrowserGlobals(t);
  let worker;
  const encoder = createFrameEncoder(() => (worker = new FakeWorker()));
  const sent = encoder.encode(source, 960, 540, .72);
  await settle();
  const snapshotting = encoder.encode(source, 960, 540, .72);
  encoder.close();
  assert.equal(await sent, null);
  assert.equal(await snapshotting, null);
  assert.equal(bitmaps[1].closed, true);
  assert.equal(worker.terminated, true);
  assert.equal(worker.posted.length, 1);
  assert.equal(await encoder.encode(source, 960, 540, .72), null);
});
