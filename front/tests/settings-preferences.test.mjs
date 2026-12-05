import assert from 'node:assert/strict';
import test from 'node:test';
import { BASE_CVA_KEY, normalizeBaseCva, readBaseCva, UPPER_MEASUREMENT } from '../src/features/settings/preferences.ts';
import { balancePolicy } from '../src/features/posture/modes/balance.ts';

test('upper-body measurement uses a fixed 10% balance policy and normal blink sensitivity', () => {
  assert.deepEqual(UPPER_MEASUREMENT, { balanceSensitivity: 10, eyeSensitivity: 'normal' });
  const policy = balancePolicy(UPPER_MEASUREMENT.balanceSensitivity);
  assert.match(policy.version, /:s10$/);
  assert.deepEqual([policy.fullDeg, policy.zeroDeg], [4.2, 25.2]);
});

test('기준 CVA starts at 52°, stays a whole number from 40 to 60 and ignores the key of the old 50° setting', () => {
  const store = stored => ({ getItem: key => stored[key] ?? null });
  assert.equal(BASE_CVA_KEY, 'postureAI.baseCva');
  assert.equal(readBaseCva(store({})), 52);
  assert.equal(readBaseCva(store({ 'moti.settings.baseCva': '50' })), 52);
  assert.equal(readBaseCva(store({ [BASE_CVA_KEY]: '55' })), 55);
  assert.equal(readBaseCva({ getItem() { throw new Error('blocked'); } }), 52);
  assert.deepEqual([normalizeBaseCva(70), normalizeBaseCva('30'), normalizeBaseCva(47.6), normalizeBaseCva(''), normalizeBaseCva('x')], [60, 40, 48, 52, 52]);
});
