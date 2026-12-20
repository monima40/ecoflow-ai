import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTrend } from '../src/lib/trendAnalysis.js';

test('trends require a prior valid reading at the same stage', () => {
  const inlet = { stage: 'inlet', t: 1000, ph: 7 };
  const other = { stage: 'outlet', t: 4000, ph: 11 };
  const latest = { stage: 'inlet', t: 61000, ph: 8 };
  assert.equal(calculateTrend([other, latest], 'ph'), null);
  const result = calculateTrend([latest, other, inlet], 'ph');
  assert.equal(result.change, 1);
  assert.equal(result.minutes, 1);
  assert.equal(calculateTrend([inlet, { ...inlet, ph: 9 }], 'ph'), null);
  assert.equal(calculateTrend([{ t: 1, ph: 7 }, { t: 2, ph: 6, stage: 'unspecified' }], 'ph').change, -1);
});
