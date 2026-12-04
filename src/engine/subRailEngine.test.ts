import { describe, expect, it } from 'vitest';
import {
  DEMO_ACTORS,
  REALM_PATH,
  advanceBlocks,
  buildGnokeyCommands,
  cancelMidCycle,
  claim,
  createInitialState,
  createPlan,
  createSeededState,
  formatGnotEquivalent,
  formatUgnot,
  getClaimable,
  getClaimed,
  getMerchantClaimable,
  getStats,
  getStatsJSON,
  getSubscriberClaimable,
  isValidGnoAddress,
  mulDiv,
  mulDivBigInt,
  pausePlan,
  previewProration,
  renderGnoweb,
  reportUsage,
  runAdversarialSafetySuite,
  settleCycle,
  sha256Hex,
  shortAddr,
  subscribe,
  topUp,
} from './subRailEngine';

const M1 = DEMO_ACTORS[0].address;
const M2 = DEMO_ACTORS[1].address;
const S1 = DEMO_ACTORS[2].address;
const S2 = DEMO_ACTORS[3].address;
const KEEPER = DEMO_ACTORS[4].address;
const OUTSIDER = DEMO_ACTORS[5].address;

describe('SubRail Pure Math & Hashing Primitives', () => {
  it('computes standard FIPS 180-4 SHA-256 vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('handles mulDiv zero and exact divisible ratios', () => {
    expect(mulDiv(0, 17, 60)).toBe(0);
    expect(mulDiv(600_000, 0, 60)).toBe(0);
    expect(mulDiv(600_000, 20, 60)).toBe(200_000);
    expect(mulDiv(600_000, 60, 60)).toBe(600_000);
  });

  it('floors non-divisible integer ratios deterministically with zero dust complement', () => {
    const base = 1_000_000;
    for (let elapsed = 0; elapsed <= 59; elapsed++) {
      const earned = mulDiv(base, elapsed, 59);
      const unearned = base - earned;
      expect(earned + unearned).toBe(base);
      expect(earned).toBeGreaterThanOrEqual(0);
      expect(unearned).toBeGreaterThanOrEqual(0);
    }
    expect(mulDiv(1_000_000, 17, 60)).toBe(283_333);
  });

  it('computes overflow-safe mulDivBigInt when a * b exceeds MaxInt64', () => {
    expect(mulDivBigInt(1_000_000_000_000n, 30_000_000_000n, 60_000_000_000n)).toBe(
      500_000_000_000n,
    );
    expect(mulDivBigInt(1_000_000_000_007n, 20_000_000_000n, 60_000_000_000n)).toBe(
      333_333_333_335n,
    );
  });

  it('rejects invalid mulDiv operands', () => {
    expect(() => mulDiv(-1, 10, 20)).toThrow(/non-negative/);
    expect(() => mulDiv(10, -1, 20)).toThrow(/non-negative/);
    expect(() => mulDiv(10, 5, 0)).toThrow(/positive/);
    expect(() => mulDivBigInt((1n << 62n), 10n, 1n)).toThrow(/overflows int64/);
  });

  it('validates Gno bech32 addresses and formats ugnot/GNOT helpers', () => {
    expect(isValidGnoAddress(M1)).toBe(true);
    expect(isValidGnoAddress('0x1234')).toBe(false);
    expect(shortAddr(M1)).toBe('g1jg8mtu...sqf5');
    expect(formatUgnot(1_250_000)).toBe('1,250,000 ugnot');
    expect(formatGnotEquivalent(1_250_000)).toBe('1.25 GNOT');
  });
});

