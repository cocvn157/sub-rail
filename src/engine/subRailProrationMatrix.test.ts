import { describe, expect, it } from 'vitest';
import {
  DEMO_ACTORS,
  advanceBlocks,
  cancelMidCycle,
  createInitialState,
  createPlan,
  getStats,
  mulDiv,
  previewProration,
  reportUsage,
  subscribe,
} from './subRailEngine';

const M1 = DEMO_ACTORS[0].address;
const S1 = DEMO_ACTORS[2].address;

const PRORATION_CASES: Array<{
  label: string;
  baseFee: number;
  unitPrice: number;
  units: number;
  cycleBlocks: number;
  elapsed: number;
  spendCap: number;
  deposit: number;
}> = [
  { label: '0/60 instant cancel', baseFee: 600_000, unitPrice: 2_000, units: 0, cycleBlocks: 60, elapsed: 0, spendCap: 800_000, deposit: 1_000_000 },
  { label: '1/60 single block', baseFee: 600_000, unitPrice: 2_000, units: 5, cycleBlocks: 60, elapsed: 1, spendCap: 800_000, deposit: 1_000_000 },
  { label: '17/60 non-divisible base 1M', baseFee: 1_000_000, unitPrice: 2_500, units: 20, cycleBlocks: 60, elapsed: 17, spendCap: 1_250_000, deposit: 1_500_000 },
  { label: '20/60 exact one-third', baseFee: 600_000, unitPrice: 2_000, units: 25, cycleBlocks: 60, elapsed: 20, spendCap: 900_000, deposit: 1_200_000 },
  { label: '30/60 exact midpoint', baseFee: 500_000, unitPrice: 1_500, units: 40, cycleBlocks: 60, elapsed: 30, spendCap: 700_000, deposit: 950_000 },
  { label: '59/60 final block', baseFee: 1_000_000, unitPrice: 2_000, units: 10, cycleBlocks: 60, elapsed: 59, spendCap: 1_200_000, deposit: 1_200_000 },
  { label: '60/60 full cycle elapsed', baseFee: 500_000, unitPrice: 2_000, units: 50, cycleBlocks: 60, elapsed: 60, spendCap: 700_000, deposit: 850_000 },
  { label: '75/60 clamped at cycleBlocks', baseFee: 500_000, unitPrice: 2_000, units: 30, cycleBlocks: 60, elapsed: 75, spendCap: 700_000, deposit: 850_000 },
  { label: '7/13 prime short cycle', baseFee: 130_001, unitPrice: 777, units: 12, cycleBlocks: 13, elapsed: 7, spendCap: 200_000, deposit: 250_000 },
  { label: '23/59 prime long cycle', baseFee: 999_999, unitPrice: 1_111, units: 9, cycleBlocks: 59, elapsed: 23, spendCap: 1_100_000, deposit: 1_400_000 },
  { label: '1/10 minimum cycle blocks', baseFee: 100_003, unitPrice: 500, units: 4, cycleBlocks: 10, elapsed: 1, spendCap: 150_000, deposit: 200_000 },
  { label: '9/10 minimum cycle near end', baseFee: 100_003, unitPrice: 500, units: 4, cycleBlocks: 10, elapsed: 9, spendCap: 150_000, deposit: 200_000 },
  { label: 'exact deposit == baseFee zero buffer', baseFee: 450_000, unitPrice: 0, units: 0, cycleBlocks: 45, elapsed: 11, spendCap: 450_000, deposit: 450_000 },
  { label: 'high multi-cycle buffer 5x', baseFee: 250_000, unitPrice: 1_000, units: 15, cycleBlocks: 50, elapsed: 13, spendCap: 400_000, deposit: 1_250_000 },
  { label: 'odd 1 ugnot base fee', baseFee: 1, unitPrice: 0, units: 0, cycleBlocks: 17, elapsed: 8, spendCap: 10, deposit: 10 },
  { label: 'maxed metered up to spendCap', baseFee: 500_000, unitPrice: 5_000, units: 50, cycleBlocks: 50, elapsed: 25, spendCap: 750_000, deposit: 750_000 },
  { label: 'pure metered zero base mid-cycle', baseFee: 0, unitPrice: 4_500, units: 18, cycleBlocks: 40, elapsed: 19, spendCap: 200_000, deposit: 300_000 },
  { label: 'large 50M ugnot enterprise rail', baseFee: 50_000_000, unitPrice: 100_000, units: 12, cycleBlocks: 97, elapsed: 41, spendCap: 60_000_000, deposit: 80_000_000 },
];

describe('Zero-Dust Block Proration Matrix', () => {
  it.each(PRORATION_CASES)(
    'preserves exact zero-dust split & global conservation for $label',
    ({ baseFee, unitPrice, units, cycleBlocks, elapsed, spendCap, deposit }) => {
      let st = createPlan(createInitialState(10_000), M1, {
        merchant: M1,
        name: 'Matrix Plan',
        baseFeeUgnot: baseFee,
        unitPriceUgnot: unitPrice,
        cycleBlocks,
        graceBlocks: 10,
        maxUsagePerCycle: unitPrice > 0 ? 500 : 0,
      }).state;

      st = subscribe(st, S1, 1, spendCap, deposit).state;
      if (units > 0) {
        st = reportUsage(st, M1, 1, units, 'Matrix metered batch').state;
      }
      if (elapsed > 0) {
        st = advanceBlocks(st, elapsed);
      }

      const clampedElapsed = Math.min(elapsed, cycleBlocks);
      const expectedEarnedBase = mulDiv(baseFee, clampedElapsed, cycleBlocks);
      const expectedUnearnedBase = baseFee - expectedEarnedBase;

      const preview = previewProration(st, 1);
      expect(preview.earnedBaseUgnot).toBe(expectedEarnedBase);
      expect(preview.unearnedBaseUgnot).toBe(expectedUnearnedBase);
      expect(preview.prorationDiscrepancy).toBe(0);
      expect(preview.earnedBaseUgnot + preview.unearnedBaseUgnot).toBe(baseFee);

      const res = cancelMidCycle(st, S1, 1);
      expect(res.merchantPayoutUgnot).toBe(preview.merchantPayoutUgnot);
      expect(res.subscriberRefundUgnot).toBe(preview.subscriberRefundUgnot);
      expect(res.merchantPayoutUgnot + res.subscriberRefundUgnot).toBe(deposit);
      expect(getStats(res.state).conservationDiscrepancy).toBe(0);
    },
  );
});
