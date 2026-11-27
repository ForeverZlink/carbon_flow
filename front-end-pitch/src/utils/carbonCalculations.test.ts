import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateNatureImpact,
  clampNatureReduction,
  formatPtBrNumber,
  getMascotReaction,
} from './carbonCalculations';

test('clampNatureReduction bounds percentages between 10 and 60', () => {
  assert.equal(clampNatureReduction(2), 10);
  assert.equal(clampNatureReduction(95), 60);
  assert.equal(clampNatureReduction(30), 30);
  assert.equal(clampNatureReduction(Number.NaN), 25);
});

test('calculateNatureImpact grows trees, saved meals, and avoided trips proportionally', () => {
  const low = calculateNatureImpact(15);
  const mid = calculateNatureImpact(30);
  const high = calculateNatureImpact(60);

  assert.equal(mid.treesPreserved, low.treesPreserved * 2);
  assert.equal(mid.mealsSaved, low.mealsSaved * 2);
  assert.equal(mid.emptyTripsAvoided, low.emptyTripsAvoided * 2);
  assert.ok(high.visibleTreeCount > mid.visibleTreeCount);
  assert.ok(mid.visibleTreeCount > low.visibleTreeCount);
  assert.equal(high.visibleTreeCount, 11);
});

test('getMascotReaction updates Rocco mood across thresholds', () => {
  assert.equal(getMascotReaction(15).mood, 'encouraging');
  assert.equal(getMascotReaction(30).mood, 'excited');
  assert.equal(getMascotReaction(55).mood, 'celebrating');
});

test('formatPtBrNumber formats thousands cleanly in pt-BR', () => {
  assert.equal(formatPtBrNumber(37000), '37.000');
  assert.equal(formatPtBrNumber(2800), '2.800');
});