describe('Plan Creation & Pause Authorization', () => {
  it('creates hybrid base + metered plan and appends hash-chained audit', () => {
    const st0 = createInitialState(100);
    const { state, planId } = createPlan(st0, M1, {
      merchant: M1,
      name: 'Gno Archive Pro',
      baseFeeUgnot: 500_000,
      unitPriceUgnot: 2_000,
      cycleBlocks: 60,
      graceBlocks: 20,
      maxUsagePerCycle: 200,
    });
    expect(planId).toBe(1);
    expect(state.plans).toHaveLength(1);
    expect(state.audits).toHaveLength(1);
    expect(state.audits[0].action).toBe('PLAN_CREATED');
    expect(state.audits[0].digest).toHaveLength(64);
  });

  it('supports base-fee-only and pure-metered plans', () => {
    const st0 = createInitialState(100);
    const r1 = createPlan(st0, M1, {
      merchant: '',
      name: 'Flat Seat Plan',
      baseFeeUgnot: 300_000,
      unitPriceUgnot: 0,
      cycleBlocks: 30,
      graceBlocks: 10,
      maxUsagePerCycle: 0,
    });
    const r2 = createPlan(r1.state, M2, {
      merchant: M2,
      name: 'Pure PayGo Metering',
      baseFeeUgnot: 0,
      unitPriceUgnot: 4_000,
      cycleBlocks: 40,
      graceBlocks: 10,
      maxUsagePerCycle: 500,
    });
    expect(r2.state.plans).toHaveLength(2);
    expect(r2.state.plans[0].merchant).toBe(M1);
    expect(r2.state.plans[1].baseFeeUgnot).toBe(0);
  });

  it('rejects merchant impersonation on CreatePlan', () => {
    const st0 = createInitialState(100);
    expect(() =>
      createPlan(st0, OUTSIDER, {
        merchant: M1,
        name: 'Spoofed Plan',
        baseFeeUgnot: 500_000,
        unitPriceUgnot: 0,
        cycleBlocks: 30,
        graceBlocks: 10,
        maxUsagePerCycle: 0,
      }),
    ).toThrow(/merchant address must match caller EOA/);
  });

  it('validates plan bounds (name, fees, cycleBlocks, graceBlocks, maxUsagePerCycle)', () => {
    const st0 = createInitialState(100);
    expect(() =>
      createPlan(st0, M1, {
        merchant: M1,
        name: 'ab',
        baseFeeUgnot: 100,
        unitPriceUgnot: 0,
        cycleBlocks: 20,
        graceBlocks: 5,
        maxUsagePerCycle: 0,
      }),
    ).toThrow(/plan name/);

    expect(() =>
      createPlan(st0, M1, {
        merchant: M1,
        name: 'Zero Fee Invalid',
        baseFeeUgnot: 0,
        unitPriceUgnot: 0,
        cycleBlocks: 20,
        graceBlocks: 5,
        maxUsagePerCycle: 0,
      }),
    ).toThrow(/positive baseFeeUgnot or unitPriceUgnot/);

    expect(() =>
      createPlan(st0, M1, {
        merchant: M1,
        name: 'Short Cycle',
        baseFeeUgnot: 100_000,
        unitPriceUgnot: 0,
        cycleBlocks: 9,
        graceBlocks: 5,
        maxUsagePerCycle: 0,
      }),
    ).toThrow(/cycleBlocks must be at least 10/);

    expect(() =>
      createPlan(st0, M1, {
        merchant: M1,
        name: 'Short Grace',
        baseFeeUgnot: 100_000,
        unitPriceUgnot: 0,
        cycleBlocks: 20,
        graceBlocks: 4,
        maxUsagePerCycle: 0,
      }),
    ).toThrow(/graceBlocks must be at least 5/);

    expect(() =>
      createPlan(st0, M1, {
        merchant: M1,
        name: 'Missing Max Usage',
        baseFeeUgnot: 100_000,
        unitPriceUgnot: 500,
        cycleBlocks: 20,
        graceBlocks: 5,
        maxUsagePerCycle: 0,
      }),
    ).toThrow(/maxUsagePerCycle must be positive/);
  });

  it('enforces merchant-only PausePlan and blocks new Subscribe while paused', () => {
    let st = createPlan(createInitialState(100), M1, {
      merchant: M1,
      name: 'Pausable Rail',
      baseFeeUgnot: 400_000,
      unitPriceUgnot: 1_000,
      cycleBlocks: 40,
      graceBlocks: 10,
      maxUsagePerCycle: 100,
    }).state;

    expect(() => pausePlan(st, OUTSIDER, 1, true)).toThrow(/only plan merchant/);
    st = pausePlan(st, M1, 1, true);
    expect(st.plans[0].paused).toBe(true);
    expect(() => pausePlan(st, M1, 1, true)).toThrow(/already in requested pause state/);
    expect(() => subscribe(st, S1, 1, 500_000, 500_000)).toThrow(/plan is paused/);

    st = pausePlan(st, M1, 1, false);
    expect(st.plans[0].paused).toBe(false);
    const subRes = subscribe(st, S1, 1, 500_000, 500_000);
    expect(subRes.subId).toBe(1);
  });
});

