export const REALM_PATH = 'gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail';
export const DEPLOYER_ADDRESS = 'g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4';
export const CHAIN_ID = 'onyx-1';
export const RPC_ENDPOINT = 'https://rpc.onyx.testnets.gno.land:443';
export const KEY_ALIAS = 'tavern-builder';

export const MIN_CYCLE_BLOCKS = 10;
export const MIN_GRACE_BLOCKS = 5;
export const MAX_PLAN_NAME_LEN = 80;
export const MAX_MEMO_LEN = 160;
export const GENESIS_DIGEST =
  '0000000000000000000000000000000000000000000000000000000000000000';

export type SubscriptionStatus = 'ACTIVE' | 'GRACE' | 'CANCELLED' | 'CHURNED';
export type InvoiceOutcome = 'SETTLED' | 'RECOVERED' | 'CHURNED' | 'CANCELLED_PRORATED';

export interface DemoActor {
  address: string;
  label: string;
  role: 'Merchant' | 'Subscriber' | 'Keeper' | 'Outsider';
}

export const DEMO_ACTORS: readonly DemoActor[] = [
  {
    address: 'g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5',
    label: 'Northstar RPC Labs',
    role: 'Merchant',
  },
  {
    address: 'g1ecely4gjy0yl6s9kt409ll330q9hk2lj9ls3ec',
    label: 'Meridian Indexer Co',
    role: 'Merchant',
  },
  {
    address: 'g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4',
    label: 'Tavern Builder DAO',
    role: 'Subscriber',
  },
  {
    address: 'g1wymu47drhr0kuq2098m792lytgtj2nyx77yrsm',
    label: 'Helios Validator Ops',
    role: 'Subscriber',
  },
  {
    address: 'g10p5yt46ypn5wey48zqevauwjlyaghh5vtdz7yg',
    label: 'Settlement Keeper',
    role: 'Keeper',
  },
  {
    address: 'g1290xk7y9j206ewwx60swm7s8zssjuw6gnqcu6z',
    label: 'Untrusted External EOA',
    role: 'Outsider',
  },
];

export interface BillingPlan {
  id: number;
  merchant: string;
  name: string;
  baseFeeUgnot: number;
  unitPriceUgnot: number;
  cycleBlocks: number;
  graceBlocks: number;
  maxUsagePerCycle: number;
  paused: boolean;
  createdHeight: number;
  activeSubscriberCount: number;
  totalSubscriberCount: number;
  totalSettledUgnot: number;
}

export interface UsageReceipt {
  seq: number;
  cycleIndex: number;
  height: number;
  units: number;
  costUgnot: number;
  memo: string;
  receiptHash: string;
}

export interface CycleInvoice {
  cycleIndex: number;
  height: number;
  outcome: InvoiceOutcome;
  baseCharged: number;
  meteredCharged: number;
  totalToMerchant: number;
  refundToSub: number;
  invoiceDigest: string;
}

export interface Subscription {
  id: number;
  planId: number;
  merchant: string;
  subscriber: string;
  status: SubscriptionStatus;
  spendCapUgnot: number;
  depositBalanceUgnot: number;
  totalDepositedUgnot: number;
  totalSettledToMerchantUgnot: number;
  totalRefundedToSubscriberUgnot: number;
  cycleIndex: number;
  cyclesSettled: number;
  cycleStartHeight: number;
  cycleEndHeight: number;
  graceEnteredHeight: number;
  graceDeadlineHeight: number;
  cycleUsageUnits: number;
  cycleMeteredUgnot: number;
  createdHeight: number;
  closedHeight: number;
  proratedEarnedBaseUgnot: number;
  proratedUnearnedBaseUgnot: number;
  latestDigest: string;
  usageReceipts: UsageReceipt[];
  invoices: CycleInvoice[];
}

export interface AuditEntry {
  seq: number;
  height: number;
  action: string;
  planId: number;
  subId: number;
  actor: string;
  amountUgnot: number;
  note: string;
  prevDigest: string;
  digest: string;
}

export interface VaultStats {
  chainId: string;
  blockHeight: number;
  planCount: number;
  subscriptionCount: number;
  activeSubscriptionCount: number;
  graceSubscriptionCount: number;
  cancelledCount: number;
  churnedCount: number;
  auditCount: number;
  totalDepositedUgnot: number;
  activeDepositsUgnot: number;
  merchantClaimableUgnot: number;
  subscriberClaimableUgnot: number;
  totalClaimedUgnot: number;
  conservationDiscrepancy: number;
  latestAuditDigest: string;
}

export interface ProrationPreview {
  elapsedBlocks: number;
  remainingBlocks: number;
  cycleBlocks: number;
  earnedBaseUgnot: number;
  unearnedBaseUgnot: number;
  meteredUgnot: number;
  totalEarnedUgnot: number;
  merchantPayoutUgnot: number;
  subscriberRefundUgnot: number;
  prorationDiscrepancy: number;
}

export interface SubRailState {
  chainId: string;
  blockHeight: number;
  nextPlanId: number;
  nextSubId: number;
  nextUsageSeq: number;
  nextAuditSeq: number;
  plans: BillingPlan[];
  subscriptions: Subscription[];
  merchantClaimable: Record<string, number>;
  subscriberClaimable: Record<string, number>;
  claimedByAddr: Record<string, number>;
  audits: AuditEntry[];
  latestAuditDigest: string;
  totalDepositedUgnot: number;
  activeDepositsUgnot: number;
  merchantClaimableUgnot: number;
  subscriberClaimableUgnot: number;
  totalClaimedUgnot: number;
}

export interface CreatePlanInput {
  merchant: string;
  name: string;
  baseFeeUgnot: number;
  unitPriceUgnot: number;
  cycleBlocks: number;
  graceBlocks: number;
  maxUsagePerCycle: number;
}

export interface AdversarialCheckResult {
  id: string;
  title: string;
  vector: string;
  expectedGuard: string;
  actualOutcome: string;
  passed: boolean;
}

export interface GnokeyCommandBlock {
  id: string;
  title: string;
  description: string;
  command: string;
}

const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

// Pure synchronous FIPS 180-4 SHA-256 matching Gno crypto/sha256 byte-for-byte
export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

const MAX_INT64 = (1n << 63n) - 1n;

export function mulDivBigInt(a: bigint, b: bigint, denom: bigint): bigint {
  if (a < 0n || b < 0n) {
    throw new Error('subrail: mulDiv operands must be non-negative');
  }
  if (denom <= 0n) {
    throw new Error('subrail: mulDiv denominator must be positive');
  }
  if (a === 0n || b === 0n) {
    return 0n;
  }
  const q = (a * b) / denom;
  if (q > MAX_INT64) {
    throw new Error('subrail: mulDiv quotient overflows int64');
  }
  return q;
}

export function mulDiv(a: number, b: number, denom: number): number {
  if (!Number.isInteger(a) || !Number.isInteger(b) || !Number.isInteger(denom)) {
    throw new Error('subrail: mulDiv requires integer operands');
  }
  return Number(mulDivBigInt(BigInt(a), BigInt(b), BigInt(denom)));
}

export function isValidGnoAddress(addr: string): boolean {
  const s = addr.trim();
  return /^g1[a-z0-9]{38}$/.test(s);
}

export function shortAddr(addr: string): string {
  if (addr.length <= 14) return addr;
  return `${addr.slice(0, 8)}...${addr.slice(-4)}`;
}

export function formatUgnot(amount: number): string {
  return `${amount.toLocaleString('en-US')} ugnot`;
}

export function formatGnotEquivalent(amount: number): string {
  const gnot = amount / 1_000_000;
  return `${gnot.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} GNOT`;
}

function assertCondition(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`subrail: ${msg}`);
  }
}

function assertSafeInteger(n: number, label: string): void {
  assertCondition(Number.isSafeInteger(n), `${label} must be a safe integer`);
}

