import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  PlusSquare,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Wallet,
} from 'lucide-react';
import type { CreatePlanInput, SubRailState } from './engine/subRailEngine';
import {
  DEMO_ACTORS,
  REALM_PATH,
  advanceBlocks,
  cancelMidCycle,
  claim,
  createPlan,
  createSeededState,
  formatGnotEquivalent,
  formatUgnot,
  getStats,
  pausePlan,
  previewProration,
  reportUsage,
  settleCycle,
  shortAddr,
  subscribe,
  topUp,
} from './engine/subRailEngine';
import { BillingCycleGauge } from './components/BillingCycleGauge';
import { OperationsDeck } from './components/OperationsDeck';
import { SettlementLedgerPanel } from './components/SettlementLedgerPanel';
import { GnowebRenderPanel } from './components/GnowebRenderPanel';
import { SafetyAndCliPanel } from './components/SafetyAndCliPanel';
import { CreateAndSubscribePanel } from './components/CreateAndSubscribePanel';

type ActiveTab = 'rails' | 'plans' | 'settlement' | 'gnoweb' | 'safety' | 'cli';

interface NoticeState {
  tone: 'ok' | 'warn' | 'err';
  text: string;
}

const KEEPER_ADDR = DEMO_ACTORS[4].address;

export default function App() {
  const [state, setState] = useState<SubRailState>(() => createSeededState());
  const [activeTab, setActiveTab] = useState<ActiveTab>('rails');
  const [selectedSubId, setSelectedSubId] = useState<number>(2);
  const [notice, setNotice] = useState<NoticeState>({
    tone: 'ok',
    text: 'Loaded SubRail onyx-1 ledger with 3 billing plans, 3 active rails, and 0 ugnot conservation discrepancy',
  });

  const stats = useMemo(() => getStats(state), [state]);

  const selectedSub = useMemo(
    () =>
      state.subscriptions.find((s) => s.id === selectedSubId) ??
      state.subscriptions[0] ??
      null,
    [state.subscriptions, selectedSubId],
  );

  const selectedPlan = useMemo(
    () =>
      selectedSub
        ? state.plans.find((p) => p.id === selectedSub.planId) ?? state.plans[0] ?? null
        : state.plans[0] ?? null,
    [state.plans, selectedSub],
  );

  const proration = useMemo(
    () => (selectedSub ? previewProration(state, selectedSub.id) : null),
    [state, selectedSub],
  );

  const runAction = (fn: () => { next: SubRailState; msg: string; tone?: NoticeState['tone'] }) => {
    try {
      const res = fn();
      setState(res.next);
      setNotice({ tone: res.tone ?? 'ok', text: res.msg });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setNotice({ tone: 'err', text: message });
    }
  };

  const handleReportUsage = (units: number, memo: string) => {
    if (!selectedSub || !selectedPlan) return;
    runAction(() => {
      const res = reportUsage(state, selectedPlan.merchant, selectedSub.id, units, memo);
      return {
        next: res.state,
        msg: `Reported +${units} units on Sub #${selectedSub.id} · projected cycle bill ${formatUgnot(res.projectedBillUgnot)}`,
      };
    });
  };

  const handleTopUp = (amountUgnot: number) => {
    if (!selectedSub) return;
    runAction(() => {
      const res = topUp(state, selectedSub.subscriber, selectedSub.id, amountUgnot);
      return {
        next: res.state,
        msg: `Topped up Sub #${selectedSub.id} by ${formatUgnot(amountUgnot)} · new deposit ${formatUgnot(res.newBalanceUgnot)}`,
      };
    });
  };

  const handleAdvanceBlocks = (blocks: number) => {
    runAction(() => {
      const next = advanceBlocks(state, blocks);
      return {
        next,
        msg: `Advanced chain height by +${blocks} blocks to #${next.blockHeight}`,
      };
    });
  };

  const handleSettleCycle = () => {
    if (!selectedSub) return;
    runAction(() => {
      const res = settleCycle(state, KEEPER_ADDR, selectedSub.id);
      const tone: NoticeState['tone'] =
        res.outcome === 'GRACE' ? 'warn' : res.outcome === 'CHURNED' ? 'err' : 'ok';
      return {
        next: res.state,
        tone,
        msg: `SettleCycle(Sub #${selectedSub.id}) -> ${res.outcome} at block #${res.state.blockHeight}`,
      };
    });
  };

  const handleCancelMidCycle = () => {
    if (!selectedSub) return;
    runAction(() => {
      const res = cancelMidCycle(state, selectedSub.subscriber, selectedSub.id);
      return {
        next: res.state,
        msg: `Cancelled Sub #${selectedSub.id} mid-cycle · merchant ${formatUgnot(res.merchantPayoutUgnot)}, subscriber refund ${formatUgnot(res.subscriberRefundUgnot)} (0 dust)`,
      };
    });
  };

  const handleTogglePausePlan = () => {
    if (!selectedPlan) return;
    runAction(() => {
      const nextPaused = !selectedPlan.paused;
      const next = pausePlan(state, selectedPlan.merchant, selectedPlan.id, nextPaused);
      return {
        next,
        tone: nextPaused ? 'warn' : 'ok',
        msg: `Plan #${selectedPlan.id} (${selectedPlan.name}) ${nextPaused ? 'paused for new signups' : 'resumed for new signups'}`,
      };
    });
  };

  const handleClaim = (addr: string) => {
    runAction(() => {
      const res = claim(state, addr);
      return {
        next: res.state,
        msg: `CEI Claim() transferred ${formatUgnot(res.claimedUgnot)} to ${shortAddr(addr)}`,
      };
    });
  };

  const handleCreatePlan = (caller: string, input: CreatePlanInput) => {
    runAction(() => {
      const res = createPlan(state, caller, input);
      return {
        next: res.state,
        msg: `Registered Plan #${res.planId} (${input.name}) with ${input.cycleBlocks}-block cycle and ${input.graceBlocks}-block grace window`,
      };
    });
  };

  const handleSubscribe = (
    caller: string,
    planId: number,
    spendCapUgnot: number,
    depositUgnot: number,
  ) => {
    runAction(() => {
      const res = subscribe(state, caller, planId, spendCapUgnot, depositUgnot);
      setSelectedSubId(res.subId);
      setActiveTab('rails');
      return {
        next: res.state,
        msg: `Opened Sub #${res.subId} on Plan #${planId} with ${formatUgnot(depositUgnot)} prepaid deposit and ${formatUgnot(spendCapUgnot)} spend cap`,
      };
    });
  };

  const handleReset = () => {
    const fresh = createSeededState();
    setState(fresh);
    setSelectedSubId(2);
    setActiveTab('rails');
    setNotice({
      tone: 'ok',
      text: 'Reset SubRail workbench to seeded onyx-1 billing snapshot',
    });
  };

  const pendingClaimTotal = stats.merchantClaimableUgnot + stats.subscriberClaimableUgnot;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <span className="brand-mark" aria-hidden="true">
              <Layers size={16} strokeWidth={1.5} />
            </span>
            <div className="brand-text">
              <h1 className="brand-name" style={{ margin: 0 }}>
                SubRail
              </h1>
              <span className="brand-subtitle">
                Recurring subscription &amp; usage-metered pull-billing vault on Gno.land
              </span>
            </div>
          </div>

          <div className="tick-strip" aria-label="Live chain and conservation telemetry">
            <span className="tick-cell mono" data-testid="block-height-badge">
              <span className="tick-dot tick-dot--accent" aria-hidden="true" />
              {state.chainId} · #{state.blockHeight}
            </span>
            <span className="tick-cell tick-cell--conserved mono" data-testid="conservation-badge">
              <span className="tick-dot" aria-hidden="true" />
              {stats.conservationDiscrepancy} ugnot discrepancy
            </span>
            <button
              type="button"
              className="btn btn--sm"
              onClick={handleReset}
              data-testid="reset-demo-btn"
            >
              <RotateCcw size={14} strokeWidth={1.5} />
              Reset
            </button>
          </div>
        </div>
      </header>

      <main className="workspace-main">
        {/* Navigation & Quick Height Stepper */}
        <div className="nav-row">
          <nav className="tab-bar" aria-label="Workbench views">
            <button
              type="button"
              className={`tab-btn ${activeTab === 'rails' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('rails')}
              data-testid="tab-rails"
            >
              <Layers size={15} strokeWidth={1.5} />
              Billing rails
              <span className="tab-count">{state.subscriptions.length}</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'plans' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('plans')}
              data-testid="tab-plans"
            >
              <PlusSquare size={15} strokeWidth={1.5} />
              Plans &amp; signups
              <span className="tab-count">{state.plans.length}</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'settlement' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('settlement')}
              data-testid="tab-settlement"
            >
              <Wallet size={15} strokeWidth={1.5} />
              Settlement ledger
              <span className="tab-count">{pendingClaimTotal > 0 ? 'Pending' : 'Clear'}</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'gnoweb' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('gnoweb')}
              data-testid="tab-gnoweb"
            >
              <FileText size={15} strokeWidth={1.5} />
              Gnoweb Render
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'safety' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('safety')}
              data-testid="tab-safety"
            >
              <ShieldCheck size={15} strokeWidth={1.5} />
              Safety lab
              <span className="tab-count">6/6</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'cli' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('cli')}
              data-testid="tab-cli"
            >
              <Terminal size={15} strokeWidth={1.5} />
              CLI deploy
            </button>
          </nav>

          <div className="chain-controls">
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => handleAdvanceBlocks(5)}
              data-testid="topbar-advance-5"
            >
              <Clock size={14} strokeWidth={1.5} />
              +5 blocks
            </button>
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => handleAdvanceBlocks(28)}
              data-testid="topbar-advance-28"
            >
              +28 blocks
            </button>
          </div>
        </div>

        {/* Live Feedback Strip */}
        <div
          className={`notice-bar notice-bar--${notice.tone}`}
          role="status"
          aria-live="polite"
          data-testid="notice-bar"
        >
          <div className="notice-main">
            {notice.tone === 'ok' ? (
              <CheckCircle2 size={16} strokeWidth={1.5} />
            ) : (
              <AlertTriangle size={16} strokeWidth={1.5} />
            )}
            <span>{notice.text}</span>
          </div>
          <span className="mono" style={{ fontSize: '11.5px', opacity: 0.85 }}>
            {state.audits.length} audit entries
          </span>
        </div>

        {/* Top 4 Accounting Stat Cards */}
        <section className="stat-grid" aria-label="Vault accounting summary">
          <div className="stat-card">
            <span className="stat-label">Active prepaid deposits</span>
            <span className="stat-value stat-value--accent">
              {stats.activeDepositsUgnot.toLocaleString('en-US')}
            </span>
            <span className="stat-meta mono">
              {formatGnotEquivalent(stats.activeDepositsUgnot)} · {stats.activeSubscriptionCount}{' '}
              active / {stats.graceSubscriptionCount} grace
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">Merchant pull-claimable</span>
            <span className="stat-value stat-value--sage">
              {stats.merchantClaimableUgnot.toLocaleString('en-US')}
            </span>
            <span className="stat-meta mono">
              {formatGnotEquivalent(stats.merchantClaimableUgnot)} awaiting Claim()
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">Subscriber refund-claimable</span>
            <span className="stat-value">
              {stats.subscriberClaimableUgnot.toLocaleString('en-US')}
            </span>
            <span className="stat-meta mono">
              {stats.cancelledCount} prorated cancels · {stats.churnedCount} churned
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">Cumulative deposited / claimed</span>
            <span className="stat-value">
              {stats.totalDepositedUgnot.toLocaleString('en-US')}
            </span>
            <span className="stat-meta mono">
              {stats.totalClaimedUgnot.toLocaleString('en-US')} withdrawn · 0 dust
            </span>
          </div>
        </section>

        {/* Tab Content */}
        {activeTab === 'rails' && selectedSub && selectedPlan && proration && (
          <div className="workbench-grid">
            {/* Left Rail Directory */}
            <aside className="sheet" aria-label="Subscription rails directory">
              <div className="sheet-header">
                <div>
                  <h2 className="sheet-title">Subscription rails</h2>
                  <p className="sheet-subtitle">Select a rail to inspect cycle &amp; proration</p>
                </div>
              </div>
              <div className="rail-list">
                {state.subscriptions.map((sub) => {
                  const plan = state.plans.find((p) => p.id === sub.planId);
                  const bill = (plan?.baseFeeUgnot ?? 0) + sub.cycleMeteredUgnot;
                  const underfunded =
                    (sub.status === 'ACTIVE' || sub.status === 'GRACE') &&
                    sub.depositBalanceUgnot < bill;
                  const statusClass = sub.status.toLowerCase();
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      className={`rail-item rail-item--${statusClass} ${
                        sub.id === selectedSub.id ? 'rail-item--selected' : ''
                      }`}
                      onClick={() => setSelectedSubId(sub.id)}
                      data-testid={`select-sub-${sub.id}`}
                    >
                      <div className="rail-item-top">
                        <span className="rail-item-title">
                          Sub #{sub.id} · {plan?.name ?? `Plan #${sub.planId}`}
                        </span>
                        <span className={`status-tag status-tag--${sub.status}`}>{sub.status}</span>
                      </div>
                      <div className="rail-item-meta mono">
                        <span>Deposit {sub.depositBalanceUgnot.toLocaleString('en-US')}</span>
                        <span style={{ color: underfunded ? '#B45309' : '#4B5563' }}>
                          Bill {bill.toLocaleString('en-US')}/{sub.spendCapUgnot.toLocaleString('en-US')}
                        </span>
                      </div>
                      <div className="rail-item-meta">
                        <span className="mono" style={{ fontSize: '11px', color: '#6B7280' }}>
                          {shortAddr(sub.subscriber)}
                        </span>
                        <span className="mono" style={{ fontSize: '11px', color: '#6B7280' }}>
                          Cycle #{sub.cycleIndex} · End #{sub.cycleEndHeight}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Right Main Stage */}
            <div className="stage-stack">
              <BillingCycleGauge
                plan={selectedPlan}
                subscription={selectedSub}
                proration={proration}
                stats={stats}
                blockHeight={state.blockHeight}
              />

              <OperationsDeck
                plan={selectedPlan}
                subscription={selectedSub}
                proration={proration}
                blockHeight={state.blockHeight}
                onReportUsage={handleReportUsage}
                onTopUp={handleTopUp}
                onAdvanceBlocks={handleAdvanceBlocks}
                onSettleCycle={handleSettleCycle}
                onCancelMidCycle={handleCancelMidCycle}
                onTogglePausePlan={handleTogglePausePlan}
              />

              {/* Usage Receipts & Invoices Table */}
              <section className="sheet" aria-label="Metered receipts and settled invoices">
                <div className="sheet-header">
                  <div>
                    <h3 className="sheet-title">
                      Sub #{selectedSub.id} receipts &amp; cycle invoices
                    </h3>
                    <p className="sheet-subtitle">
                      Hash-chained usage logs and deterministic cycle settlements for this rail
                    </p>
                  </div>
                  <span className="mono" style={{ fontSize: '12px', color: '#6B7280' }}>
                    {selectedSub.usageReceipts.length} receipts · {selectedSub.invoices.length}{' '}
                    invoices
                  </span>
                </div>
                <div className="table-wrap">
                  <table className="ledger-table">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Cycle</th>
                        <th>Block</th>
                        <th>Detail</th>
                        <th className="td-right">Amount</th>
                        <th>Receipt digest</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedSub.invoices.map((inv, idx) => (
                        <tr key={`inv-${idx}`}>
                          <td>
                            <span
                              className={`status-tag ${
                                inv.outcome === 'CHURNED'
                                  ? 'status-tag--CHURNED'
                                  : 'status-tag--CANCELLED'
                              }`}
                            >
                              {inv.outcome}
                            </span>
                          </td>
                          <td className="mono">#{inv.cycleIndex}</td>
                          <td className="mono">#{inv.height}</td>
                          <td>
                            Base {inv.baseCharged.toLocaleString('en-US')} + Metered{' '}
                            {inv.meteredCharged.toLocaleString('en-US')}
                            {inv.refundToSub > 0
                              ? ` · Refund ${inv.refundToSub.toLocaleString('en-US')}`
                              : ''}
                          </td>
                          <td className="td-right mono">
                            {inv.totalToMerchant.toLocaleString('en-US')} ugnot
                          </td>
                          <td className="mono" style={{ fontSize: '11px', color: '#6B7280' }}>
                            {inv.invoiceDigest.slice(0, 12)}
                          </td>
                        </tr>
                      ))}
                      {selectedSub.usageReceipts.map((rec) => (
                        <tr key={`rec-${rec.seq}`}>
                          <td>
                            <span className="status-tag status-tag--ACTIVE">USAGE</span>
                          </td>
                          <td className="mono">#{rec.cycleIndex}</td>
                          <td className="mono">#{rec.height}</td>
                          <td>
                            +{rec.units} units · {rec.memo}
                          </td>
                          <td className="td-right mono">
                            {rec.costUgnot.toLocaleString('en-US')} ugnot
                          </td>
                          <td className="mono" style={{ fontSize: '11px', color: '#6B7280' }}>
                            {rec.receiptHash.slice(0, 12)}
                          </td>
                        </tr>
                      ))}
                      {selectedSub.invoices.length === 0 &&
                        selectedSub.usageReceipts.length === 0 && (
                          <tr>
                            <td colSpan={6} style={{ color: '#6B7280' }}>
                              No usage receipts or settled invoices recorded on this rail yet.
                            </td>
                          </tr>
                        )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        )}

        {activeTab === 'plans' && (
          <CreateAndSubscribePanel
            state={state}
            onCreatePlan={handleCreatePlan}
            onSubscribe={handleSubscribe}
          />
        )}

        {activeTab === 'settlement' && (
          <SettlementLedgerPanel state={state} onClaim={handleClaim} />
        )}

        {activeTab === 'gnoweb' && (
          <GnowebRenderPanel
            state={state}
            selectedPlanId={selectedPlan?.id ?? 1}
            selectedSubId={selectedSub?.id ?? 1}
          />
        )}

        {activeTab === 'safety' && (
          <SafetyAndCliPanel
            state={state}
            selectedPlanId={selectedPlan?.id ?? 1}
            selectedSubId={selectedSub?.id ?? 1}
            mode="safety"
          />
        )}

        {activeTab === 'cli' && (
          <SafetyAndCliPanel
            state={state}
            selectedPlanId={selectedPlan?.id ?? 1}
            selectedSubId={selectedSub?.id ?? 1}
            mode="cli"
          />
        )}
      </main>

      <footer className="app-footer">
        <div className="app-footer-inner">
          <span className="mono">{REALM_PATH}</span>
          <span>
            SubRail · Deterministic Gno v0.9 pull-billing ledger · Conservation invariant{' '}
            <span className="mono">
              {stats.totalDepositedUgnot.toLocaleString('en-US')} =={' '}
              {(
                stats.activeDepositsUgnot +
                stats.merchantClaimableUgnot +
                stats.subscriberClaimableUgnot +
                stats.totalClaimedUgnot
              ).toLocaleString('en-US')}{' '}
              ugnot
            </span>
          </span>
        </div>
      </footer>
    </div>
  );
}
