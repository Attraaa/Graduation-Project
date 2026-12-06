import assert from 'node:assert/strict';
import test from 'node:test';
import { createFaceAnalysis } from '../src/features/eye/faceAnalysis.ts';
import { FakeWorker, settle, useBrowserGlobals } from './fixtures/fake-worker.mjs';

const paths = { wasm: 'file:///app/mediapipe/face/wasm', model: 'file:///app/models/face_landmarker.task' };
const answer = x => ({ faceLandmarks: [[{ x, y: x }]], faceBlendshapes: [], facialTransformationMatrixes: [] });
const noFallback = () => assert.fail('the worker should be used');

async function started(t) {
  useBrowserGlobals(t);
  let worker;
  const starting = createFaceAnalysis(paths, () => (worker = new FakeWorker()), noFallback);
  assert.deepEqual(worker.posted[0].message, { type: 'init', ...paths });
  worker.reply({ type: 'ready' });
  return { face: await starting, worker };
}

test('frames are analysed in the worker once it is ready, and each answer resolves its own frame', async t => {
  const { face, worker } = await started(t);
  assert.equal(face.inWorker, true);
  const canvas = {};
  const first = face.detect(canvas, 100), second = face.detect(canvas, 133);
  await settle();
  const [, a, b] = worker.posted;
  assert.deepEqual({ ...a.message, bitmap: 'snapshot' }, { type: 'detect', id: 1, bitmap: 'snapshot', t: 100 });
  assert.equal(a.message.bitmap.source, canvas);
  assert.deepEqual(a.transfer, [a.message.bitmap]);
  worker.reply({ type: 'result', id: b.message.id, result: answer(2) });
  worker.reply({ type: 'result', id: a.message.id, result: answer(1) });
  assert.deepEqual(await first, answer(1));
  assert.deepEqual(await second, answer(2));
});

test('a worker that cannot start leaves face analysis on the page as before', async t => {
  useBrowserGlobals(t);
  const page = { inWorker: false };
  const fallback = async given => { assert.deepEqual(given, paths); return page; };
  for (const fail of [worker => worker.reply({ type: 'error', message: 'model failed' }), worker => worker.onerror({ message: 'script failed' })]) {
    let worker;
    const starting = createFaceAnalysis(paths, () => (worker = new FakeWorker()), fallback);
    fail(worker);
    assert.equal(await starting, page);
    assert.equal(worker.terminated, true);
  }
  assert.equal(await createFaceAnalysis(paths, () => { throw new Error('blocked'); }, fallback), page);
});

test('without worker support face analysis stays on the page', async t => {
  useBrowserGlobals(t, { worker: false });
  const page = { inWorker: false };
  assert.equal(await createFaceAnalysis(paths, () => assert.fail('no worker without OffscreenCanvas'), async () => page), page);
});

test('a worker that never becomes ready falls back after the start limit', async t => {
  useBrowserGlobals(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = { inWorker: false };
  let worker;
  const starting = createFaceAnalysis(paths, () => (worker = new FakeWorker()), async () => page);
  t.mock.timers.tick(29_999);
  assert.equal(worker.terminated, false);
  t.mock.timers.tick(1);
  assert.equal(await starting, page);
  assert.equal(worker.terminated, true);
});

test('an error answer fails only its frame, and a worker crash fails every frame in flight', async t => {
  const { face, worker } = await started(t);
  const bad = face.detect({}, 1), held = face.detect({}, 2);
  await settle();
  worker.reply({ type: 'error', id: worker.posted[1].message.id, message: 'bad frame' });
  await assert.rejects(bad, /bad frame/);
  const later = face.detect({}, 3);
  await settle();
  worker.onerror({ message: 'worker crashed' });
  await assert.rejects(held, /worker crashed/);
  await assert.rejects(later, /worker crashed/);
});

test('close stops the worker, fails frames in flight, releases a snapshot taken meanwhile and refuses later frames', async t => {
  const { face, worker } = await started(t);
  const sent = face.detect({}, 1);
  await settle();
  const snapshotting = face.detect({}, 2);
  face.close();
  assert.equal(worker.terminated, true);
  await assert.rejects(sent, /종료/);
  await assert.rejects(snapshotting, /종료/);
  assert.equal(worker.posted.length, 2);
  await assert.rejects(face.detect({}, 3), /종료/);
});