function computeDigest(
  prev: string,
  action: string,
  planId: number,
  subId: number,
  height: number,
  actor: string,
  amountUgnot: number,
  note: string,
): string {
  const payload = `${prev}|${action}|${planId}|${subId}|${height}|${actor}|${amountUgnot}|${note}`;
  return sha256Hex(payload);
}

function cloneState(state: SubRailState): SubRailState {
  return {
    ...state,
    plans: state.plans.map((p) => ({ ...p })),
    subscriptions: state.subscriptions.map((s) => ({
      ...s,
      usageReceipts: s.usageReceipts.map((r) => ({ ...r })),
      invoices: s.invoices.map((inv) => ({ ...inv })),
    })),
    merchantClaimable: { ...state.merchantClaimable },
    subscriberClaimable: { ...state.subscriberClaimable },
    claimedByAddr: { ...state.claimedByAddr },
    audits: state.audits.map((a) => ({ ...a })),
  };
}

function assertSubConservation(sub: Subscription): void {
  const rhs =
    sub.depositBalanceUgnot + sub.totalSettledToMerchantUgnot + sub.totalRefundedToSubscriberUgnot;
  assertCondition(sub.totalDepositedUgnot === rhs, 'subscription conservation invariant violated');
}

function assertGlobalConservation(state: SubRailState): void {
  const rhs =
    state.activeDepositsUgnot +
    state.merchantClaimableUgnot +
    state.subscriberClaimableUgnot +
    state.totalClaimedUgnot;
  assertCondition(state.totalDepositedUgnot === rhs, 'global vault conservation invariant violated');
}

function appendAudit(
  state: SubRailState,
  action: string,
  planId: number,
  subId: number,
  actor: string,
  amountUgnot: number,
  note: string,
): void {
  const seq = state.nextAuditSeq;
  state.nextAuditSeq += 1;
  const prevDigest = state.latestAuditDigest;
  const digest = computeDigest(
    prevDigest,
    action,
    planId,
    subId,
    state.blockHeight,
    actor,
    amountUgnot,
    note,
  );
  state.latestAuditDigest = digest;
  state.audits.push({
    seq,
    height: state.blockHeight,
    action,
    planId,
    subId,
    actor,
    amountUgnot,
    note,
    prevDigest,
    digest,
  });
}

function mustGetPlan(state: SubRailState, planId: number): BillingPlan {
  const p = state.plans.find((plan) => plan.id === planId);
  assertCondition(Boolean(p), 'billing plan not found');
  return p!;
}

function mustGetSub(state: SubRailState, subId: number): Subscription {
  const s = state.subscriptions.find((sub) => sub.id === subId);
  assertCondition(Boolean(s), 'subscription not found');
  return s!;
}

function creditMerchant(state: SubRailState, merchant: string, amount: number): void {
  state.merchantClaimable[merchant] = (state.merchantClaimable[merchant] ?? 0) + amount;
  state.merchantClaimableUgnot += amount;
}

function creditSubscriber(state: SubRailState, subscriber: string, amount: number): void {
  state.subscriberClaimable[subscriber] = (state.subscriberClaimable[subscriber] ?? 0) + amount;
  state.subscriberClaimableUgnot += amount;
}

export function createInitialState(startHeight = 14200): SubRailState {
  return {
    chainId: CHAIN_ID,
    blockHeight: startHeight,
    nextPlanId: 1,
    nextSubId: 1,
    nextUsageSeq: 1,
    nextAuditSeq: 1,
    plans: [],
    subscriptions: [],
    merchantClaimable: {},
    subscriberClaimable: {},
    claimedByAddr: {},
    audits: [],
    latestAuditDigest: GENESIS_DIGEST,
    totalDepositedUgnot: 0,
    activeDepositsUgnot: 0,
    merchantClaimableUgnot: 0,
    subscriberClaimableUgnot: 0,
    totalClaimedUgnot: 0,
  };
}

export function createPlan(
  prevState: SubRailState,
  caller: string,
  input: CreatePlanInput,
): { state: SubRailState; planId: number } {
  const state = cloneState(prevState);
  assertCondition(isValidGnoAddress(caller), 'invalid caller address');

  const cleanMerchant = input.merchant.trim() || caller.trim();
  assertCondition(isValidGnoAddress(cleanMerchant), 'invalid merchant address');
  assertCondition(cleanMerchant === caller.trim(), 'merchant address must match caller EOA');

  const cleanName = input.name.trim();
  assertCondition(
    cleanName.length >= 3 && cleanName.length <= MAX_PLAN_NAME_LEN,
    'plan name must be 3..80 chars',
  );
  assertSafeInteger(input.baseFeeUgnot, 'baseFeeUgnot');
  assertSafeInteger(input.unitPriceUgnot, 'unitPriceUgnot');
  assertSafeInteger(input.cycleBlocks, 'cycleBlocks');
  assertSafeInteger(input.graceBlocks, 'graceBlocks');
  assertSafeInteger(input.maxUsagePerCycle, 'maxUsagePerCycle');

  assertCondition(input.baseFeeUgnot >= 0, 'baseFeeUgnot cannot be negative');
  assertCondition(input.unitPriceUgnot >= 0, 'unitPriceUgnot cannot be negative');
  assertCondition(
    input.baseFeeUgnot > 0 || input.unitPriceUgnot > 0,
    'plan must define positive baseFeeUgnot or unitPriceUgnot',
  );
  assertCondition(input.cycleBlocks >= MIN_CYCLE_BLOCKS, 'cycleBlocks must be at least 10');
  assertCondition(input.graceBlocks >= MIN_GRACE_BLOCKS, 'graceBlocks must be at least 5');
  assertCondition(input.maxUsagePerCycle >= 0, 'maxUsagePerCycle cannot be negative');
  if (input.unitPriceUgnot > 0) {
    assertCondition(
      input.maxUsagePerCycle > 0,
      'maxUsagePerCycle must be positive when unitPriceUgnot > 0',
    );
    assertCondition(
      BigInt(input.unitPriceUgnot) * BigInt(input.maxUsagePerCycle) <= MAX_INT64,
      'int64 multiplication overflow',
    );
  }

  const planId = state.nextPlanId;
  state.nextPlanId += 1;

  state.plans.push({
    id: planId,
    merchant: cleanMerchant,
    name: cleanName,
    baseFeeUgnot: input.baseFeeUgnot,
    unitPriceUgnot: input.unitPriceUgnot,
    cycleBlocks: input.cycleBlocks,
    graceBlocks: input.graceBlocks,
    maxUsagePerCycle: input.maxUsagePerCycle,
    paused: false,
    createdHeight: state.blockHeight,
    activeSubscriberCount: 0,
    totalSubscriberCount: 0,
    totalSettledUgnot: 0,
  });

  assertGlobalConservation(state);
  appendAudit(
    state,
    'PLAN_CREATED',
    planId,
    0,
    cleanMerchant,
    input.baseFeeUgnot,
    `${cleanName} base=${input.baseFeeUgnot} unit=${input.unitPriceUgnot} cycle=${input.cycleBlocks}blk grace=${input.graceBlocks}blk maxUnits=${input.maxUsagePerCycle}`,
  );

  return { state, planId };
}

export function pausePlan(
  prevState: SubRailState,
  caller: string,
  planId: number,
  paused: boolean,
): SubRailState {
  const state = cloneState(prevState);
  const p = mustGetPlan(state, planId);
  assertCondition(caller.trim() === p.merchant, 'only plan merchant can toggle pause state');
  assertCondition(p.paused !== paused, 'plan is already in requested pause state');

  p.paused = paused;
  appendAudit(state, paused ? 'PLAN_PAUSED' : 'PLAN_RESUMED', planId, 0, caller.trim(), 0, p.name);
  return state;
}

