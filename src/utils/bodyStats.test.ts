import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendWeightHistory,
  cmToFeetInches,
  feetInchesToCm,
  formatHeightDisplay,
  formatWeightDisplay,
  kgToLbs,
  lbsToKg,
  validateImperialHeightInput,
  validateMetricHeightInput,
  validateWeightInput,
} from './bodyStats';

test('metric and imperial height conversion stays accurate in both directions', () => {
  assert.deepEqual(cmToFeetInches(175), { feet: 5, inches: 9 });
  assert.equal(feetInchesToCm(5, 9), 175);
  assert.deepEqual(cmToFeetInches(100), { feet: 3, inches: 3 });
  assert.equal(feetInchesToCm(3, 3), 100);
  assert.deepEqual(cmToFeetInches(250), { feet: 8, inches: 2 });
  assert.equal(feetInchesToCm(8, 2), 249);
  assert.equal(formatHeightDisplay(178, 'metric'), '178 cm');
  assert.equal(formatHeightDisplay(178, 'imperial'), `5'10"`);
});

test('metric and imperial weight conversion stays accurate in both directions', () => {
  assert.equal(kgToLbs(75), 165);
  assert.equal(lbsToKg(165), 74.8);
  assert.equal(kgToLbs(74.8), 165);
  assert.equal(kgToLbs(30), 66);
  assert.equal(lbsToKg(66), 30);
  assert.equal(kgToLbs(300), 660);
  assert.equal(formatWeightDisplay(72, 'metric'), '72 kg');
  assert.equal(formatWeightDisplay(72, 'imperial'), '159 lbs');
});

test('height validation enforces required input and exact valid ranges', () => {
  assert.equal(validateMetricHeightInput('').valid, false);
  assert.equal(validateMetricHeightInput('').empty, true);
  assert.equal(validateMetricHeightInput('99').valid, false);
  assert.ok(validateMetricHeightInput('99').error);
  assert.equal(validateMetricHeightInput('251').valid, false);
  assert.equal(validateMetricHeightInput('175').heightCm, 175);

  assert.equal(validateImperialHeightInput('', '').valid, false);
  assert.equal(validateImperialHeightInput('5', '').valid, false);
  assert.equal(validateImperialHeightInput('3', '2').valid, false);
  assert.equal(validateImperialHeightInput('8', '3').valid, false);
  assert.equal(validateImperialHeightInput('5', '12').valid, false);
  assert.equal(validateImperialHeightInput('3', '3').valid, true);
  assert.equal(validateImperialHeightInput('8', '2').valid, true);
});

test('weight validation enforces required input and exact valid ranges', () => {
  assert.equal(validateWeightInput('', 'metric').valid, false);
  assert.equal(validateWeightInput('29', 'metric').valid, false);
  assert.equal(validateWeightInput('301', 'metric').valid, false);
  assert.equal(validateWeightInput('72.5', 'metric').weightKg, 72.5);

  assert.equal(validateWeightInput('', 'imperial').valid, false);
  assert.equal(validateWeightInput('65', 'imperial').valid, false);
  assert.equal(validateWeightInput('661', 'imperial').valid, false);
  assert.equal(validateWeightInput('165', 'imperial').weightKg, 74.8);
});

test('appendWeightHistory stores dated metric entries chronologically', () => {
  const first = appendWeightHistory([], {
    weightKg: 75,
    dateKey: '2026-11-28',
    recordedAt: '2026-11-28T08:00:00.000Z',
  });
  const second = appendWeightHistory(first, {
    weightKg: 74.4,
    dateKey: '2026-11-29',
    recordedAt: '2026-11-29T08:00:00.000Z',
  });
  assert.equal(second.length, 2);
  assert.equal(second[0].dateKey, '2026-11-28');
  assert.equal(second[0].weightKg, 75);
  assert.equal(second[1].dateKey, '2026-11-29');
  assert.equal(second[1].weightKg, 74.4);
});
