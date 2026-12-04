import { useState } from 'react';
import { Check, CheckCircle2, Copy, ShieldCheck, Terminal } from 'lucide-react';
import type { AdversarialCheckResult, SubRailState } from '../engine/subRailEngine';
import { buildGnokeyCommands, runAdversarialSafetySuite } from '../engine/subRailEngine';

interface SafetyAndCliPanelProps {
  state: SubRailState;
  selectedPlanId: number;
  selectedSubId: number;
  mode: 'safety' | 'cli';
}

export function SafetyAndCliPanel({
  state,
  selectedPlanId,
  selectedSubId,
  mode,
}: SafetyAndCliPanelProps) {
  const [checks, setChecks] = useState<AdversarialCheckResult[]>(() => runAdversarialSafetySuite());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const commands = buildGnokeyCommands(state, selectedPlanId, selectedSubId);
  const passedCount = checks.filter((c) => c.passed).length;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  if (mode === 'safety') {
    return (
      <section className="sheet" aria-label="Adversarial billing safety lab">
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">Adversarial billing safety lab</h2>
            <p className="sheet-subtitle">
              Six deterministic attack vectors executed against the SubRail integer state machine
            </p>
          </div>
          <div className="action-row">
            <span className="status-tag status-tag--CANCELLED">
              <ShieldCheck size={14} strokeWidth={1.5} />
              {passedCount}/{checks.length} guards verified
            </span>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => setChecks(runAdversarialSafetySuite())}
              data-testid="rerun-safety-suite-btn"
            >
              Re-run 6 vectors
            </button>
          </div>
        </div>
        <div className="sheet-body">
          <div className="safety-grid">
            {checks.map((item) => (
              <article
                key={item.id}
                className={`safety-card ${item.passed ? 'safety-card--pass' : 'safety-card--fail'}`}
              >
                <div className="op-card-head">
                  <h3 className="op-card-title">{item.title}</h3>
                  <span className="status-tag status-tag--CANCELLED">
                    <CheckCircle2 size={13} strokeWidth={1.5} />
                    {item.passed ? 'Passed' : 'Failed'}
                  </span>
                </div>
                <p className="op-card-desc">
                  <strong>Vector:</strong> {item.vector}
                </p>
                <p className="op-card-desc">
                  <strong>Guard:</strong> {item.expectedGuard}
                </p>
                <div
                  className="mono"
                  style={{
                    fontSize: '11.5px',
                    backgroundColor: '#F3F2EE',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    color: '#111827',
                    wordBreak: 'break-word',
                  }}
                >
                  {item.actualOutcome}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="sheet" aria-label="Gno onyx-1 CLI deploy and call workbench">
      <div className="sheet-header">
        <div>
          <h2 className="sheet-title">Gno.land onyx-1 CLI workbench (gnokey)</h2>
          <p className="sheet-subtitle">
            Copy-ready commands targeted to tavern-builder and gno.land/r/g1fhl5xrwkjy3enekd3puz5w8j2d4252uwhewdf4/subrail
          </p>
        </div>
        <span className="tick-cell mono">
          <Terminal size={14} strokeWidth={1.5} />
          onyx-1 · v1.8.0
        </span>
      </div>
      <div className="sheet-body">
        <div className="cli-list">
          {commands.map((cmd) => (
            <div key={cmd.id} className="cli-card">
              <div className="cli-head">
                <div>
                  <h3 className="op-card-title">{cmd.title}</h3>
                  <p className="op-card-desc">{cmd.description}</p>
                </div>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => handleCopy(cmd.id, cmd.command)}
                  data-testid={`copy-cli-${cmd.id}`}
                >
                  {copiedId === cmd.id ? (
                    <Check size={14} strokeWidth={1.5} />
                  ) : (
                    <Copy size={14} strokeWidth={1.5} />
                  )}
                  {copiedId === cmd.id ? 'Copied' : 'Copy command'}
                </button>
              </div>
              <pre className="code-surface">{cmd.command}</pre>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