export function subscribe(
  prevState: SubRailState,
  caller: string,
  planId: number,
  spendCapUgnot: number,
  depositUgnot: number,
): { state: SubRailState; subId: number } {
  const state = cloneState(prevState);
  const subscriber = caller.trim();
  assertCondition(isValidGnoAddress(subscriber), 'invalid subscriber address');

  const p = mustGetPlan(state, planId);
  assertCondition(!p.paused, 'plan is paused and not accepting new subscriptions');
  assertCondition(subscriber !== p.merchant, 'merchant cannot subscribe to own plan');
  assertSafeInteger(spendCapUgnot, 'spendCapUgnot');
  assertSafeInteger(depositUgnot, 'depositUgnot');
  assertCondition(spendCapUgnot > 0, 'spendCapUgnot must be positive');
  assertCondition(
    spendCapUgnot >= p.baseFeeUgnot,
    'spendCapUgnot must be at least plan baseFeeUgnot',
  );
  assertCondition(depositUgnot > 0, 'must attach positive ugnot deposit to Subscribe');
  assertCondition(
    depositUgnot >= p.baseFeeUgnot,
    'initial deposit must cover at least one base fee cycle',
  );

  const subId = state.nextSubId;
  state.nextSubId += 1;

  const cycleEndHeight = state.blockHeight + p.cycleBlocks;
  const sub: Subscription = {
    id: subId,
    planId,
    merchant: p.merchant,
    subscriber,
    status: 'ACTIVE',
    spendCapUgnot,
    depositBalanceUgnot: depositUgnot,
    totalDepositedUgnot: depositUgnot,
    totalSettledToMerchantUgnot: 0,
    totalRefundedToSubscriberUgnot: 0,
    cycleIndex: 1,
    cyclesSettled: 0,
    cycleStartHeight: state.blockHeight,
    cycleEndHeight,
    graceEnteredHeight: 0,
    graceDeadlineHeight: 0,
    cycleUsageUnits: 0,
    cycleMeteredUgnot: 0,
    createdHeight: state.blockHeight,
    closedHeight: 0,
    proratedEarnedBaseUgnot: 0,
    proratedUnearnedBaseUgnot: 0,
    latestDigest: GENESIS_DIGEST,
    usageReceipts: [],
    invoices: [],
  };

  sub.latestDigest = computeDigest(
    sub.latestDigest,
    'SUBSCRIBE',
    planId,
    subId,
    state.blockHeight,
    subscriber,
    depositUgnot,
    `cap=${spendCapUgnot}`,
  );

  state.subscriptions.push(sub);
  p.activeSubscriberCount += 1;
  p.totalSubscriberCount += 1;

  state.totalDepositedUgnot += depositUgnot;
  state.activeDepositsUgnot += depositUgnot;

  assertSubConservation(sub);
  assertGlobalConservation(state);
  appendAudit(
    state,
    'SUBSCRIBED',
    planId,
    subId,
    subscriber,
    depositUgnot,
    `plan=${p.name} cap=${spendCapUgnot} cycleEnd=${cycleEndHeight}`,
  );

  return { state, subId };
}

export function topUp(
  prevState: SubRailState,
  caller: string,
  subId: number,
  amountUgnot: number,
): { state: SubRailState; newBalanceUgnot: number } {
  const state = cloneState(prevState);
  const funder = caller.trim();
  assertCondition(isValidGnoAddress(funder), 'invalid caller address');
  assertSafeInteger(amountUgnot, 'amountUgnot');
  assertCondition(amountUgnot > 0, 'must attach positive ugnot to TopUp');

  const sub = mustGetSub(state, subId);
  assertCondition(
    sub.status === 'ACTIVE' || sub.status === 'GRACE',
    'cannot top up closed subscription',
  );
  if (sub.status === 'GRACE') {
    assertCondition(
      state.blockHeight <= sub.graceDeadlineHeight,
      'grace window expired; call SettleCycle to finalize churn',
    );
  }

  sub.depositBalanceUgnot += amountUgnot;
  sub.totalDepositedUgnot += amountUgnot;
  state.totalDepositedUgnot += amountUgnot;
  state.activeDepositsUgnot += amountUgnot;

  sub.latestDigest = computeDigest(
    sub.latestDigest,
    'TOPUP',
    sub.planId,
    subId,
    state.blockHeight,
    funder,
    amountUgnot,
    `balance=${sub.depositBalanceUgnot}`,
  );

  assertSubConservation(sub);
  assertGlobalConservation(state);
  appendAudit(
    state,
    'DEPOSIT_TOPPED_UP',
    sub.planId,
    subId,
    funder,
    amountUgnot,
    `status=${sub.status} newBalance=${sub.depositBalanceUgnot}`,
  );

  return { state, newBalanceUgnot: sub.depositBalanceUgnot };
}

export function reportUsage(
  prevState: SubRailState,
  caller: string,
  subId: number,
  units: number,
  receiptMemo: string,
): { state: SubRailState; projectedBillUgnot: number } {
  const state = cloneState(prevState);
  const actor = caller.trim();
  const sub = mustGetSub(state, subId);
  const p = mustGetPlan(state, sub.planId);

  assertCondition(actor === p.merchant, 'only plan merchant can report usage');
  assertCondition(sub.status === 'ACTIVE', 'usage can only be reported on ACTIVE subscriptions');
  assertCondition(
    p.unitPriceUgnot > 0 && p.maxUsagePerCycle > 0,
    'plan does not support metered usage',
  );
  assertSafeInteger(units, 'units');
  assertCondition(units > 0, 'reported usage units must be positive');

  const cleanMemo = receiptMemo.trim();
  assertCondition(
    cleanMemo.length >= 2 && cleanMemo.length <= MAX_MEMO_LEN,
    'receiptMemo must be 2..160 chars',
  );

  const newUnits = sub.cycleUsageUnits + units;
  assertCondition(newUnits <= p.maxUsagePerCycle, 'reported usage exceeds plan maxUsagePerCycle');

  const addedCost = units * p.unitPriceUgnot;
  assertSafeInteger(addedCost, 'addedCost');
  const newMetered = sub.cycleMeteredUgnot + addedCost;
  const projectedBill = p.baseFeeUgnot + newMetered;
  assertCondition(
    projectedBill <= sub.spendCapUgnot,
    'reported usage exceeds subscriber spendCapUgnot',
  );

  const seq = state.nextUsageSeq;
  state.nextUsageSeq += 1;
  const digest = computeDigest(
    sub.latestDigest,
    'USAGE',
    sub.planId,
    subId,
    state.blockHeight,
    actor,
    addedCost,
    `units=${units} memo=${cleanMemo}`,
  );

  sub.cycleUsageUnits = newUnits;
  sub.cycleMeteredUgnot = newMetered;
  sub.latestDigest = digest;
  sub.usageReceipts.push({
    seq,
    cycleIndex: sub.cycleIndex,
    height: state.blockHeight,
    units,
    costUgnot: addedCost,
    memo: cleanMemo,
    receiptHash: digest,
  });

  assertSubConservation(sub);
  assertGlobalConservation(state);
  appendAudit(
    state,
    'USAGE_REPORTED',
    sub.planId,
    subId,
    actor,
    addedCost,
    `+${units} units (total=${newUnits}/${p.maxUsagePerCycle}) bill=${projectedBill}/${sub.spendCapUgnot} ${cleanMemo}`,
  );

  return { state, projectedBillUgnot: projectedBill };
}

export function advanceBlocks(prevState: SubRailState, blocks: number): SubRailState {
  assertSafeInteger(blocks, 'blocks');
  assertCondition(blocks > 0, 'blocks to advance must be positive');
  const state = cloneState(prevState);
  state.blockHeight += blocks;
  return state;
}

