import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEnterpriseRoi,
  clampNatureReduction,
  formatPtBrCurrencyCompact,
  formatPtBrNumber,
} from './carbonCalculations';

test('clampNatureReduction bounds percentages between 10 and 60', () => {
  assert.equal(clampNatureReduction(2), 10);
  assert.equal(clampNatureReduction(95), 60);
  assert.equal(clampNatureReduction(30), 30);
  assert.equal(clampNatureReduction(Number.NaN), 30);
});

test('calculateEnterpriseRoi scales financial recovery, dead freight km, and Scope 3 proportionally', () => {
  const low = calculateEnterpriseRoi('nacional', 20);
  const high = calculateEnterpriseRoi('nacional', 40);

  assert.equal(high.annualMarginRecoveredBrl, low.annualMarginRecoveredBrl * 2);
  assert.equal(high.deadFreightKmAvoided, low.deadFreightKmAvoided * 2);
  assert.equal(high.scope3TonsAvoided, low.scope3TonsAvoided * 2);
  assert.equal(
    high.glosaBlockedBrl + high.freightAndAssetSavedBrl,
    high.annualMarginRecoveredBrl
  );
});

test('formatters output clean pt-BR numbers and compact currency', () => {
  assert.equal(formatPtBrNumber(37000), '37.000');
  assert.match(formatPtBrCurrencyCompact(2_880_000), /^R\$\s2,88\smi$/);
});
