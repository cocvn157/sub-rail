import { useState } from 'react';
import { Plus, UserPlus } from 'lucide-react';
import type { CreatePlanInput, SubRailState } from '../engine/subRailEngine';
import { DEMO_ACTORS, shortAddr } from '../engine/subRailEngine';

interface CreateAndSubscribePanelProps {
  state: SubRailState;
  onCreatePlan: (caller: string, input: CreatePlanInput) => void;
  onSubscribe: (
    caller: string,
    planId: number,
    spendCapUgnot: number,
    depositUgnot: number,
  ) => void;
}

export function CreateAndSubscribePanel({
  state,
  onCreatePlan,
  onSubscribe,
}: CreateAndSubscribePanelProps) {
  const merchants = DEMO_ACTORS.filter((a) => a.role === 'Merchant');
  const subscribers = DEMO_ACTORS.filter((a) => a.role === 'Subscriber');

  const [merchantAddr, setMerchantAddr] = useState(merchants[0].address);
  const [planName, setPlanName] = useState('Gno Archival Snapshot Tier');
  const [baseFee, setBaseFee] = useState('600000');
  const [unitPrice, setUnitPrice] = useState('3000');
  const [cycleBlocks, setCycleBlocks] = useState('60');
  const [graceBlocks, setGraceBlocks] = useState('15');
  const [maxUsage, setMaxUsage] = useState('150');

  const [subscriberAddr, setSubscriberAddr] = useState(subscribers[0].address);
  const [selectedPlanId, setSelectedPlanId] = useState(String(state.plans[0]?.id ?? 1));
  const [spendCap, setSpendCap] = useState('900000');
  const [initialDeposit, setInitialDeposit] = useState('1200000');

  const handlePlanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreatePlan(merchantAddr, {
      merchant: merchantAddr,
      name: planName,
      baseFeeUgnot: Number(baseFee),
      unitPriceUgnot: Number(unitPrice),
      cycleBlocks: Number(cycleBlocks),
      graceBlocks: Number(graceBlocks),
      maxUsagePerCycle: Number(maxUsage),
    });
  };

  const handleSubSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubscribe(
      subscriberAddr,
      Number(selectedPlanId),
      Number(spendCap),
      Number(initialDeposit),
    );
  };

  return (
    <div className="stage-stack">
      <div className="two-col">
        <section className="sheet" aria-label="Create new billing plan">
          <div className="sheet-header">
            <div>
              <h2 className="sheet-title">Create billing plan</h2>
              <p className="sheet-subtitle">
                Define recurring base fee, per-unit metering price, cycle length, and grace window
              </p>
            </div>
          </div>
          <form className="sheet-body" onSubmit={handlePlanSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <label className="field">
              <span className="field-label">Merchant account</span>
              <select
                className="select"
                value={merchantAddr}
                onChange={(e) => setMerchantAddr(e.target.value)}
                data-testid="create-plan-merchant-select"
              >
                {merchants.map((m) => (
                  <option key={m.address} value={m.address}>
                    {m.label} ({shortAddr(m.address)})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Plan name</span>
              <input
                type="text"
                className="input"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                data-testid="create-plan-name-input"
              />
            </label>
            <div className="field-row">
              <label className="field">
                <span className="field-label">Base fee (ugnot)</span>
                <input
                  type="number"
                  min={0}
                  className="input mono"
                  value={baseFee}
                  onChange={(e) => setBaseFee(e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">Unit price (ugnot)</span>
                <input
                  type="number"
                  min={0}
                  className="input mono"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                />
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span className="field-label">Cycle blocks (min 10)</span>
                <input
                  type="number"
                  min={10}
                  className="input mono"
                  value={cycleBlocks}
                  onChange={(e) => setCycleBlocks(e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">Grace blocks (min 5)</span>
                <input
                  type="number"
                  min={5}
                  className="input mono"
                  value={graceBlocks}
                  onChange={(e) => setGraceBlocks(e.target.value)}
                />
              </label>
            </div>
            <label className="field">
              <span className="field-label">Max usage units per cycle</span>
              <input
                type="number"
                min={0}
                className="input mono"
                value={maxUsage}
                onChange={(e) => setMaxUsage(e.target.value)}
              />
            </label>
            <div>
              <button type="submit" className="btn btn--primary" data-testid="create-plan-submit-btn">
                <Plus size={15} strokeWidth={1.5} />
                Register billing plan
              </button>
            </div>
          </form>
        </section>

        <section className="sheet" aria-label="Open prepaid subscription rail">
          <div className="sheet-header">
            <div>
              <h2 className="sheet-title">Open subscription rail</h2>
              <p className="sheet-subtitle">
                Escrow prepaid ugnot collateral and lock an immutable per-cycle spend cap
              </p>
            </div>
          </div>
          <form className="sheet-body" onSubmit={handleSubSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <label className="field">
              <span className="field-label">Subscriber account</span>
              <select
                className="select"
                value={subscriberAddr}
                onChange={(e) => setSubscriberAddr(e.target.value)}
              >
                {subscribers.map((s) => (
                  <option key={s.address} value={s.address}>
                    {s.label} ({shortAddr(s.address)})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Target billing plan</span>
              <select
                className="select"
                value={selectedPlanId}
                onChange={(e) => setSelectedPlanId(e.target.value)}
                data-testid="subscribe-plan-select"
              >
                {state.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    #{p.id} {p.name} ({p.baseFeeUgnot.toLocaleString('en-US')} base ·{' '}
                    {p.paused ? 'PAUSED' : 'ACTIVE'})
                  </option>
                ))}
              </select>
            </label>
            <div className="field-row">
              <label className="field">
                <span className="field-label">Per-cycle spend cap (ugnot)</span>
                <input
                  type="number"
                  min={1}
                  className="input mono"
                  value={spendCap}
                  onChange={(e) => setSpendCap(e.target.value)}
                  data-testid="subscribe-cap-input"
                />
              </label>
              <label className="field">
                <span className="field-label">Prepaid deposit (ugnot)</span>
                <input
                  type="number"
                  min={1}
                  className="input mono"
                  value={initialDeposit}
                  onChange={(e) => setInitialDeposit(e.target.value)}
                  data-testid="subscribe-deposit-input"
                />
              </label>
            </div>
            <div>
              <button type="submit" className="btn btn--sage" data-testid="subscribe-submit-btn">
                <UserPlus size={15} strokeWidth={1.5} />
                Subscribe &amp; escrow deposit
              </button>
            </div>
          </form>
        </section>
      </div>

      <section className="sheet" aria-label="Registered billing plans directory">
        <div className="sheet-header">
          <h3 className="sheet-title">Registered billing plans</h3>
          <span className="mono" style={{ fontSize: '12px', color: '#6B7280' }}>
            {state.plans.length} plans
          </span>
        </div>
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Plan</th>
                <th>Merchant</th>
                <th className="td-right">Base fee</th>
                <th className="td-right">Unit price</th>
                <th>Cycle / Grace</th>
                <th className="td-right">Max units</th>
                <th>Status</th>
                <th className="td-right">Settled revenue</th>
              </tr>
            </thead>
            <tbody>
              {state.plans.map((p) => (
                <tr key={p.id}>
                  <td style={{ fontWeight: 500 }}>
                    #{p.id} {p.name}
                  </td>
                  <td className="mono" style={{ fontSize: '12px', color: '#4B5563' }}>
                    {shortAddr(p.merchant)}
                  </td>
                  <td className="td-right mono">{p.baseFeeUgnot.toLocaleString('en-US')}</td>
                  <td className="td-right mono">{p.unitPriceUgnot.toLocaleString('en-US')}</td>
                  <td className="mono">
                    {p.cycleBlocks} / {p.graceBlocks} blk
                  </td>
                  <td className="td-right mono">{p.maxUsagePerCycle}</td>
                  <td>
                    <span className={`status-tag status-tag--${p.paused ? 'PAUSED' : 'ACTIVE'}`}>
                      {p.paused ? 'PAUSED' : 'ACTIVE'}
                    </span>
                  </td>
                  <td className="td-right mono">{p.totalSettledUgnot.toLocaleString('en-US')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