function finalizeChurn(
  state: SubRailState,
  sub: Subscription,
  p: BillingPlan,
  caller: string,
  cycleBill: number,
  reason: string,
): 'CHURNED' {
  const merchantPayout = Math.min(cycleBill, sub.depositBalanceUgnot);
  const subscriberRefund = sub.depositBalanceUgnot - merchantPayout;

  const totalReleased = sub.depositBalanceUgnot;
  sub.depositBalanceUgnot = 0;
  state.activeDepositsUgnot -= totalReleased;

  if (merchantPayout > 0) {
    sub.totalSettledToMerchantUgnot += merchantPayout;
    p.totalSettledUgnot += merchantPayout;
    creditMerchant(state, sub.merchant, merchantPayout);
  }
  if (subscriberRefund > 0) {
    sub.totalRefundedToSubscriberUgnot += subscriberRefund;
    creditSubscriber(state, sub.subscriber, subscriberRefund);
  }

  sub.status = 'CHURNED';
  sub.closedHeight = state.blockHeight;
  p.activeSubscriberCount -= 1;

  const digest = computeDigest(
    sub.latestDigest,
    'CHURNED',
    sub.planId,
    sub.id,
    state.blockHeight,
    caller,
    merchantPayout,
    reason,
  );
  sub.latestDigest = digest;
  sub.invoices.push({
    cycleIndex: sub.cycleIndex,
    height: state.blockHeight,
    outcome: 'CHURNED',
    baseCharged: p.baseFeeUgnot,
    meteredCharged: sub.cycleMeteredUgnot,
    totalToMerchant: merchantPayout,
    refundToSub: subscriberRefund,
    invoiceDigest: digest,
  });

  assertSubConservation(sub);
  assertGlobalConservation(state);
  appendAudit(
    state,
    'AUTO_CHURNED',
    sub.planId,
    sub.id,
    caller,
    merchantPayout,
    `merchant=${merchantPayout} subRefund=${subscriberRefund} (${reason})`,
  );

  return 'CHURNED';
}

export function settleCycle(
  prevState: SubRailState,
  caller: string,
  subId: number,
): { state: SubRailState; outcome: 'SETTLED' | 'RECOVERED' | 'GRACE' | 'CHURNED' } {
  const state = cloneState(prevState);
  const actor = caller.trim();
  assertCondition(isValidGnoAddress(actor), 'invalid caller address');

  const sub = mustGetSub(state, subId);
  const p = mustGetPlan(state, sub.planId);

  assertCondition(
    sub.status === 'ACTIVE' || sub.status === 'GRACE',
    'subscription is already closed',
  );
  assertCondition(
    state.blockHeight >= sub.cycleEndHeight,
    'current billing cycle has not elapsed yet',
  );

  const cycleBill = p.baseFeeUgnot + sub.cycleMeteredUgnot;
  assertCondition(cycleBill <= sub.spendCapUgnot, 'invariant violation: cycle bill exceeds spend cap');

  const graceDeadline =
    sub.graceDeadlineHeight > 0 ? sub.graceDeadlineHeight : sub.cycleEndHeight + p.graceBlocks;

  if (sub.status === 'GRACE' && state.blockHeight > graceDeadline) {
    const out = finalizeChurn(
      state,
      sub,
      p,
      actor,
      cycleBill,
      'grace window elapsed before settlement',
    );
    return { state, outcome: out };
  }

  if (sub.depositBalanceUgnot >= cycleBill) {
    const wasGrace = sub.status === 'GRACE';
    sub.depositBalanceUgnot -= cycleBill;
    sub.totalSettledToMerchantUgnot += cycleBill;
    p.totalSettledUgnot += cycleBill;

    creditMerchant(state, sub.merchant, cycleBill);
    state.activeDepositsUgnot -= cycleBill;

    const outcome: 'SETTLED' | 'RECOVERED' = wasGrace ? 'RECOVERED' : 'SETTLED';
    const settledCycle = sub.cycleIndex;
    const settledBase = p.baseFeeUgnot;
    const settledMetered = sub.cycleMeteredUgnot;

    const digest = computeDigest(
      sub.latestDigest,
      outcome,
      sub.planId,
      subId,
      state.blockHeight,
      actor,
      cycleBill,
      `cycle=${settledCycle} base=${settledBase} metered=${settledMetered}`,
    );
    sub.latestDigest = digest;
    sub.invoices.push({
      cycleIndex: settledCycle,
      height: state.blockHeight,
      outcome,
      baseCharged: settledBase,
      meteredCharged: settledMetered,
      totalToMerchant: cycleBill,
      refundToSub: 0,
      invoiceDigest: digest,
    });

    sub.cyclesSettled += 1;
    sub.cycleIndex += 1;
    sub.cycleUsageUnits = 0;
    sub.cycleMeteredUgnot = 0;
    sub.cycleStartHeight = state.blockHeight;
    sub.cycleEndHeight = state.blockHeight + p.cycleBlocks;
    sub.status = 'ACTIVE';
    sub.graceEnteredHeight = 0;
    sub.graceDeadlineHeight = 0;

    assertSubConservation(sub);
    assertGlobalConservation(state);
    appendAudit(
      state,
      `CYCLE_${outcome}`,
      sub.planId,
      subId,
      actor,
      cycleBill,
      `cycle=${settledCycle} base=${settledBase} metered=${settledMetered} nextEnd=${sub.cycleEndHeight}`,
    );
    return { state, outcome };
  }

  if (state.blockHeight > graceDeadline) {
    const out = finalizeChurn(
      state,
      sub,
      p,
      actor,
      cycleBill,
      'insufficient deposit past grace deadline',
    );
    return { state, outcome: out };
  }

  if (sub.status === 'ACTIVE') {
    sub.status = 'GRACE';
    sub.graceEnteredHeight = state.blockHeight;
    sub.graceDeadlineHeight = graceDeadline;
    const shortfall = cycleBill - sub.depositBalanceUgnot;

    sub.latestDigest = computeDigest(
      sub.latestDigest,
      'GRACE',
      sub.planId,
      subId,
      state.blockHeight,
      actor,
      shortfall,
      `deadline=${graceDeadline}`,
    );

    assertSubConservation(sub);
    assertGlobalConservation(state);
    appendAudit(
      state,
      'ENTERED_GRACE',
      sub.planId,
      subId,
      actor,
      shortfall,
      `cycle=${sub.cycleIndex} shortfall=${shortfall} deadline=${graceDeadline}`,
    );
  }

  return { state, outcome: 'GRACE' };
}

export function previewProration(state: SubRailState, subId: number): ProrationPreview {
  const sub = mustGetSub(state, subId);
  const p = mustGetPlan(state, sub.planId);
  let elapsed = state.blockHeight - sub.cycleStartHeight;
  if (elapsed < 0) elapsed = 0;
  if (elapsed > p.cycleBlocks) elapsed = p.cycleBlocks;
  const remaining = p.cycleBlocks - elapsed;

  const earnedBase = mulDiv(p.baseFeeUgnot, elapsed, p.cycleBlocks);
  const unearnedBase = p.baseFeeUgnot - earnedBase;
  const metered = sub.cycleMeteredUgnot;

  const totalEarned = Math.min(earnedBase + metered, sub.spendCapUgnot);
  const merchantPayout = Math.min(totalEarned, sub.depositBalanceUgnot);
  const subscriberRefund = sub.depositBalanceUgnot - merchantPayout;

  return {
    elapsedBlocks: elapsed,
    remainingBlocks: remaining,
    cycleBlocks: p.cycleBlocks,
    earnedBaseUgnot: earnedBase,
    unearnedBaseUgnot: unearnedBase,
    meteredUgnot: metered,
    totalEarnedUgnot: totalEarned,
    merchantPayoutUgnot: merchantPayout,
    subscriberRefundUgnot: subscriberRefund,
    prorationDiscrepancy: p.baseFeeUgnot - (earnedBase + unearnedBase),
  };
}

