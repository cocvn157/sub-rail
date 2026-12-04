import { Wallet } from 'lucide-react';
import type { SubRailState } from '../engine/subRailEngine';
import {
  DEMO_ACTORS,
  getClaimable,
  getClaimed,
  getMerchantClaimable,
  getSubscriberClaimable,
  shortAddr,
} from '../engine/subRailEngine';

interface SettlementLedgerPanelProps {
  state: SubRailState;
  onClaim: (address: string) => void;
}

export function SettlementLedgerPanel({ state, onClaim }: SettlementLedgerPanelProps) {
  const actorMap = new Map(DEMO_ACTORS.map((a) => [a.address, a]));
  const allAddrs = Array.from(
    new Set([
      ...DEMO_ACTORS.slice(0, 4).map((a) => a.address),
      ...Object.keys(state.merchantClaimable),
      ...Object.keys(state.subscriberClaimable),
      ...Object.keys(state.claimedByAddr),
    ]),
  );

  const recentAudits = [...state.audits].reverse().slice(0, 14);

  return (
    <div className="stage-stack">
      <section className="sheet" aria-label="Pull-claim settlement ledger">
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">CEI pull-claim settlement ledger</h2>
            <p className="sheet-subtitle">
              Merchants pull settled billing revenue and subscribers pull prorated cancellation
              refunds independently — always live even when plans are paused
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Account</th>
                <th>Role</th>
                <th className="td-right">Merchant claimable</th>
                <th className="td-right">Subscriber refund</th>
                <th className="td-right">Cumulative claimed</th>
                <th className="td-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {allAddrs.map((addr) => {
                const meta = actorMap.get(addr);
                const mAmt = getMerchantClaimable(state, addr);
                const sAmt = getSubscriberClaimable(state, addr);
                const totalClaimable = getClaimable(state, addr);
                const claimed = getClaimed(state, addr);
                return (
                  <tr key={addr}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{meta?.label ?? 'External EOA'}</div>
                      <div className="mono" style={{ fontSize: '11px', color: '#6B7280' }}>
                        {shortAddr(addr)}
                      </div>
                    </td>
                    <td>{meta?.role ?? 'Participant'}</td>
                    <td className="td-right mono">{mAmt.toLocaleString('en-US')} ugnot</td>
                    <td className="td-right mono" style={{ color: sAmt > 0 ? '#059669' : undefined }}>
                      {sAmt.toLocaleString('en-US')} ugnot
                    </td>
                    <td className="td-right mono">{claimed.toLocaleString('en-US')} ugnot</td>
                    <td className="td-right">
                      <button
                        type="button"
                        className={totalClaimable > 0 ? 'btn btn--sage btn--sm' : 'btn btn--sm'}
                        disabled={totalClaimable === 0}
                        onClick={() => onClaim(addr)}
                        data-testid={`claim-btn-${addr.slice(-4)}`}
                      >
                        <Wallet size={14} strokeWidth={1.5} />
                        {totalClaimable > 0
                          ? `Claim ${totalClaimable.toLocaleString('en-US')}`
                          : 'Settled'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sheet" aria-label="SHA-256 hash-chained audit ledger">
        <div className="sheet-header">
          <div>
            <h3 className="sheet-title">SHA-256 hash-chained billing audit log</h3>
            <p className="sheet-subtitle mono">
              Head digest: {state.latestAuditDigest.slice(0, 24)}...
            </p>
          </div>
          <span className="mono" style={{ fontSize: '12px', color: '#6B7280' }}>
            {state.audits.length} entries
          </span>
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Seq</th>
                <th>Block</th>
                <th>Action</th>
                <th>Rail</th>
                <th className="td-right">Amount</th>
                <th>Note</th>
                <th>Digest</th>
              </tr>
            </thead>
            <tbody>
              {recentAudits.map((entry) => (
                <tr key={entry.seq}>
                  <td className="mono">#{entry.seq}</td>
                  <td className="mono">#{entry.height}</td>
                  <td className="mono" style={{ fontSize: '12px' }}>
                    {entry.action}
                  </td>
                  <td className="mono" style={{ fontSize: '12px', color: '#4B5563' }}>
                    P#{entry.planId}/S#{entry.subId}
                  </td>
                  <td className="td-right mono">{entry.amountUgnot.toLocaleString('en-US')}</td>
                  <td style={{ maxWidth: '300px', fontSize: '12px', color: '#4B5563' }}>
                    {entry.note}
                  </td>
                  <td className="mono" style={{ fontSize: '11px', color: '#6B7280' }}>
                    {entry.digest.slice(0, 12)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