describe('Subscriptions, Top-Ups & Usage Metering Spend Caps', () => {
  const setupPlan = () =>
    createPlan(createInitialState(500), M1, {
      merchant: M1,
      name: 'Gno RPC Pro',
      baseFeeUgnot: 500_000,
      unitPriceUgnot: 2_000,
      cycleBlocks: 60,
      graceBlocks: 20,
      maxUsagePerCycle: 200,
    }).state;

  it('rejects merchant self-subscription, under-cap, and insufficient initial deposit', () => {
    const st = setupPlan();
    expect(() => subscribe(st, M1, 1, 700_000, 1_000_000)).toThrow(/merchant cannot subscribe/);
    expect(() => subscribe(st, S1, 1, 499_999, 1_000_000)).toThrow(/at least plan baseFeeUgnot/);
    expect(() => subscribe(st, S1, 1, 700_000, 499_999)).toThrow(/at least one base fee cycle/);
    expect(() => subscribe(st, S1, 1, 700_000, 0)).toThrow(/positive ugnot deposit/);
    expect(() => subscribe(st, S1, 99, 700_000, 700_000)).toThrow(/billing plan not found/);
  });

  it('opens subscription rail and allows positive TopUp preserving conservation', () => {
    let st = setupPlan();
    const { state: s1, subId } = subscribe(st, S1, 1, 700_000, 1_000_000);
    st = s1;
    expect(subId).toBe(1);
    expect(getStats(st).totalDepositedUgnot).toBe(1_000_000);
    expect(getStats(st).activeDepositsUgnot).toBe(1_000_000);

    const topped = topUp(st, S1, subId, 350_000);
    expect(topped.newBalanceUgnot).toBe(1_350_000);
    expect(getStats(topped.state).totalDepositedUgnot).toBe(1_350_000);
    expect(getStats(topped.state).conservationDiscrepancy).toBe(0);

    expect(() => topUp(topped.state, S1, subId, 0)).toThrow(/positive ugnot/);
  });

  it('enforces merchant-only ReportUsage, plan maxUsagePerCycle, and subscriber spendCapUgnot', () => {
    let st = setupPlan();
    st = subscribe(st, S1, 1, 700_000, 1_200_000).state;
    st = subscribe(st, S2, 1, 1_500_000, 2_000_000).state;

    expect(() => reportUsage(st, OUTSIDER, 1, 10, 'Unauthorized')).toThrow(/only plan merchant/);
    expect(() => reportUsage(st, S1, 1, 10, 'Subscriber self-report')).toThrow(/only plan merchant/);
    expect(() => reportUsage(st, M1, 1, 0, 'Zero units')).toThrow(/must be positive/);
    expect(() => reportUsage(st, M1, 1, 5, 'x')).toThrow(/receiptMemo/);

    const r1 = reportUsage(st, M1, 1, 60, 'RPC batch #1');
    expect(r1.projectedBillUgnot).toBe(620_000);
    st = r1.state;

    // 50 more units would make bill 720,000 > 700,000 spend cap -> blocked!
    expect(() => reportUsage(st, M1, 1, 50, 'Over cap')).toThrow(/exceeds subscriber spendCapUgnot/);

    // Exact 40 more units hits 700,000 cap -> allowed
    const r2 = reportUsage(st, M1, 1, 40, 'RPC batch #2 exact cap');
    expect(r2.projectedBillUgnot).toBe(700_000);
    expect(r2.state.subscriptions[0].usageReceipts).toHaveLength(2);

    // Even 1 more unit breaches cap
    expect(() => reportUsage(r2.state, M1, 1, 1, '1 unit over cap')).toThrow(/spendCapUgnot/);

    // Sub #2 has high spendCap (1.5M) so plan maxUsagePerCycle (200) triggers first
    expect(() => reportUsage(r2.state, M1, 2, 201, 'Over max units')).toThrow(
      /exceeds plan maxUsagePerCycle/,
    );
  });

  it('rejects ReportUsage on flat base-fee-only plans', () => {
    let st = createPlan(createInitialState(100), M1, {
      merchant: M1,
      name: 'Flat Only',
      baseFeeUgnot: 300_000,
      unitPriceUgnot: 0,
      cycleBlocks: 30,
      graceBlocks: 10,
      maxUsagePerCycle: 0,
    }).state;
    st = subscribe(st, S1, 1, 300_000, 300_000).state;
    expect(() => reportUsage(st, M1, 1, 1, 'No meter')).toThrow(/does not support metered usage/);
  });
});