export function cancelMidCycle(
  prevState: SubRailState,
  caller: string,
  subId: number,
): { state: SubRailState; merchantPayoutUgnot: number; subscriberRefundUgnot: number } {
  const state = cloneState(prevState);
  const actor = caller.trim();
  const sub = mustGetSub(state, subId);
  const p = mustGetPlan(state, sub.planId);

  assertCondition(actor === sub.subscriber, 'only subscriber can cancel mid-cycle');
  assertCondition(
    sub.status === 'ACTIVE' || sub.status === 'GRACE',
    'subscription is already closed',
  );

  const proration = previewProration(state, subId);
  assertCondition(
    proration.earnedBaseUgnot + proration.unearnedBaseUgnot === p.baseFeeUgnot,
    'proration dust violation',
  );
  assertCondition(
    proration.merchantPayoutUgnot + proration.subscriberRefundUgnot === sub.depositBalanceUgnot,
    'cancellation conservation violation',
  );

  const totalReleased = sub.depositBalanceUgnot;
  sub.depositBalanceUgnot = 0;
  state.activeDepositsUgnot -= totalReleased;

  if (proration.merchantPayoutUgnot > 0) {
    sub.totalSettledToMerchantUgnot += proration.merchantPayoutUgnot;
    p.totalSettledUgnot += proration.merchantPayoutUgnot;
    creditMerchant(state, sub.merchant, proration.merchantPayoutUgnot);
  }
  if (proration.subscriberRefundUgnot > 0) {
    sub.totalRefundedToSubscriberUgnot += proration.subscriberRefundUgnot;
    creditSubscriber(state, sub.subscriber, proration.subscriberRefundUgnot);
  }

  sub.status = 'CANCELLED';
  sub.closedHeight = state.blockHeight;
  sub.proratedEarnedBaseUgnot = proration.earnedBaseUgnot;
  sub.proratedUnearnedBaseUgnot = proration.unearnedBaseUgnot;
  p.activeSubscriberCount -= 1;

  const digest = computeDigest(
    sub.latestDigest,
    'CANCEL_PRORATED',
    sub.planId,
    subId,
    state.blockHeight,
    actor,
    proration.subscriberRefundUgnot,
    `earnedBase=${proration.earnedBaseUgnot} unearnedBase=${proration.unearnedBaseUgnot} metered=${proration.meteredUgnot}`,
  );
  sub.latestDigest = digest;
  sub.invoices.push({
    cycleIndex: sub.cycleIndex,
    height: state.blockHeight,
    outcome: 'CANCELLED_PRORATED',
    baseCharged: proration.earnedBaseUgnot,
    meteredCharged: proration.meteredUgnot,
    totalToMerchant: proration.merchantPayoutUgnot,
    refundToSub: proration.subscriberRefundUgnot,
    invoiceDigest: digest,
  });

  assertSubConservation(sub);
  assertGlobalConservation(state);
  appendAudit(
    state,
    'CANCELLED_MID_CYCLE',
    sub.planId,
    subId,
    actor,
    proration.subscriberRefundUgnot,
    `earnedBase=${proration.earnedBaseUgnot} unearnedBase=${proration.unearnedBaseUgnot} metered=${proration.meteredUgnot} merchant=${proration.merchantPayoutUgnot} refund=${proration.subscriberRefundUgnot}`,
  );

  return {
    state,
    merchantPayoutUgnot: proration.merchantPayoutUgnot,
    subscriberRefundUgnot: proration.subscriberRefundUgnot,
  };
}

export function claim(
  prevState: SubRailState,
  caller: string,
): { state: SubRailState; claimedUgnot: number } {
  const state = cloneState(prevState);
  const key = caller.trim();
  assertCondition(isValidGnoAddress(key), 'invalid caller address');

  const merchantAmt = state.merchantClaimable[key] ?? 0;
  const subAmt = state.subscriberClaimable[key] ?? 0;
  const totalAmt = merchantAmt + subAmt;
  assertCondition(totalAmt > 0, 'no claimable ugnot available for caller');

  // Strict Checks-Effects-Interactions ledger update
  if (merchantAmt > 0) {
    state.merchantClaimable[key] = 0;
    state.merchantClaimableUgnot -= merchantAmt;
  }
  if (subAmt > 0) {
    state.subscriberClaimable[key] = 0;
    state.subscriberClaimableUgnot -= subAmt;
  }

  state.claimedByAddr[key] = (state.claimedByAddr[key] ?? 0) + totalAmt;
  state.totalClaimedUgnot += totalAmt;

  assertGlobalConservation(state);
  appendAudit(
    state,
    'BALANCE_CLAIMED',
    0,
    0,
    key,
    totalAmt,
    `merchantPart=${merchantAmt} subscriberPart=${subAmt}`,
  );

  return { state, claimedUgnot: totalAmt };
}

export function getMerchantClaimable(state: SubRailState, addr: string): number {
  return state.merchantClaimable[addr.trim()] ?? 0;
}

export function getSubscriberClaimable(state: SubRailState, addr: string): number {
  return state.subscriberClaimable[addr.trim()] ?? 0;
}

export function getClaimable(state: SubRailState, addr: string): number {
  return getMerchantClaimable(state, addr) + getSubscriberClaimable(state, addr);
}

export function getClaimed(state: SubRailState, addr: string): number {
  return state.claimedByAddr[addr.trim()] ?? 0;
}

export function getStats(state: SubRailState): VaultStats {
  let activeSubscriptionCount = 0;
  let graceSubscriptionCount = 0;
  let cancelledCount = 0;
  let churnedCount = 0;

  for (const s of state.subscriptions) {
    if (s.status === 'ACTIVE') activeSubscriptionCount += 1;
    else if (s.status === 'GRACE') graceSubscriptionCount += 1;
    else if (s.status === 'CANCELLED') cancelledCount += 1;
    else if (s.status === 'CHURNED') churnedCount += 1;
  }

  const accounted =
    state.activeDepositsUgnot +
    state.merchantClaimableUgnot +
    state.subscriberClaimableUgnot +
    state.totalClaimedUgnot;

  return {
    chainId: state.chainId,
    blockHeight: state.blockHeight,
    planCount: state.plans.length,
    subscriptionCount: state.subscriptions.length,
    activeSubscriptionCount,
    graceSubscriptionCount,
    cancelledCount,
    churnedCount,
    auditCount: state.audits.length,
    totalDepositedUgnot: state.totalDepositedUgnot,
    activeDepositsUgnot: state.activeDepositsUgnot,
    merchantClaimableUgnot: state.merchantClaimableUgnot,
    subscriberClaimableUgnot: state.subscriberClaimableUgnot,
    totalClaimedUgnot: state.totalClaimedUgnot,
    conservationDiscrepancy: state.totalDepositedUgnot - accounted,
    latestAuditDigest: state.latestAuditDigest,
  };
}

export function getStatsJSON(state: SubRailState): string {
  return JSON.stringify(getStats(state));
}

