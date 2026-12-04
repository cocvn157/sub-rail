import { useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Clock,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  Scissors,
} from 'lucide-react';
import type {
  BillingPlan,
  ProrationPreview,
  Subscription,
} from '../engine/subRailEngine';
import { formatUgnot } from '../engine/subRailEngine';

interface OperationsDeckProps {
  plan: BillingPlan;
  subscription: Subscription;
  proration: ProrationPreview;
  blockHeight: number;
  onReportUsage: (units: number, memo: string) => void;
  onTopUp: (amountUgnot: number) => void;
  onAdvanceBlocks: (blocks: number) => void;
  onSettleCycle: () => void;
  onCancelMidCycle: () => void;
  onTogglePausePlan: () => void;
}

export function OperationsDeck({
  plan,
  subscription,
  proration,
  blockHeight,
  onReportUsage,
  onTopUp,
  onAdvanceBlocks,
  onSettleCycle,
  onCancelMidCycle,
  onTogglePausePlan,
}: OperationsDeckProps) {
  const [usageUnits, setUsageUnits] = useState('20');
  const [usageMemo, setUsageMemo] = useState('Archive RPC burst settlement');
  const [topUpAmount, setTopUpAmount] = useState('300000');

  const isOpen = subscription.status === 'ACTIVE' || subscription.status === 'GRACE';
  const isActive = subscription.status === 'ACTIVE';
  const projectedBill = plan.baseFeeUgnot + subscription.cycleMeteredUgnot;
  const shortfall = Math.max(0, projectedBill - subscription.depositBalanceUgnot);
  const blocksToCycleEnd = Math.max(0, subscription.cycleEndHeight - blockHeight);
  const graceDeadline =
    subscription.graceDeadlineHeight > 0
      ? subscription.graceDeadlineHeight
      : subscription.cycleEndHeight + plan.graceBlocks;
  const blocksPastGrace = Math.max(1, graceDeadline - blockHeight + 1);

  return (
    <section className="sheet" aria-label="Subscription rail operations deck">
      <div className="sheet-header">
        <div>
          <h3 className="sheet-title">Rail execution controls</h3>
          <p className="sheet-subtitle">
            Every action runs the exact Gno v0.9 validation rules and conservation assertions
          </p>
        </div>
        <button
          type="button"
          className="btn btn--sm"
          onClick={onTogglePausePlan}
          data-testid="toggle-pause-plan-btn"
        >
          {plan.paused ? <PlayCircle size={15} strokeWidth={1.5} /> : <PauseCircle size={15} strokeWidth={1.5} />}
          {plan.paused ? 'Resume plan' : 'Pause new signups'}
        </button>
      </div>

      <div className="sheet-body">
        <div className="ops-grid">
          {/* Card 1: Merchant Usage Metering */}
          <div className="op-card">
            <div className="op-card-head">
              <h4 className="op-card-title">Meter usage (merchant)</h4>
              <span className="mono" style={{ fontSize: '12px', color: '#6B7280' }}>
                {plan.unitPriceUgnot.toLocaleString('en-US')} ugnot/u
              </span>
            </div>
            <p className="op-card-desc">
              Enforces both plan ceiling ({plan.maxUsagePerCycle} units) and subscriber hard cap (
              {subscription.spendCapUgnot.toLocaleString('en-US')} ugnot).
            </p>
            <div className="field-row">
              <label className="field">
                <span className="field-label">Units</span>
                <input
                  type="number"
                  min={1}
                  className="input mono"
                  value={usageUnits}
                  onChange={(e) => setUsageUnits(e.target.value)}
                  disabled={!isActive || plan.unitPriceUgnot === 0}
                  data-testid="usage-units-input"
                />
              </label>
              <label className="field">
                <span className="field-label">Receipt memo</span>
                <input
                  type="text"
                  className="input"
                  value={usageMemo}
                  onChange={(e) => setUsageMemo(e.target.value)}
                  disabled={!isActive || plan.unitPriceUgnot === 0}
                  data-testid="usage-memo-input"
                />
              </label>
            </div>
            <div className="action-row">
              <button
                type="button"
                className="btn btn--primary"
                disabled={!isActive || plan.unitPriceUgnot === 0}
                onClick={() => onReportUsage(Number(usageUnits), usageMemo)}
                data-testid="report-usage-btn"
              >
                <Activity size={15} strokeWidth={1.5} />
                Report usage
              </button>
              <button
                type="button"
                className="btn btn--sm"
                disabled={!isActive || plan.unitPriceUgnot === 0}
                onClick={() => onReportUsage(15, 'Metered batch +15u')}
                data-testid="usage-preset-15-btn"
              >
                +15 u
              </button>
              <button
                type="button"
                className="btn btn--danger-outline btn--sm"
                disabled={!isActive || plan.unitPriceUgnot === 0}
                onClick={() => onReportUsage(150, 'Over-cap breach probe')}
                data-testid="usage-overcap-btn"
              >
                Test cap breach
              </button>
            </div>
          </div>

          {/* Card 2: Cycle Settlement & Grace Progression */}
          <div className="op-card">
            <div className="op-card-head">
              <h4 className="op-card-title">Cycle settlement &amp; grace window</h4>
              <span className="mono" style={{ fontSize: '12px', color: '#6B7280' }}>
                End #{subscription.cycleEndHeight}
              </span>
            </div>
            <p className="op-card-desc">
              Advance chain height to cycle boundary, trigger GRACE when underfunded, or finalize
              auto-churn past block #{graceDeadline}.
            </p>
            <div className="action-row">
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => onAdvanceBlocks(10)}
                data-testid="advance-10-btn"
              >
                <Clock size={14} strokeWidth={1.5} />
                +10 blk
              </button>
              <button
                type="button"
                className="btn btn--sm"
                disabled={!isOpen || blocksToCycleEnd === 0}
                onClick={() => onAdvanceBlocks(Math.max(1, blocksToCycleEnd))}
                data-testid="jump-cycle-end-btn"
              >
                Jump to cycle end ({blocksToCycleEnd} blk)
              </button>
              <button
                type="button"
                className="btn btn--amber-outline btn--sm"
                disabled={!isOpen}
                onClick={() => onAdvanceBlocks(blocksPastGrace)}
                data-testid="jump-past-grace-btn"
              >
                Past grace (+{blocksPastGrace} blk)
              </button>
            </div>
            <div className="action-row">
              <button
                type="button"
                className="btn btn--sage"
                disabled={!isOpen}
                onClick={onSettleCycle}
                data-testid="settle-cycle-btn"
              >
                <ArrowUpRight size={15} strokeWidth={1.5} />
                {subscription.status === 'GRACE' ? 'Settle / Recover grace' : 'SettleCycle'}
              </button>
            </div>
          </div>

          {/* Card 3: Prepaid Deposit Top-Up */}
          <div className="op-card">
            <div className="op-card-head">
              <h4 className="op-card-title">Prepaid deposit rail (TopUp)</h4>
              <span className="mono" style={{ fontSize: '12px', color: '#059669' }}>
                {formatUgnot(subscription.depositBalanceUgnot)}
              </span>
            </div>
            <p className="op-card-desc">
              Add prepaid collateral for future cycles or cover a grace-window shortfall before
              block #{graceDeadline}.
            </p>
            <div className="field-row">
              <label className="field">
                <span className="field-label">Deposit ugnot</span>
                <input
                  type="number"
                  min={1}
                  step={50000}
                  className="input mono"
                  value={topUpAmount}
                  onChange={(e) => setTopUpAmount(e.target.value)}
                  disabled={!isOpen}
                  data-testid="topup-amount-input"
                />
              </label>
              <div className="field" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={!isOpen}
                  onClick={() => onTopUp(Number(topUpAmount))}
                  data-testid="topup-submit-btn"
                >
                  <PlusCircle size={15} strokeWidth={1.5} />
                  Top up deposit
                </button>
              </div>
            </div>
            {shortfall > 0 && isOpen && (
              <div className="action-row">
                <button
                  type="button"
                  className="btn btn--amber-outline btn--sm"
                  onClick={() => onTopUp(shortfall + 100_000)}
                  data-testid="topup-cover-shortfall-btn"
                >
                  Cover shortfall + buffer ({(shortfall + 100_000).toLocaleString('en-US')} ugnot)
                </button>
              </div>
            )}
          </div>

          {/* Card 4: Mid-Cycle Prorated Cancellation */}
          <div className="op-card">
            <div className="op-card-head">
              <h4 className="op-card-title">Mid-cycle prorated cancel</h4>
              <span className="mono" style={{ fontSize: '12px', color: '#059669' }}>
                0 ugnot dust
              </span>
            </div>
            <p className="op-card-desc">
              Cancelling at block #{blockHeight} pays merchant{' '}
              <span className="mono">{proration.merchantPayoutUgnot.toLocaleString('en-US')}</span>{' '}
              ugnot and refunds subscriber{' '}
              <span className="mono">{proration.subscriberRefundUgnot.toLocaleString('en-US')}</span>{' '}
              ugnot to pull-claim.
            </p>
            <div className="action-row">
              <button
                type="button"
                className="btn btn--danger-outline"
                disabled={!isOpen}
                onClick={onCancelMidCycle}
                data-testid="cancel-mid-cycle-btn"
              >
                <Scissors size={15} strokeWidth={1.5} />
                CancelMidCycle &amp; split refund
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
