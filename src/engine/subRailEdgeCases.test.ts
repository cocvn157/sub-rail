import { describe, expect, it } from 'vitest';
import {
  DEMO_ACTORS,
  GENESIS_DIGEST,
  advanceBlocks,
  cancelMidCycle,
  claim,
  createInitialState,
  createPlan,
  getMerchantClaimable,
  getStats,
  getSubscriberClaimable,
  mulDiv,
  previewProration,
  reportUsage,
  settleCycle,
  subscribe,
  topUp,
} from './subRailEngine';

const M1 = DEMO_ACTORS[0].address;
const M2 = DEMO_ACTORS[1].address;
const S1 = DEMO_ACTORS[2].address;
const S2 = DEMO_ACTORS[3].address;
const KEEPER = DEMO_ACTORS[4].address;

describe('SubRail Exhaustive Edge Cases & Conservation Stress Suite', () => {
  it('enforces exact grace boundary: block == graceDeadline recovers, block == graceDeadline + 1 churns', () => {
    let base = createPlan(createInitialState(5000), M1, {
      merchant: M1,
      name: 'Boundary Plan',
      baseFeeUgnot: 500_000,
      unitPriceUgnot: 5_000,
      cycleBlocks: 40,
      graceBlocks: 10,
      maxUsagePerCycle: 100,
    }).state;
    base = subscribe(base, S1, 1, 700_000, 500_000).state;
    base = reportUsage(base, M1, 1, 20, 'Metering').state; // bill 600,000 > 500,000
    base = advanceBlocks(base, 40);
    base = settleCycle(base, KEEPER, 1).state; // enters GRACE with deadline 5050

    // Branch A: exact deadline block 5050 -> TopUp + SettleCycle succeeds as RECOVERED
    let stA = advanceBlocks(base, 10);
    expect(stA.blockHeight).toBe(5050);
    stA = topUp(stA, S1, 1, 100_000).state;
    const resA = settleCycle(stA, S1, 1);
    expect(resA.outcome).toBe('RECOVERED');
    expect(resA.state.subscriptions[0].status).toBe('ACTIVE');
    expect(getStats(resA.state).conservationDiscrepancy).toBe(0);

    // Branch B: deadline + 1 block (5051) -> TopUp rejected, SettleCycle auto-churns
    const stB = advanceBlocks(base, 11);
    expect(stB.blockHeight).toBe(5051);
    expect(() => topUp(stB, S1, 1, 100_000)).toThrow(/grace window expired/);
    const resB = settleCycle(stB, KEEPER, 1);
    expect(resB.outcome).toBe('CHURNED');
    expect(getMerchantClaimable(resB.state, M1)).toBe(500_000);
    expect(getStats(resB.state).conservationDiscrepancy).toBe(0);
  });

  it('supports pure usage-metered plan (baseFee = 0) through usage, settlement, and mid-cycle cancel', () => {
    let st = createPlan(createInitialState(100), M1, {
      merchant: M1,
      name: 'Pure PayGo API',
      baseFeeUgnot: 0,
      unitPriceUgnot: 3_333,
      cycleBlocks: 30,
      graceBlocks: 10,
      maxUsagePerCycle: 100,
    }).state;

    st = subscribe(st, S1, 1, 250_000, 300_000).state;
    st = reportUsage(st, M1, 1, 30, 'PayGo calls').state; // 99,990 ugnot
    st = advanceBlocks(st, 15);

    const pr = previewProration(st, 1);
    expect(pr.earnedBaseUgnot).toBe(0);
    expect(pr.unearnedBaseUgnot).toBe(0);
    expect(pr.meteredUgnot).toBe(99_990);
    expect(pr.merchantPayoutUgnot).toBe(99_990);
    expect(pr.subscriberRefundUgnot).toBe(200_010);

    const c = cancelMidCycle(st, S1, 1);
    expect(c.merchantPayoutUgnot).toBe(99_990);
    expect(c.subscriberRefundUgnot).toBe(200_010);
    expect(getStats(c.state).conservationDiscrepancy).toBe(0);
  });

  it('handles mid-cycle cancel when subscription is already in GRACE', () => {
    let st = createPlan(createInitialState(1000), M1, {
      merchant: M1,
      name: 'Grace Cancel Plan',
      baseFeeUgnot: 600_000,
      unitPriceUgnot: 10_000,
      cycleBlocks: 40,
      graceBlocks: 15,
      maxUsagePerCycle: 50,
    }).state;
    st = subscribe(st, S1, 1, 800_000, 620_000).state;
    st = reportUsage(st, M1, 1, 15, 'Meter burst').state; // bill 750,000 > 620,000
    st = advanceBlocks(st, 40);
    st = settleCycle(st, KEEPER, 1).state;
    expect(st.subscriptions[0].status).toBe('GRACE');

    // Full cycle elapsed (40/40) -> earnedBase = 600k, metered = 150k -> totalEarned = 750k capped at deposit 620k
    const cancelled = cancelMidCycle(st, S1, 1);
    expect(cancelled.merchantPayoutUgnot).toBe(620_000);
    expect(cancelled.subscriberRefundUgnot).toBe(0);
    expect(cancelled.state.subscriptions[0].status).toBe('CANCELLED');
    expect(getStats(cancelled.state).conservationDiscrepancy).toBe(0);
  });

  it('caps mid-cycle cancel merchant payout by depositBalance when metered exceeds deposit', () => {
    let st = createPlan(createInitialState(1000), M1, {
      merchant: M1,
      name: 'Deposit Cap Cancel',
      baseFeeUgnot: 500_000,
      unitPriceUgnot: 20_000,
      cycleBlocks: 50,
      graceBlocks: 10,
      maxUsagePerCycle: 50,
    }).state;
    st = subscribe(st, S1, 1, 1_100_000, 500_000).state;
    st = reportUsage(st, M1, 1, 25, 'Heavy batch').state; // 500,000 metered
    st = advanceBlocks(st, 25); // 250,000 earnedBase + 500,000 metered = 750,000 > 500,000 deposit

    const cancelled = cancelMidCycle(st, S1, 1);
    expect(cancelled.merchantPayoutUgnot).toBe(500_000);
    expect(cancelled.subscriberRefundUgnot).toBe(0);
    expect(getStats(cancelled.state).conservationDiscrepancy).toBe(0);
  });

  it('maintains unbroken SHA-256 hash chain across multi-plan, multi-cycle lifecycle', () => {
    let st = createInitialState(100);
    st = createPlan(st, M1, {
      merchant: M1,
      name: 'Chain Plan A',
      baseFeeUgnot: 250_000,
      unitPriceUgnot: 1_000,
      cycleBlocks: 20,
      graceBlocks: 10,
      maxUsagePerCycle: 100,
    }).state;
    st = createPlan(st, M2, {
      merchant: M2,
      name: 'Chain Plan B',
      baseFeeUgnot: 333_333,
      unitPriceUgnot: 2_000,
      cycleBlocks: 29,
      graceBlocks: 7,
      maxUsagePerCycle: 50,
    }).state;

    st = subscribe(st, S1, 1, 350_000, 700_000).state;
    st = subscribe(st, S2, 2, 433_333, 500_000).state;
    st = topUp(st, S1, 1, 150_000).state;
    st = reportUsage(st, M1, 1, 40, 'Usage A1').state;
    st = reportUsage(st, M2, 2, 15, 'Usage B1').state;
    st = advanceBlocks(st, 20);
    st = settleCycle(st, KEEPER, 1).state;
    st = cancelMidCycle(st, S2, 2).state;
    st = claim(st, M1).state;
    st = claim(st, M2).state;
    st = claim(st, S2).state;

    expect(st.audits.length).toBeGreaterThanOrEqual(12);
    expect(st.audits[0].prevDigest).toBe(GENESIS_DIGEST);
    for (let i = 1; i < st.audits.length; i++) {
      expect(st.audits[i].prevDigest).toBe(st.audits[i - 1].digest);
      expect(st.audits[i].digest).toHaveLength(64);
    }
    expect(st.latestAuditDigest).toBe(st.audits[st.audits.length - 1].digest);
    expect(getStats(st).conservationDiscrepancy).toBe(0);
  });

  it('rejects non-positive block advancement', () => {
    const st = createInitialState(100);
    expect(() => advanceBlocks(st, 0)).toThrow(/must be positive/);
    expect(() => advanceBlocks(st, -5)).toThrow(/must be positive/);
  });

  it('verifies zero-dust conservation across 25 prime-denominator proration cancellations', () => {
    const primes = [11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109];
    for (let i = 0; i < primes.length; i++) {
      const cycleBlocks = primes[i];
      const baseFee = 777_777 + i * 13_579;
      const elapsed = (i * 7 + 3) % cycleBlocks;

      let st = createPlan(createInitialState(1000), M1, {
        merchant: M1,
        name: `Prime Plan ${cycleBlocks}`,
        baseFeeUgnot: baseFee,
        unitPriceUgnot: 0,
        cycleBlocks,
        graceBlocks: 5,
        maxUsagePerCycle: 0,
      }).state;
      st = subscribe(st, S1, 1, baseFee, baseFee + 123_456).state;
      if (elapsed > 0) st = advanceBlocks(st, elapsed);

      const expectedEarned = mulDiv(baseFee, elapsed, cycleBlocks);
      const res = cancelMidCycle(st, S1, 1);
      expect(res.merchantPayoutUgnot).toBe(expectedEarned);
      expect(res.merchantPayoutUgnot + res.subscriberRefundUgnot).toBe(baseFee + 123_456);
      expect(getStats(res.state).conservationDiscrepancy).toBe(0);
      expect(getSubscriberClaimable(res.state, S1)).toBe(res.subscriberRefundUgnot);
    }
  });

  it('settles 3 consecutive cycles cleanly while preserving exact remaining prepaid runway', () => {
    let st = createPlan(createInitialState(100), M1, {
      merchant: M1,
      name: '3-Cycle Runway',
      baseFeeUgnot: 300_000,
      unitPriceUgnot: 1_000,
      cycleBlocks: 20,
      graceBlocks: 5,
      maxUsagePerCycle: 100,
    }).state;
    st = subscribe(st, S1, 1, 400_000, 1_100_000).state;

    for (let c = 1; c <= 3; c++) {
      st = reportUsage(st, M1, 1, c * 10, `Cycle ${c} usage`).state;
      st = advanceBlocks(st, 20);
      const out = settleCycle(st, KEEPER, 1);
      expect(out.outcome).toBe('SETTLED');
      st = out.state;
    }

    // Total billed = 310k + 320k + 330k = 960k -> remaining deposit = 140k
    expect(st.subscriptions[0].cyclesSettled).toBe(3);
    expect(st.subscriptions[0].cycleIndex).toBe(4);
    expect(st.subscriptions[0].depositBalanceUgnot).toBe(140_000);
    expect(getMerchantClaimable(st, M1)).toBe(960_000);
    expect(getStats(st).conservationDiscrepancy).toBe(0);
  });

  it('tracks activeSubscriberCount accurately across subscribe, cancel, and churn', () => {
    let st = createPlan(createInitialState(100), M1, {
      merchant: M1,
      name: 'Subscriber Count Track',
      baseFeeUgnot: 200_000,
      unitPriceUgnot: 5_000,
      cycleBlocks: 20,
      graceBlocks: 5,
      maxUsagePerCycle: 50,
    }).state;
    st = subscribe(st, S1, 1, 300_000, 200_000).state;
    st = subscribe(st, S2, 1, 300_000, 500_000).state;
    expect(st.plans[0].activeSubscriberCount).toBe(2);
    expect(st.plans[0].totalSubscriberCount).toBe(2);

    // Sub 1 incurs usage -> underfunded -> churns
    st = reportUsage(st, M1, 1, 10, 'Over deposit').state;
    st = advanceBlocks(st, 30);
    st = settleCycle(st, KEEPER, 1).state;
    expect(st.plans[0].activeSubscriberCount).toBe(1);

    // Sub 2 cancels mid-cycle
    st = cancelMidCycle(st, S2, 2).state;
    expect(st.plans[0].activeSubscriberCount).toBe(0);
    expect(st.plans[0].totalSubscriberCount).toBe(2);
    expect(getStats(st).conservationDiscrepancy).toBe(0);
  });

  it('rejects duplicate subscriber TopUp and usage queries for unknown subscription IDs', () => {
    const st = createInitialState(100);
    expect(() => topUp(st, S1, 999, 100_000)).toThrow(/subscription not found/);
    expect(() => reportUsage(st, M1, 999, 5, 'Missing sub')).toThrow(/subscription not found/);
    expect(() => settleCycle(st, KEEPER, 999)).toThrow(/subscription not found/);
    expect(() => cancelMidCycle(st, S1, 999)).toThrow(/subscription not found/);
    expect(() => previewProration(st, 999)).toThrow(/subscription not found/);
  });

  it('keeps state immutable across failed operations (atomic rollback mirror)', () => {
    let st = createPlan(createInitialState(100), M1, {
      merchant: M1,
      name: 'Atomic Mirror',
      baseFeeUgnot: 500_000,
      unitPriceUgnot: 2_000,
      cycleBlocks: 30,
      graceBlocks: 10,
      maxUsagePerCycle: 100,
    }).state;
    st = subscribe(st, S1, 1, 550_000, 600_000).state;
    const snapshot = JSON.stringify(st);

    expect(() => reportUsage(st, M1, 1, 50, 'Over cap rollback')).toThrow(/spendCapUgnot/);
    expect(JSON.stringify(st)).toBe(snapshot);
  });
});