export function renderGnoweb(state: SubRailState, path: string): string {
  const clean = path.trim().replace(/^\/+|\/+$/g, '');
  const st = getStats(state);

  if (clean === '') {
    const lines: string[] = [
      '# SubRail — Recurring & Usage-Metered Pull-Billing Vault',
      '',
      `Chain: \`${st.chainId}\` | Block Height: \`#${st.blockHeight}\` | Conservation Discrepancy: \`${st.conservationDiscrepancy} ugnot\``,
      '',
      `Navigation: [Overview](/${REALM_PATH.replace('gno.land/', '')}) | [Audit Ledger (:audit)](/${REALM_PATH.replace('gno.land/', '')}:audit) | [Safety Invariants (:safety)](/${REALM_PATH.replace('gno.land/', '')}:safety)`,
      '',
      '## Vault Conservation Ledger',
      '',
      '| Metric | Amount (ugnot) |',
      '| --- | ---: |',
      `| Total Deposited | ${st.totalDepositedUgnot} |`,
      `| Active Prepaid Deposits | ${st.activeDepositsUgnot} |`,
      `| Merchant Pull-Claimable | ${st.merchantClaimableUgnot} |`,
      `| Subscriber Refund-Claimable | ${st.subscriberClaimableUgnot} |`,
      `| Total Claimed (CEI) | ${st.totalClaimedUgnot} |`,
      `| Conservation Check | ${st.conservationDiscrepancy} discrepancy |`,
      '',
      '## Billing Plans',
      '',
    ];

    if (state.plans.length === 0) {
      lines.push('_No billing plans registered yet._', '');
    } else {
      lines.push(
        '| Plan | Merchant | Base Fee | Unit Price | Cycle / Grace | Max Units | Status | Settled |',
        '| --- | --- | ---: | ---: | --- | ---: | --- | ---: |',
      );
      for (const p of state.plans) {
        lines.push(
          `| #${p.id} ${p.name} | \`${shortAddr(p.merchant)}\` | ${p.baseFeeUgnot} | ${p.unitPriceUgnot} | ${p.cycleBlocks} / ${p.graceBlocks} blk | ${p.maxUsagePerCycle} | ${p.paused ? 'PAUSED' : 'ACTIVE'} | ${p.totalSettledUgnot} |`,
        );
      }
      lines.push('');
    }

    lines.push('## Subscription Rails', '');
    if (state.subscriptions.length === 0) {
      lines.push('_No subscriptions opened yet._');
    } else {
      lines.push(
        '| Sub | Plan | Subscriber | Status | Deposit | Cycle Bill / Cap | Cycle Window |',
        '| --- | --- | --- | --- | ---: | ---: | --- |',
      );
      for (const s of state.subscriptions) {
        const p = mustGetPlan(state, s.planId);
        const bill = p.baseFeeUgnot + s.cycleMeteredUgnot;
        lines.push(
          `| #${s.id} | #${s.planId} | \`${shortAddr(s.subscriber)}\` | ${s.status} | ${s.depositBalanceUgnot} | ${bill} / ${s.spendCapUgnot} | #${s.cycleStartHeight}..#${s.cycleEndHeight} |`,
        );
      }
    }
    return lines.join('\n');
  }

  if (clean === 'audit') {
    const lines = [
      '# SubRail — SHA-256 Hash-Chained Audit Ledger',
      '',
      `Latest Digest: \`${state.latestAuditDigest}\``,
      '',
      '| Seq | Block | Action | Plan/Sub | Actor | Amount | Note | Digest |',
      '| ---: | ---: | --- | --- | --- | ---: | --- | --- |',
    ];
    for (const a of state.audits) {
      lines.push(
        `| #${a.seq} | #${a.height} | ${a.action} | P#${a.planId}/S#${a.subId} | \`${shortAddr(a.actor)}\` | ${a.amountUgnot} | ${a.note} | \`${a.digest.slice(0, 12)}\` |`,
      );
    }
    return lines.join('\n');
  }

  if (clean === 'safety') {
    const rhs =
      st.activeDepositsUgnot +
      st.merchantClaimableUgnot +
      st.subscriberClaimableUgnot +
      st.totalClaimedUgnot;
    return [
      '# SubRail — Conservation & Safety Invariants',
      '',
      '1. **Strict Global Conservation:** `TotalDeposited == ActiveDeposits + MerchantClaimable + SubscriberClaimable + TotalClaimed`',
      `   - Live LHS: \`${st.totalDepositedUgnot} ugnot\` | Live RHS: \`${rhs} ugnot\` | Discrepancy: \`${st.conservationDiscrepancy} ugnot\``,
      '2. **Zero-Dust Block Proration:** `earnedBase = mulDiv(baseFee, elapsedBlocks, cycleBlocks)` and `unearnedBase = baseFee - earnedBase` guarantees `earnedBase + unearnedBase == baseFee` for every integer block ratio.',
      '3. **Hard Subscriber Spend Cap:** `baseFee + cycleMeteredUgnot <= spendCapUgnot` enforced on every merchant `ReportUsage` call.',
      '4. **Grace Window & Auto-Churn:** Underfunded cycles enter `GRACE` for `graceBlocks` before deterministic auto-churn releases collateral with zero trapped funds.',
      '5. **CEI Pull-Claim Ledger:** `Claim()` zeroes claimable ledger state before calling `banker.SendCoins`, and stays live even when plans are paused.',
    ].join('\n');
  }

  if (clean.startsWith('plan/')) {
    const id = Number(clean.slice(5));
    const p = state.plans.find((plan) => plan.id === id);
    if (!p) return `# SubRail — Plan #${clean.slice(5)} Not Found`;
    return [
      `# SubRail Plan #${p.id} — ${p.name}`,
      '',
      `- Merchant: \`${p.merchant}\``,
      `- Status: \`${p.paused ? 'PAUSED' : 'ACTIVE'}\``,
      `- Base Fee: \`${p.baseFeeUgnot} ugnot\` | Unit Price: \`${p.unitPriceUgnot} ugnot\` | Max Usage/Cycle: \`${p.maxUsagePerCycle}\``,
      `- Cycle Length: \`${p.cycleBlocks} blocks\` | Grace Window: \`${p.graceBlocks} blocks\``,
      `- Active Subscribers: \`${p.activeSubscriberCount}\` (Total: \`${p.totalSubscriberCount}\`) | Settled Revenue: \`${p.totalSettledUgnot} ugnot\``,
    ].join('\n');
  }

  if (clean.startsWith('sub/')) {
    const id = Number(clean.slice(4));
    const s = state.subscriptions.find((sub) => sub.id === id);
    if (!s) return `# SubRail — Subscription #${clean.slice(4)} Not Found`;
    const p = mustGetPlan(state, s.planId);
    const pr = previewProration(state, s.id);
    const lines = [
      `# SubRail Subscription #${s.id} (Plan #${p.id} — ${p.name})`,
      '',
      `- Subscriber: \`${s.subscriber}\` | Merchant: \`${s.merchant}\``,
      `- Status: \`${s.status}\` | Cycle: \`#${s.cycleIndex}\` (\`#${s.cycleStartHeight}\` .. \`#${s.cycleEndHeight}\`) | Current Block: \`#${state.blockHeight}\``,
      `- Prepaid Deposit: \`${s.depositBalanceUgnot} ugnot\` | Spend Cap: \`${s.spendCapUgnot} ugnot\` | Cycle Metered: \`${s.cycleMeteredUgnot} ugnot\` (\`${s.cycleUsageUnits} / ${p.maxUsagePerCycle}\` units)`,
    ];
    if (s.status === 'GRACE') {
      lines.push(`- Grace Window Active: deadline block \`#${s.graceDeadlineHeight}\``);
    }
    lines.push(
      '',
      '## Live Mid-Cycle Proration Preview',
      '',
      `- Earned Base: \`${pr.earnedBaseUgnot} ugnot\` | Unearned Base Refund: \`${pr.unearnedBaseUgnot} ugnot\` | Metered: \`${pr.meteredUgnot} ugnot\``,
      `- Cancel Now Split -> Merchant: \`${pr.merchantPayoutUgnot} ugnot\` | Subscriber Refund: \`${pr.subscriberRefundUgnot} ugnot\` (\`${pr.prorationDiscrepancy} ugnot discrepancy\`)`,
    );
    return lines.join('\n');
  }

  return '# SubRail — Unknown Route\n\nValid routes: `/`, `plan/<id>`, `sub/<id>`, `audit`, `safety`.';
}