describe('Cycle Settlement, Grace Window Recovery & Auto-Churn', () => {
  it('settles completed cycle into merchant pull-claim ledger and resets usage counters', () => {
    let st = createPlan(createInitialState(1000), M1, {
      merchant: M1,
      name: 'RPC Pro',
      baseFeeUgnot: 500_000,
      unitPriceUgnot: 2_000,
      cycleBlocks: 60,
      graceBlocks: 20,
      maxUsagePerCycle: 200,
    }).state;
    st = subscribe(st, S1, 1, 750_000, 1_400_000).state;
    st = reportUsage(st, M1, 1, 50, 'Trace queries').state;

    // Early settle rejected
    st = advanceBlocks(st, 59);
    expect(() => settleCycle(st, KEEPER, 1)).toThrow(/has not elapsed yet/);

    // At block 1060 settle succeeds
    st = advanceBlocks(st, 1);
    const res = settleCycle(st, KEEPER, 1);
    expect(res.outcome).toBe('SETTLED');
    st = res.state;

    const sub = st.subscriptions[0];
    expect(sub.status).toBe('ACTIVE');
    expect(sub.cycleIndex).toBe(2);
    expect(sub.cyclesSettled).toBe(1);
    expect(sub.cycleUsageUnits).toBe(0);
    expect(sub.cycleMeteredUgnot).toBe(0);
    expect(sub.depositBalanceUgnot).toBe(800_000);
    expect(sub.invoices).toHaveLength(1);
    expect(sub.invoices[0].totalToMerchant).toBe(600_000);
    expect(getMerchantClaimable(st, M1)).toBe(600_000);
    expect(getStats(st).conservationDiscrepancy).toBe(0);
  });

  it('transitions underfunded cycle into GRACE, blocks usage, recovers after TopUp, and auto-churns on Cycle 2 expiry', () => {
    let st = createPlan(createInitialState(1000), M1, {
      merchant: M1,
      name: 'Telemetry Stream',
      baseFeeUgnot: 500_000,
      unitPriceUgnot: 10_000,
      cycleBlocks: 50,
      graceBlocks: 15,
      maxUsagePerCycle: 100,
    }).state;
    st = subscribe(st, S1, 1, 800_000, 550_000).state;
    st = reportUsage(st, M1, 1, 20, '20 stream channels').state; // bill = 700,000 > 550,000

    st = advanceBlocks(st, 50);
    const g1 = settleCycle(st, KEEPER, 1);
    expect(g1.outcome).toBe('GRACE');
    st = g1.state;
    expect(st.subscriptions[0].status).toBe('GRACE');
    expect(st.subscriptions[0].graceDeadlineHeight).toBe(1065);

    // Calling settle again inside grace without topup stays GRACE idempotently
    expect(settleCycle(st, KEEPER, 1).outcome).toBe('GRACE');

    // Metering rejected in GRACE
    expect(() => reportUsage(st, M1, 1, 1, 'Grace probe')).toThrow(/only be reported on ACTIVE/);

    // Subscriber tops up 350,000 at block 1058 (<= 1065) -> total 900,000 -> recovers!
    st = advanceBlocks(st, 8);
    st = topUp(st, S1, 1, 350_000).state;
    const rec = settleCycle(st, S1, 1);
    expect(rec.outcome).toBe('RECOVERED');
    st = rec.state;
    expect(st.subscriptions[0].status).toBe('ACTIVE');
    expect(st.subscriptions[0].depositBalanceUgnot).toBe(200_000);
    expect(st.subscriptions[0].cycleIndex).toBe(2);

    // Cycle 2 elapses with only 200,000 deposit -> GRACE
    st = advanceBlocks(st, 50);
    st = settleCycle(st, KEEPER, 1).state;
    expect(st.subscriptions[0].status).toBe('GRACE');

    // Advance past 15-block grace window -> late TopUp rejected -> SettleCycle auto-churns
    st = advanceBlocks(st, 16);
    expect(() => topUp(st, S1, 1, 500_000)).toThrow(/grace window expired/);

    const churn = settleCycle(st, KEEPER, 1);
    expect(churn.outcome).toBe('CHURNED');
    st = churn.state;

    expect(st.subscriptions[0].status).toBe('CHURNED');
    expect(st.subscriptions[0].depositBalanceUgnot).toBe(0);
    expect(getMerchantClaimable(st, M1)).toBe(900_000);
    expect(getStats(st).churnedCount).toBe(1);
    expect(getStats(st).conservationDiscrepancy).toBe(0);

    // Operations on churned rail rejected
    expect(() => topUp(st, S1, 1, 100_000)).toThrow(/cannot top up closed/);
    expect(() => settleCycle(st, KEEPER, 1)).toThrow(/already closed/);
    expect(() => cancelMidCycle(st, S1, 1)).toThrow(/already closed/);
  });

  it('auto-churns immediately if SettleCycle is first called after grace deadline already passed', () => {
    let st = createPlan(createInitialState(1000), M1, {
      merchant: M1,
      name: 'Direct Churn Plan',
      baseFeeUgnot: 500_000,
      unitPriceUgnot: 10_000,
      cycleBlocks: 40,
      graceBlocks: 10,
      maxUsagePerCycle: 50,
    }).state;
    st = subscribe(st, S1, 1, 700_000, 510_000).state;
    st = reportUsage(st, M1, 1, 10, 'Usage').state; // bill 600,000 > 510,000
    st = advanceBlocks(st, 55); // past 1040 + 10 = 1050
    const res = settleCycle(st, KEEPER, 1);
    expect(res.outcome).toBe('CHURNED');
    expect(getMerchantClaimable(res.state, M1)).toBe(510_000);
    expect(getStats(res.state).conservationDiscrepancy).toBe(0);
  });
});

