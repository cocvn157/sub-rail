import type {
  BillingPlan,
  ProrationPreview,
  Subscription,
  VaultStats,
} from '../engine/subRailEngine';
import { formatUgnot } from '../engine/subRailEngine';

interface BillingCycleGaugeProps {
  plan: BillingPlan;
  subscription: Subscription;
  proration: ProrationPreview;
  stats: VaultStats;
  blockHeight: number;
}

export function BillingCycleGauge({
  plan,
  subscription,
  proration,
  stats,
  blockHeight,
}: BillingCycleGaugeProps) {
  const trackLeft = 24;
  const trackWidth = 792;

  // --- Track 1: Cycle & Grace Timeline ---
  const totalWindowBlocks = Math.max(1, plan.cycleBlocks + plan.graceBlocks);
  const cycleWidth = Math.round((plan.cycleBlocks / totalWindowBlocks) * trackWidth);
  const graceWidth = trackWidth - cycleWidth;

  const rawElapsedFromStart = Math.max(0, blockHeight - subscription.cycleStartHeight);
  const clampedTimelineBlocks = Math.min(rawElapsedFromStart, totalWindowBlocks);
  const cursorX = trackLeft + Math.round((clampedTimelineBlocks / totalWindowBlocks) * trackWidth);
  const elapsedBarWidth = Math.min(
    cycleWidth,
    Math.round((proration.elapsedBlocks / totalWindowBlocks) * trackWidth),
  );
  const graceElapsedBlocks = Math.max(0, Math.min(plan.graceBlocks, rawElapsedFromStart - plan.cycleBlocks));
  const graceElapsedWidth = Math.round((graceElapsedBlocks / totalWindowBlocks) * trackWidth);

  const cycleEndX = trackLeft + cycleWidth;
  const graceEndX = trackLeft + trackWidth;

  // --- Track 2: Spend Cap & Deposit Coverage ---
  const projectedBill = plan.baseFeeUgnot + subscription.cycleMeteredUgnot;
  const spendScaleMax = Math.max(
    1,
    subscription.spendCapUgnot,
    subscription.depositBalanceUgnot,
    projectedBill,
  );
  const baseWidth = Math.round((plan.baseFeeUgnot / spendScaleMax) * trackWidth);
  const meteredWidth = Math.round((subscription.cycleMeteredUgnot / spendScaleMax) * trackWidth);
  const capX = trackLeft + Math.round((subscription.spendCapUgnot / spendScaleMax) * trackWidth);
  const depositX =
    trackLeft + Math.round((subscription.depositBalanceUgnot / spendScaleMax) * trackWidth);

  const isUnderfunded =
    (subscription.status === 'ACTIVE' || subscription.status === 'GRACE') &&
    subscription.depositBalanceUgnot < projectedBill;
  const shortfall = Math.max(0, projectedBill - subscription.depositBalanceUgnot);

  // --- Track 3: Global 4-Bucket Conservation Bar ---
  const totalDep = Math.max(1, stats.totalDepositedUgnot);
  const activeW = Math.round((stats.activeDepositsUgnot / totalDep) * trackWidth);
  const merchW = Math.round((stats.merchantClaimableUgnot / totalDep) * trackWidth);
  const subW = Math.round((stats.subscriberClaimableUgnot / totalDep) * trackWidth);
  const claimedW = Math.max(0, trackWidth - activeW - merchW - subW);

  const cursorLabelX = Math.max(trackLeft + 44, Math.min(trackLeft + trackWidth - 44, cursorX));
  const capLabelX = Math.max(trackLeft + 60, Math.min(trackLeft + trackWidth - 60, capX));
  const depositLabelX = Math.max(trackLeft + 60, Math.min(trackLeft + trackWidth - 60, depositX));

  return (
    <section className="sheet" aria-label="Billing cycle and proration timeline gauge">
      <div className="sheet-header">
        <div>
          <h2 className="sheet-title">
            Subscription #{subscription.id} · {plan.name}
          </h2>
          <p className="sheet-subtitle">
            Cycle #{subscription.cycleIndex} ({plan.cycleBlocks} blocks) + {plan.graceBlocks}-block
            grace window · deterministic integer proration
          </p>
        </div>
        <span className={`status-tag status-tag--${subscription.status}`}>
          {subscription.status}
        </span>
      </div>

      <div className="sheet-body">
        <div className="gauge-svg-wrap">
          <svg
            className="gauge-svg"
            viewBox="0 0 840 330"
            role="img"
            aria-label={`Billing cycle timeline for subscription ${subscription.id}: ${proration.elapsedBlocks} of ${plan.cycleBlocks} blocks elapsed, projected bill ${projectedBill} ugnot against ${subscription.spendCapUgnot} ugnot spend cap`}
          >
            {/* Subtle background grid lines */}
            <line x1={trackLeft} y1="114" x2={trackLeft + trackWidth} y2="114" stroke="rgba(17,24,39,0.06)" />
            <line x1={trackLeft} y1="220" x2={trackLeft + trackWidth} y2="220" stroke="rgba(17,24,39,0.06)" />

            {/* TRACK 1: CYCLE & GRACE WINDOW */}
            <text
              x={trackLeft}
              y="18"
              fill="#111827"
              fontSize="12"
              fontWeight="600"
              fontFamily="IBM Plex Sans, sans-serif"
            >
              Billing cycle &amp; grace window timeline
            </text>
            <text
              x={trackLeft + trackWidth}
              y="18"
              textAnchor="end"
              fill="#4B5563"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              {proration.elapsedBlocks}/{plan.cycleBlocks} blk elapsed · {proration.remainingBlocks} remaining
            </text>

            {/* Remaining Cycle Track */}
            <rect
              x={trackLeft}
              y="54"
              width={cycleWidth}
              height="24"
              rx="6"
              fill="#F3F2EE"
              stroke="rgba(17,24,39,0.12)"
            />

            {/* Elapsed Cycle Fill */}
            {elapsedBarWidth > 0 && (
              <rect
                x={trackLeft}
                y="54"
                width={elapsedBarWidth}
                height="24"
                rx="6"
                fill={subscription.status === 'CHURNED' ? '#DC2626' : '#2563EB'}
              />
            )}

            {/* Grace Zone */}
            <rect
              x={cycleEndX + 2}
              y="54"
              width={Math.max(0, graceWidth - 2)}
              height="24"
              rx="6"
              fill="#FFFBEB"
              stroke="#D97706"
              strokeDasharray="4 3"
            />
            {graceElapsedWidth > 0 && (
              <rect
                x={cycleEndX + 2}
                y="54"
                width={Math.max(0, Math.min(graceWidth - 2, graceElapsedWidth))}
                height="24"
                rx="6"
                fill="rgba(217,119,6,0.34)"
              />
            )}

            {/* Cycle End Tick */}
            <line x1={cycleEndX} y1="49" x2={cycleEndX} y2="85" stroke="#111827" strokeWidth="1.5" />
            <text
              x={cycleEndX}
              y="100"
              textAnchor="middle"
              fill="#4B5563"
              fontSize="10.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              Cycle end #{subscription.cycleEndHeight}
            </text>

            {/* Start & Grace End Labels */}
            <text
              x={trackLeft}
              y="100"
              fill="#6B7280"
              fontSize="10.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              Start #{subscription.cycleStartHeight}
            </text>
            <text
              x={graceEndX}
              y="100"
              textAnchor="end"
              fill="#92400E"
              fontSize="10.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              Churn #{subscription.cycleEndHeight + plan.graceBlocks}
            </text>

            {/* Live Block Cursor Pin (dedicated lane y=36..83, zero overlap with title) */}
            <line x1={cursorX} y1="46" x2={cursorX} y2="83" stroke="#111827" strokeWidth="2" />
            <circle cx={cursorX} cy="46" r="3.5" fill="#111827" />
            <text
              x={cursorLabelX}
              y="38"
              textAnchor="middle"
              fill="#111827"
              fontSize="10.5"
              fontWeight="500"
              fontFamily="IBM Plex Mono, monospace"
            >
              Now #{blockHeight}
            </text>

            {/* TRACK 2: SPEND CAP & USAGE METER */}
            <text
              x={trackLeft}
              y="138"
              fill="#111827"
              fontSize="12"
              fontWeight="600"
              fontFamily="IBM Plex Sans, sans-serif"
            >
              Cycle bill vs subscriber spend cap &amp; prepaid deposit
            </text>
            <text
              x={trackLeft + trackWidth}
              y="138"
              textAnchor="end"
              fill={isUnderfunded ? '#B45309' : '#065F46'}
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              {isUnderfunded
                ? `Shortfall ${shortfall.toLocaleString('en-US')} ugnot (GRACE on settle)`
                : `Bill ${projectedBill.toLocaleString('en-US')} / Cap ${subscription.spendCapUgnot.toLocaleString('en-US')} ugnot`}
            </text>

            {/* Track background */}
            <rect
              x={trackLeft}
              y="154"
              width={trackWidth}
              height="24"
              rx="6"
              fill="#F3F2EE"
              stroke="rgba(17,24,39,0.12)"
            />

            {/* Base Fee Segment */}
            {baseWidth > 0 && (
              <rect
                x={trackLeft}
                y="154"
                width={baseWidth}
                height="24"
                rx="6"
                fill="#111827"
              />
            )}

            {/* Metered Usage Segment */}
            {meteredWidth > 0 && (
              <rect
                x={trackLeft + baseWidth}
                y="154"
                width={meteredWidth}
                height="24"
                rx="4"
                fill="#2563EB"
              />
            )}

            {/* Spend Cap Wall */}
            <line x1={capX} y1="148" x2={capX} y2="186" stroke="#DC2626" strokeWidth="2" />
            <text
              x={capLabelX}
              y="202"
              textAnchor="middle"
              fill="#DC2626"
              fontSize="10.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              Cap {subscription.spendCapUgnot.toLocaleString('en-US')}
            </text>

            {/* Prepaid Deposit Marker */}
            <line
              x1={depositX}
              y1="148"
              x2={depositX}
              y2="184"
              stroke={isUnderfunded ? '#D97706' : '#059669'}
              strokeWidth="2"
              strokeDasharray="3 2"
            />
            <text
              x={depositLabelX}
              y="214"
              textAnchor="middle"
              fill={isUnderfunded ? '#92400E' : '#059669'}
              fontSize="10.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              Deposit {subscription.depositBalanceUgnot.toLocaleString('en-US')}
            </text>

            {/* Legend under Track 2 */}
            <rect x={trackLeft} y="192" width="10" height="10" rx="2" fill="#111827" />
            <text x={trackLeft + 15} y="201" fill="#4B5563" fontSize="11" fontFamily="IBM Plex Sans, sans-serif">
              Base {plan.baseFeeUgnot.toLocaleString('en-US')}
            </text>
            <rect x={trackLeft + 140} y="192" width="10" height="10" rx="2" fill="#2563EB" />
            <text x={trackLeft + 155} y="201" fill="#4B5563" fontSize="11" fontFamily="IBM Plex Sans, sans-serif">
              Metered {subscription.cycleMeteredUgnot.toLocaleString('en-US')} ({subscription.cycleUsageUnits}/{plan.maxUsagePerCycle} u)
            </text>

            {/* TRACK 3: GLOBAL 4-BUCKET CONSERVATION BAR */}
            <text
              x={trackLeft}
              y="244"
              fill="#111827"
              fontSize="12"
              fontWeight="600"
              fontFamily="IBM Plex Sans, sans-serif"
            >
              Global vault conservation invariant
            </text>
            <text
              x={trackLeft + trackWidth}
              y="244"
              textAnchor="end"
              fill="#059669"
              fontSize="11"
              fontWeight="500"
              fontFamily="IBM Plex Mono, monospace"
            >
              {stats.conservationDiscrepancy} ugnot discrepancy · {stats.totalDepositedUgnot.toLocaleString('en-US')} ugnot total
            </text>

            <rect
              x={trackLeft}
              y="258"
              width={trackWidth}
              height="18"
              rx="5"
              fill="#F3F2EE"
              stroke="rgba(17,24,39,0.1)"
            />
            {activeW > 0 && (
              <rect x={trackLeft} y="258" width={activeW} height="18" rx="4" fill="#2563EB" />
            )}
            {merchW > 0 && (
              <rect x={trackLeft + activeW} y="258" width={merchW} height="18" fill="#059669" />
            )}
            {subW > 0 && (
              <rect x={trackLeft + activeW + merchW} y="258" width={subW} height="18" fill="#D97706" />
            )}
            {claimedW > 0 && stats.totalClaimedUgnot > 0 && (
              <rect
                x={trackLeft + activeW + merchW + subW}
                y="258"
                width={claimedW}
                height="18"
                rx="4"
                fill="#4B5563"
              />
            )}

            {/* Conservation Legend */}
            <rect x={trackLeft} y="290" width="10" height="10" rx="2" fill="#2563EB" />
            <text x={trackLeft + 15} y="299" fill="#4B5563" fontSize="11" fontFamily="IBM Plex Mono, monospace">
              Active {stats.activeDepositsUgnot.toLocaleString('en-US')}
            </text>

            <rect x={trackLeft + 195} y="290" width="10" height="10" rx="2" fill="#059669" />
            <text x={trackLeft + 210} y="299" fill="#4B5563" fontSize="11" fontFamily="IBM Plex Mono, monospace">
              Merchant {stats.merchantClaimableUgnot.toLocaleString('en-US')}
            </text>

            <rect x={trackLeft + 410} y="290" width="10" height="10" rx="2" fill="#D97706" />
            <text x={trackLeft + 425} y="299" fill="#4B5563" fontSize="11" fontFamily="IBM Plex Mono, monospace">
              Sub Refund {stats.subscriberClaimableUgnot.toLocaleString('en-US')}
            </text>

            <rect x={trackLeft + 625} y="290" width="10" height="10" rx="2" fill="#4B5563" />
            <text x={trackLeft + 640} y="299" fill="#4B5563" fontSize="11" fontFamily="IBM Plex Mono, monospace">
              Claimed {stats.totalClaimedUgnot.toLocaleString('en-US')}
            </text>
          </svg>
        </div>

        {/* Live Zero-Dust Proration Readout */}
        <div className="gauge-summary-row">
          <div className="mini-metric">
            <span className="mini-metric-label">Cancel-now merchant earned</span>
            <span className="mini-metric-val">{formatUgnot(proration.merchantPayoutUgnot)}</span>
            <span className="stat-meta mono">
              Base {proration.earnedBaseUgnot.toLocaleString('en-US')} + Metered{' '}
              {proration.meteredUgnot.toLocaleString('en-US')}
            </span>
          </div>
          <div className="mini-metric">
            <span className="mini-metric-label">Cancel-now subscriber refund</span>
            <span className="mini-metric-val" style={{ color: '#059669' }}>
              {formatUgnot(proration.subscriberRefundUgnot)}
            </span>
            <span className="stat-meta mono">
              Unearned base {proration.unearnedBaseUgnot.toLocaleString('en-US')} · 0 dust
            </span>
          </div>
          <div className="mini-metric">
            <span className="mini-metric-label">Remaining usage headroom</span>
            <span className="mini-metric-val">
              {Math.max(0, plan.maxUsagePerCycle - subscription.cycleUsageUnits)} units
            </span>
            <span className="stat-meta mono">
              Cap room {Math.max(0, subscription.spendCapUgnot - projectedBill).toLocaleString('en-US')}{' '}
              ugnot
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