export function createSeededState(): SubRailState {
  const m1 = DEMO_ACTORS[0].address;
  const m2 = DEMO_ACTORS[1].address;
  const s1 = DEMO_ACTORS[2].address;
  const s2 = DEMO_ACTORS[3].address;
  const keeper = DEMO_ACTORS[4].address;

  let st = createInitialState(14200);

  // Plan 1: RPC Archive Pro
  const p1 = createPlan(st, m1, {
    merchant: m1,
    name: 'Gno RPC Archive Pro',
    baseFeeUgnot: 500_000,
    unitPriceUgnot: 2_000,
    cycleBlocks: 60,
    graceBlocks: 20,
    maxUsagePerCycle: 200,
  });
  st = p1.state;

  // Plan 2: Indexer Telemetry Stream
  const p2 = createPlan(st, m2, {
    merchant: m2,
    name: 'Indexer Telemetry Feed',
    baseFeeUgnot: 400_000,
    unitPriceUgnot: 5_000,
    cycleBlocks: 50,
    graceBlocks: 15,
    maxUsagePerCycle: 120,
  });
  st = p2.state;

  // Plan 3: Validator Sentinel Enterprise
  const p3 = createPlan(st, m1, {
    merchant: m1,
    name: 'Validator Sentinel Enterprise',
    baseFeeUgnot: 1_000_000,
    unitPriceUgnot: 2_500,
    cycleBlocks: 60,
    graceBlocks: 15,
    maxUsagePerCycle: 200,
  });
  st = p3.state;

  // Sub #3 starts first so it completes 1 full settled cycle before current block height
  const sub3Init = subscribe(st, s2, p3.planId, 1_250_000, 2_675_000);
  st = sub3Init.state;
  st = reportUsage(st, m1, sub3Init.subId, 30, 'Sentinel uptime checks batch #1').state;

  // Advance 60 blocks and settle Sub #3 Cycle 1 -> merchant claimable = 1,075,000 ugnot
  st = advanceBlocks(st, 60);
  st = settleCycle(st, keeper, sub3Init.subId).state;

  // Now open Sub #1 (RPC Pro — active mid-cycle rail for live metering & proration)
  const sub1Init = subscribe(st, s1, p1.planId, 750_000, 1_250_000);
  st = sub1Init.state;
  st = reportUsage(st, m1, sub1Init.subId, 45, 'Archive node GraphQL trace burst').state;

  // Open Sub #2 (Indexer Feed — low deposit near cycle boundary for grace window demo)
  const sub2Init = subscribe(st, s1, p2.planId, 700_000, 460_000);
  st = sub2Init.state;
  st = reportUsage(st, m2, sub2Init.subId, 32, 'Real-time tx event firehose').state;

  // Advance 22 blocks so Sub #1 is 22/60 into Cycle #1 and Sub #2 is 22/50 into Cycle #1
  st = advanceBlocks(st, 22);

  return st;
}

export function runAdversarialSafetySuite(): AdversarialCheckResult[] {
  const m1 = DEMO_ACTORS[0].address;
  const s1 = DEMO_ACTORS[2].address;
  const keeper = DEMO_ACTORS[4].address;
  const outsider = DEMO_ACTORS[5].address;

  const results: AdversarialCheckResult[] = [];

  // Vector 1: Merchant usage over-billing beyond subscriber spendCapUgnot
  {
    let st = createInitialState(1000);
    const { state: sP, planId } = createPlan(st, m1, {
      merchant: m1,
      name: 'Cap Guard Plan',
      baseFeeUgnot: 500_000,
      unitPriceUgnot: 5_000,
      cycleBlocks: 60,
      graceBlocks: 15,
      maxUsagePerCycle: 200,
    });
    st = sP;
    const { state: sS, subId } = subscribe(st, s1, planId, 600_000, 1_000_000);
    st = sS;
    let outcome = 'Unexpectedly succeeded';
    let passed = false;
    try {
      reportUsage(st, m1, subId, 25, 'Attempted 625k bill over 600k cap');
    } catch (err) {
      outcome = err instanceof Error ? err.message : String(err);
      passed = outcome.includes('exceeds subscriber spendCapUgnot');
    }
    results.push({
      id: 'vec-spend-cap',
      title: 'Subscriber Hard Spend-Cap Breach',
      vector: 'Merchant reports 25 units (625,000 ugnot) against 600,000 ugnot subscriber cap',
      expectedGuard: 'Reject with spendCapUgnot enforcement panic',
      actualOutcome: outcome,
      passed,
    });
  }

  // Vector 2: Non-merchant unauthorized usage metering injection
  {
    let st = createInitialState(1000);
    const { state: sP, planId } = createPlan(st, m1, {
      merchant: m1,
      name: 'Auth Guard Plan',
      baseFeeUgnot: 400_000,
      unitPriceUgnot: 2_000,
      cycleBlocks: 40,
      graceBlocks: 10,
      maxUsagePerCycle: 100,
    });
    st = sP;
    const { state: sS, subId } = subscribe(st, s1, planId, 550_000, 800_000);
    st = sS;
    let outcome = 'Unexpectedly succeeded';
    let passed = false;
    try {
      reportUsage(st, outsider, subId, 10, 'Spoofed usage receipt');
    } catch (err) {
      outcome = err instanceof Error ? err.message : String(err);
      passed = outcome.includes('only plan merchant can report usage');
    }
    results.push({
      id: 'vec-unauth-usage',
      title: 'Unauthorized Metered Usage Injection',
      vector: 'External EOA calls ReportUsage on active subscription',
      expectedGuard: 'Reject with merchant-only authorization panic',
      actualOutcome: outcome,
      passed,
    });
  }

  // Vector 3: Non-divisible prime-block mid-cycle proration dust check
  {
    let st = createInitialState(1000);
    const { state: sP, planId } = createPlan(st, m1, {
      merchant: m1,
      name: 'Prime Proration Plan',
      baseFeeUgnot: 1_000_000,
      unitPriceUgnot: 1_000,
      cycleBlocks: 59,
      graceBlocks: 10,
      maxUsagePerCycle: 100,
    });
    st = sP;
    const { state: sS, subId } = subscribe(st, s1, planId, 1_100_000, 1_333_333);
    st = sS;
    st = advanceBlocks(st, 17);
    const pr = previewProration(st, subId);
    const cancelled = cancelMidCycle(st, s1, subId);
    const stats = getStats(cancelled.state);
    const passed =
      pr.earnedBaseUgnot + pr.unearnedBaseUgnot === 1_000_000 &&
      cancelled.merchantPayoutUgnot + cancelled.subscriberRefundUgnot === 1_333_333 &&
      stats.conservationDiscrepancy === 0;
    results.push({
      id: 'vec-zero-dust',
      title: 'Prime-Ratio Mid-Cycle Proration Dust Test',
      vector: 'Cancel 1,000,000 ugnot base fee at 17/59 blocks with 1,333,333 ugnot deposit',
      expectedGuard: 'earnedBase + unearnedBase == baseFee and 0 ugnot global discrepancy',
      actualOutcome: `earned=${pr.earnedBaseUgnot}, unearned=${pr.unearnedBaseUgnot}, refund=${cancelled.subscriberRefundUgnot}, disc=${stats.conservationDiscrepancy}`,
      passed,
    });
  }

  // Vector 4: Usage metering attempted during GRACE delinquency window
  {
    let st = createInitialState(1000);
    const { state: sP, planId } = createPlan(st, m1, {
      merchant: m1,
      name: 'Grace Freeze Plan',
      baseFeeUgnot: 500_000,
      unitPriceUgnot: 10_000,
      cycleBlocks: 30,
      graceBlocks: 10,
      maxUsagePerCycle: 50,
    });
    st = sP;
    const { state: sS, subId } = subscribe(st, s1, planId, 750_000, 520_000);
    st = sS;
    st = reportUsage(st, m1, subId, 15, 'Cycle surge').state;
    st = advanceBlocks(st, 30);
    st = settleCycle(st, keeper, subId).state;
    let outcome = 'Unexpectedly succeeded';
    let passed = false;
    try {
      reportUsage(st, m1, subId, 1, 'Metering during grace');
    } catch (err) {
      outcome = err instanceof Error ? err.message : String(err);
      passed = outcome.includes('usage can only be reported on ACTIVE subscriptions');
    }
    results.push({
      id: 'vec-grace-meter',
      title: 'Usage Metering Blocked in GRACE Window',
      vector: 'Merchant attempts ReportUsage after underfunded rail enters GRACE',
      expectedGuard: 'Reject usage metering while subscription status is GRACE',
      actualOutcome: outcome,
      passed,
    });
  }

  // Vector 5: Late TopUp after grace window expires (must churn instead of trapping funds)
  {
    let st = createInitialState(1000);
    const { state: sP, planId } = createPlan(st, m1, {
      merchant: m1,
      name: 'Grace Deadline Plan',
      baseFeeUgnot: 500_000,
      unitPriceUgnot: 10_000,
      cycleBlocks: 30,
      graceBlocks: 10,
      maxUsagePerCycle: 50,
    });
    st = sP;
    const { state: sS, subId } = subscribe(st, s1, planId, 750_000, 520_000);
    st = sS;
    st = reportUsage(st, m1, subId, 10, 'Cycle usage').state;
    st = advanceBlocks(st, 30);
    st = settleCycle(st, keeper, subId).state;
    st = advanceBlocks(st, 11);
    let outcome = 'Unexpectedly succeeded';
    let passed = false;
    try {
      topUp(st, s1, subId, 200_000);
    } catch (err) {
      outcome = err instanceof Error ? err.message : String(err);
      passed = outcome.includes('grace window expired');
    }
    results.push({
      id: 'vec-late-topup',
      title: 'Expired Grace Top-Up Trap Prevention',
      vector: 'Subscriber attempts TopUp 1 block after graceDeadlineHeight',
      expectedGuard: 'Reject late TopUp so collateral cannot get trapped before churn',
      actualOutcome: outcome,
      passed,
    });
  }

  // Vector 6: CEI Pull-Claim double-withdrawal replay & paused-plan withdrawal safety
  {
    let st = createInitialState(1000);
    const { state: sP, planId } = createPlan(st, m1, {
      merchant: m1,
      name: 'CEI Replay Guard Plan',
      baseFeeUgnot: 600_000,
      unitPriceUgnot: 0,
      cycleBlocks: 60,
      graceBlocks: 10,
      maxUsagePerCycle: 0,
    });
    st = sP;
    const { state: sS, subId } = subscribe(st, s1, planId, 600_000, 600_000);
    st = sS;
    st = pausePlan(st, m1, planId, true);
    st = advanceBlocks(st, 20);
    st = cancelMidCycle(st, s1, subId).state;
    const firstClaim = claim(st, s1);
    let outcome = 'Unexpectedly succeeded';
    let passed = false;
    try {
      claim(firstClaim.state, s1);
    } catch (err) {
      outcome = err instanceof Error ? err.message : String(err);
      passed =
        firstClaim.claimedUgnot === 400_000 &&
        outcome.includes('no claimable ugnot available for caller');
    }
    results.push({
      id: 'vec-cei-replay',
      title: 'CEI Pull-Claim Replay & Paused-Plan Liveness',
      vector: 'Subscriber claims 400,000 ugnot refund while plan is paused, then replays Claim()',
      expectedGuard: 'First Claim succeeds during pause; replay panics with zero claimable',
      actualOutcome: `first=${firstClaim.claimedUgnot} ugnot; replay -> ${outcome}`,
      passed,
    });
  }

  return results;
}