describe('Mid-Cycle Prorated Cancellation & CEI Pull-Claim Ledger', () => {
  it('computes exact zero-dust proration split on non-divisible blocks and preserves global conservation', () => {
    let st = createPlan(createInitialState(2000), M1, {
      merchant: M1,
      name: 'Enterprise Sentinel',
      baseFeeUgnot: 1_000_000,
      unitPriceUgnot: 2_500,
      cycleBlocks: 60,
      graceBlocks: 15,
      maxUsagePerCycle: 200,
    }).state;
    st = subscribe(st, S1, 1, 1_250_000, 1_500_000).state;
    st = reportUsage(st, M1, 1, 20, '20 alerts').state; // 50,000 metered
    st = advanceBlocks(st, 17);

    // Non-subscriber cannot cancel
    expect(() => cancelMidCycle(st, M1, 1)).toThrow(/only subscriber can cancel/);
    expect(() => cancelMidCycle(st, OUTSIDER, 1)).toThrow(/only subscriber can cancel/);

    const pr = previewProration(st, 1);
    expect(pr.earnedBaseUgnot).toBe(283_333);
    expect(pr.unearnedBaseUgnot).toBe(716_667);
    expect(pr.prorationDiscrepancy).toBe(0);
    expect(pr.merchantPayoutUgnot).toBe(333_333);
    expect(pr.subscriberRefundUgnot).toBe(1_166_667);

    const cancelled = cancelMidCycle(st, S1, 1);
    expect(cancelled.merchantPayoutUgnot).toBe(333_333);
    expect(cancelled.subscriberRefundUgnot).toBe(1_166_667);
    st = cancelled.state;

    expect(st.subscriptions[0].status).toBe('CANCELLED');
    expect(st.subscriptions[0].depositBalanceUgnot).toBe(0);
    expect(getMerchantClaimable(st, M1)).toBe(333_333);
    expect(getSubscriberClaimable(st, S1)).toBe(1_166_667);

    // Double cancel blocked
    expect(() => cancelMidCycle(st, S1, 1)).toThrow(/already closed/);

    // Merchant and subscriber pull-claim cleanly
    const mc = claim(st, M1);
    expect(mc.claimedUgnot).toBe(333_333);
    expect(getMerchantClaimable(mc.state, M1)).toBe(0);
    expect(getClaimed(mc.state, M1)).toBe(333_333);

    const sc = claim(mc.state, S1);
    expect(sc.claimedUgnot).toBe(1_166_667);
    expect(getSubscriberClaimable(sc.state, S1)).toBe(0);
    expect(getClaimed(sc.state, S1)).toBe(1_166_667);

    const finalStats = getStats(sc.state);
    expect(finalStats.totalDepositedUgnot).toBe(1_500_000);
    expect(finalStats.totalClaimedUgnot).toBe(1_500_000);
    expect(finalStats.activeDepositsUgnot).toBe(0);
    expect(finalStats.merchantClaimableUgnot).toBe(0);
    expect(finalStats.subscriberClaimableUgnot).toBe(0);
    expect(finalStats.conservationDiscrepancy).toBe(0);

    // Replay claims rejected
    expect(() => claim(sc.state, M1)).toThrow(/no claimable ugnot/);
    expect(() => claim(sc.state, S1)).toThrow(/no claimable ugnot/);
  });

  it('refunds 100% of unused base fee when cancelling at 0 elapsed blocks', () => {
    let st = createPlan(createInitialState(2000), M1, {
      merchant: M1,
      name: 'Instant Cancel Test',
      baseFeeUgnot: 600_000,
      unitPriceUgnot: 1_000,
      cycleBlocks: 60,
      graceBlocks: 10,
      maxUsagePerCycle: 100,
    }).state;
    st = subscribe(st, S1, 1, 700_000, 900_000).state;
    const res = cancelMidCycle(st, S1, 1);
    expect(res.merchantPayoutUgnot).toBe(0);
    expect(res.subscriberRefundUgnot).toBe(900_000);
    expect(getStats(res.state).conservationDiscrepancy).toBe(0);
  });

  it('combines merchant revenue and subscriber refund in one dual-role Claim()', () => {
    let st = createInitialState(3000);
    st = createPlan(st, M1, {
      merchant: M1,
      name: 'Alpha Plan',
      baseFeeUgnot: 400_000,
      unitPriceUgnot: 0,
      cycleBlocks: 40,
      graceBlocks: 10,
      maxUsagePerCycle: 0,
    }).state;
    st = createPlan(st, M2, {
      merchant: M2,
      name: 'Beta Plan',
      baseFeeUgnot: 400_000,
      unitPriceUgnot: 0,
      cycleBlocks: 40,
      graceBlocks: 10,
      maxUsagePerCycle: 0,
    }).state;

    st = subscribe(st, S1, 1, 400_000, 400_000).state;
    st = subscribe(st, M1, 2, 400_000, 400_000).state;
    st = advanceBlocks(st, 20);

    st = cancelMidCycle(st, S1, 1).state;
    st = cancelMidCycle(st, M1, 2).state;

    expect(getMerchantClaimable(st, M1)).toBe(200_000);
    expect(getSubscriberClaimable(st, M1)).toBe(200_000);
    expect(getClaimable(st, M1)).toBe(400_000);

    const c = claim(st, M1);
    expect(c.claimedUgnot).toBe(400_000);
    expect(getClaimable(c.state, M1)).toBe(0);
    expect(getStats(c.state).conservationDiscrepancy).toBe(0);
  });

  it('allows subscriber cancellation and Claim even while parent plan is paused', () => {
    let st = createPlan(createInitialState(4000), M1, {
      merchant: M1,
      name: 'Paused Exit Safety',
      baseFeeUgnot: 600_000,
      unitPriceUgnot: 0,
      cycleBlocks: 60,
      graceBlocks: 10,
      maxUsagePerCycle: 0,
    }).state;
    st = subscribe(st, S1, 1, 600_000, 600_000).state;
    st = pausePlan(st, M1, 1, true);
    st = advanceBlocks(st, 20);
    st = cancelMidCycle(st, S1, 1).state;

    const sClaim = claim(st, S1);
    expect(sClaim.claimedUgnot).toBe(400_000);
    const mClaim = claim(sClaim.state, M1);
    expect(mClaim.claimedUgnot).toBe(200_000);
    expect(getStats(mClaim.state).conservationDiscrepancy).toBe(0);
  });
});

