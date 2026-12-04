import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('SubRail Workbench UI Integration', () => {
  it('renders topbar telemetry, conservation badge, and seeded rails with bespoke SVG gauge', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'SubRail' })).toBeInTheDocument();
    expect(screen.getByTestId('conservation-badge')).toHaveTextContent('0 ugnot discrepancy');
    expect(screen.getByTestId('block-height-badge')).toHaveTextContent('onyx-1 · #14282');
    expect(screen.getByRole('img', { name: /Billing cycle timeline for subscription 2/i })).toBeInTheDocument();
  });

  it('reports metered usage and blocks over-cap breach cleanly with error notice', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('usage-preset-15-btn'));
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/Reported \+15 units on Sub #2/);
    expect(screen.getByTestId('conservation-badge')).toHaveTextContent('0 ugnot discrepancy');

    fireEvent.click(screen.getByTestId('usage-overcap-btn'));
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/spendCapUgnot|maxUsagePerCycle/);
  });

  it('advances underfunded Sub #3 into GRACE window, covers shortfall via TopUp, and recovers to ACTIVE', () => {
    render(<App />);
    // Sub #3 is the underfunded Indexer Telemetry Feed (460k deposit vs 560k bill)
    fireEvent.click(screen.getByTestId('select-sub-3'));
    fireEvent.click(screen.getByTestId('jump-cycle-end-btn'));
    fireEvent.click(screen.getByTestId('settle-cycle-btn'));
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/SettleCycle\(Sub #3\) -> GRACE/);

    // Cover shortfall + buffer and recover
    fireEvent.click(screen.getByTestId('topup-cover-shortfall-btn'));
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/Topped up Sub #3/);

    fireEvent.click(screen.getByTestId('settle-cycle-btn'));
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/SettleCycle\(Sub #3\) -> RECOVERED/);
    expect(screen.getByTestId('conservation-badge')).toHaveTextContent('0 ugnot discrepancy');
  });

  it('auto-churns underfunded Sub #3 when advancing past grace window', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('select-sub-3'));
    fireEvent.click(screen.getByTestId('jump-past-grace-btn'));
    fireEvent.click(screen.getByTestId('settle-cycle-btn'));
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/SettleCycle\(Sub #3\) -> CHURNED/);
    expect(screen.getByTestId('conservation-badge')).toHaveTextContent('0 ugnot discrepancy');
  });

  it('executes mid-cycle prorated cancellation on Sub #2 and withdraws subscriber refund via CEI Claim()', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('cancel-mid-cycle-btn'));
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/Cancelled Sub #2 mid-cycle/);
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/0 dust/);

    fireEvent.click(screen.getByTestId('tab-settlement'));
    const claimBtn = screen.getByTestId('claim-btn-wdf4');
    expect(claimBtn).not.toBeDisabled();
    fireEvent.click(claimBtn);
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/CEI Claim\(\) transferred/);
    expect(screen.getByTestId('conservation-badge')).toHaveTextContent('0 ugnot discrepancy');
  });

  it('toggles plan pause state on active plan', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('toggle-pause-plan-btn'));
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/paused for new signups/);
    fireEvent.click(screen.getByTestId('toggle-pause-plan-btn'));
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/resumed for new signups/);
  });

  it('registers a new billing plan and opens a new subscription rail from Plans & signups tab', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('tab-plans'));
    fireEvent.change(screen.getByTestId('create-plan-name-input'), {
      target: { value: 'Gno Archive Compute Tier' },
    });
    fireEvent.click(screen.getByTestId('create-plan-submit-btn'));
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/Registered Plan #4/);

    fireEvent.click(screen.getByTestId('subscribe-submit-btn'));
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(/Opened Sub #4/);
    expect(screen.getByTestId('conservation-badge')).toHaveTextContent('0 ugnot discrepancy');
  });

  it('renders all Gnoweb routes and toggles GetStatsJSON()', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('tab-gnoweb'));
    expect(screen.getByTestId('gnoweb-output')).toHaveTextContent(
      /SubRail — Recurring & Usage-Metered Pull-Billing Vault/,
    );

    fireEvent.click(screen.getByTestId('gnoweb-route-safety'));
    expect(screen.getByTestId('gnoweb-output')).toHaveTextContent(/Strict Global Conservation/);

    fireEvent.click(screen.getByTestId('toggle-stats-json-btn'));
    expect(screen.getByTestId('gnoweb-output')).toHaveTextContent(/"conservationDiscrepancy": 0/);
  });

  it('displays 6/6 verified guards in Adversarial Safety Lab and re-runs suite', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('tab-safety'));
    expect(screen.getByText('6/6 guards verified')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('rerun-safety-suite-btn'));
    expect(screen.getByText('Subscriber Hard Spend-Cap Breach')).toBeInTheDocument();
    expect(screen.getByText('Prime-Ratio Mid-Cycle Proration Dust Test')).toBeInTheDocument();
  });

  it('displays onyx-1 gnokey CLI commands targeting SubRail realm path', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('tab-cli'));
    expect(screen.getByText(/Deploy SubRail Realm \(onyx-1\)/)).toBeInTheDocument();
    expect(screen.getByText(/gnokey maketx addpkg/)).toBeInTheDocument();
    expect(screen.getByText(/gnokey query vm\/qrender/)).toBeInTheDocument();
  });

  it('advances block height from quick stepper and resets cleanly', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('topbar-advance-5'));
    expect(screen.getByTestId('block-height-badge')).toHaveTextContent('onyx-1 · #14287');

    fireEvent.click(screen.getByTestId('reset-demo-btn'));
    expect(screen.getByTestId('block-height-badge')).toHaveTextContent('onyx-1 · #14282');
    expect(screen.getByTestId('conservation-badge')).toHaveTextContent('0 ugnot discrepancy');
  });

  it('allows merchant pull-claim directly from Settlement ledger on seeded revenue', () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('tab-settlement'));
    // Northstar RPC Labs (sqf5) has 1,075,000 ugnot seeded claimable from Sub #1 Cycle #1
    const merchantBtn = screen.getByTestId('claim-btn-sqf5');
    expect(merchantBtn).toHaveTextContent('Claim 1,075,000');
    fireEvent.click(merchantBtn);
    expect(screen.getByTestId('notice-bar')).toHaveTextContent(
      /CEI Claim\(\) transferred 1,075,000 ugnot/,
    );
    expect(screen.getByTestId('conservation-badge')).toHaveTextContent('0 ugnot discrepancy');
  });
});