export function buildGnokeyCommands(
  state: SubRailState,
  selectedPlanId: number,
  selectedSubId: number,
): GnokeyCommandBlock[] {
  const plan = state.plans.find((p) => p.id === selectedPlanId) ?? state.plans[0];
  const sub = state.subscriptions.find((s) => s.id === selectedSubId) ?? state.subscriptions[0];
  const pId = plan?.id ?? 1;
  const sId = sub?.id ?? 1;

  return [
    {
      id: 'addpkg',
      title: 'Deploy SubRail Realm (onyx-1)',
      description: 'Publish realm/subrail package under your tavern-builder namespace.',
      command: [
        'gnokey maketx addpkg `',
        `  -pkgpath "${REALM_PATH}" \``,
        '  -pkgdir ".\\realm\\subrail" `',
        '  -max-deposit "50000000ugnot" `',
        '  -gas-fee 100000ugnot -gas-wanted 8000000 `',
        `  -chainid "${CHAIN_ID}" -remote "${RPC_ENDPOINT}" \``,
        `  ${KEY_ALIAS}`,
      ].join('\n'),
    },
    {
      id: 'create-plan',
      title: 'CreatePlan (Base + Metered + Grace)',
      description: 'Register a billing plan with hard per-cycle usage ceiling and grace window.',
      command: [
        'gnokey maketx call `',
        `  -pkgpath "${REALM_PATH}" \``,
        '  -func "CreatePlan" `',
        `  -args "${DEPLOYER_ADDRESS}" \``,
        `  -args "${plan?.name ?? 'Gno RPC Archive Pro'}" \``,
        `  -args "${plan?.baseFeeUgnot ?? 500000}" \``,
        `  -args "${plan?.unitPriceUgnot ?? 2000}" \``,
        `  -args "${plan?.cycleBlocks ?? 60}" \``,
        `  -args "${plan?.graceBlocks ?? 20}" \``,
        `  -args "${plan?.maxUsagePerCycle ?? 200}" \``,
        '  -gas-fee 100000ugnot -gas-wanted 6000000 `',
        `  -chainid "${CHAIN_ID}" -remote "${RPC_ENDPOINT}" \``,
        `  ${KEY_ALIAS}`,
      ].join('\n'),
    },
    {
      id: 'subscribe',
      title: `Subscribe to Plan #${pId} with Spend Cap`,
      description: 'Attach prepaid ugnot deposit and enforce an immutable per-cycle spend cap.',
      command: [
        'gnokey maketx call `',
        `  -pkgpath "${REALM_PATH}" \``,
        '  -func "Subscribe" `',
        `  -args "${pId}" \``,
        `  -args "${sub?.spendCapUgnot ?? 750000}" \``,
        '  -send "1250000ugnot" `',
        '  -gas-fee 100000ugnot -gas-wanted 5000000 `',
        `  -chainid "${CHAIN_ID}" -remote "${RPC_ENDPOINT}" \``,
        `  ${KEY_ALIAS}`,
      ].join('\n'),
    },
    {
      id: 'report-usage',
      title: `ReportUsage on Sub #${sId}`,
      description: 'Merchant posts signed usage units validated against maxUsagePerCycle & spendCap.',
      command: [
        'gnokey maketx call `',
        `  -pkgpath "${REALM_PATH}" \``,
        '  -func "ReportUsage" `',
        `  -args "${sId}" \``,
        '  -args "25" `',
        '  -args "Archive RPC trace batch" `',
        '  -gas-fee 100000ugnot -gas-wanted 5000000 `',
        `  -chainid "${CHAIN_ID}" -remote "${RPC_ENDPOINT}" \``,
        `  ${KEY_ALIAS}`,
      ].join('\n'),
    },
    {
      id: 'settle-cancel-claim',
      title: `SettleCycle / CancelMidCycle / Claim (#${sId})`,
      description: 'Settle elapsed cycles, execute zero-dust mid-cycle cancellation, or pull-claim.',
      command: [
        `# Settle completed cycle (or enter GRACE / auto-churn)`,
        'gnokey maketx call `',
        `  -pkgpath "${REALM_PATH}" -func "SettleCycle" -args "${sId}" \``,
        `  -gas-fee 100000ugnot -gas-wanted 5000000 -chainid "${CHAIN_ID}" -remote "${RPC_ENDPOINT}" ${KEY_ALIAS}`,
        '',
        `# Mid-cycle prorated cancel (exact integer zero-dust refund)`,
        'gnokey maketx call `',
        `  -pkgpath "${REALM_PATH}" -func "CancelMidCycle" -args "${sId}" \``,
        `  -gas-fee 100000ugnot -gas-wanted 5000000 -chainid "${CHAIN_ID}" -remote "${RPC_ENDPOINT}" ${KEY_ALIAS}`,
        '',
        `# CEI pull-claim withdrawal (merchant revenue & subscriber refunds)`,
        'gnokey maketx call `',
        `  -pkgpath "${REALM_PATH}" -func "Claim" \``,
        `  -gas-fee 100000ugnot -gas-wanted 5000000 -chainid "${CHAIN_ID}" -remote "${RPC_ENDPOINT}" ${KEY_ALIAS}`,
      ].join('\n'),
    },
    {
      id: 'qrender',
      title: `Query Gnoweb Render("sub/${sId}")`,
      description: 'Read deterministic on-chain billing markdown & conservation ledger directly.',
      command: [
        'gnokey query vm/qrender `',
        `  -data "${REALM_PATH}:sub/${sId}" \``,
        `  -remote "${RPC_ENDPOINT}"`,
      ].join('\n'),
    },
  ];
}