describe('Seeded Workspace, Gnoweb Render, Adversarial Suite & CLI Builder', () => {
  it('initializes seeded workspace with strict 0 discrepancy across 3 plans and 3 rails', () => {
    const st = createSeededState();
    const stats = getStats(st);
    expect(stats.planCount).toBe(3);
    expect(stats.subscriptionCount).toBe(3);
    expect(stats.activeSubscriptionCount).toBe(3);
    expect(stats.merchantClaimableUgnot).toBe(1_075_000);
    expect(stats.conservationDiscrepancy).toBe(0);

    const json = JSON.parse(getStatsJSON(st));
    expect(json.conservationDiscrepancy).toBe(0);
    expect(json.planCount).toBe(3);
  });

  it('renders deterministic Gnoweb markdown for all routes', () => {
    const st = createSeededState();
    expect(renderGnoweb(st, '')).toContain('SubRail — Recurring & Usage-Metered Pull-Billing Vault');
    expect(renderGnoweb(st, 'plan/1')).toContain('SubRail Plan #1 — Gno RPC Archive Pro');
    expect(renderGnoweb(st, 'sub/2')).toContain('Live Mid-Cycle Proration Preview');
    expect(renderGnoweb(st, 'audit')).toContain('SHA-256 Hash-Chained Audit Ledger');
    expect(renderGnoweb(st, 'safety')).toContain('Strict Global Conservation');
    expect(renderGnoweb(st, 'plan/999')).toContain('Not Found');
    expect(renderGnoweb(st, 'sub/999')).toContain('Not Found');
    expect(renderGnoweb(st, 'bad/path')).toContain('Unknown Route');
  });

  it('passes all 6 adversarial safety suite checks', () => {
    const suite = runAdversarialSafetySuite();
    expect(suite).toHaveLength(6);
    for (const check of suite) {
      expect(check.passed).toBe(true);
    }
  });

  it('generates valid onyx-1 gnokey CLI commands referencing exact SubRail realm path', () => {
    const st = createSeededState();
    const cmds = buildGnokeyCommands(st, 1, 2);
    expect(cmds).toHaveLength(6);
    for (const c of cmds) {
      expect(c.command).toContain(REALM_PATH);
    }
    expect(cmds[0].command).toContain('gnokey maketx addpkg');
    expect(cmds[5].command).toContain('gnokey query vm/qrender');
  });
});
