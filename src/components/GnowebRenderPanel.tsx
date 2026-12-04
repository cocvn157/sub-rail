import { useState } from 'react';
import { Check, Copy, FileText } from 'lucide-react';
import type { SubRailState } from '../engine/subRailEngine';
import { getStatsJSON, renderGnoweb } from '../engine/subRailEngine';

interface GnowebRenderPanelProps {
  state: SubRailState;
  selectedPlanId: number;
  selectedSubId: number;
}

export function GnowebRenderPanel({
  state,
  selectedPlanId,
  selectedSubId,
}: GnowebRenderPanelProps) {
  const [route, setRoute] = useState<string>('');
  const [showJson, setShowJson] = useState(false);
  const [copied, setCopied] = useState(false);

  const routes = [
    { label: 'Overview /', value: '' },
    { label: `Plan #${selectedPlanId}`, value: `plan/${selectedPlanId}` },
    { label: `Sub #${selectedSubId}`, value: `sub/${selectedSubId}` },
    { label: 'Audit', value: 'audit' },
    { label: 'Safety', value: 'safety' },
  ];

  const output = showJson ? JSON.stringify(JSON.parse(getStatsJSON(state)), null, 2) : renderGnoweb(state, route);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="sheet" aria-label="Live Gnoweb Render preview">
      <div className="sheet-header">
        <div>
          <h2 className="sheet-title">Gnoweb Render(path) &amp; GetStatsJSON() preview</h2>
          <p className="sheet-subtitle">
            Deterministic read-only output mirrored 1:1 from realm/subrail/subrail.gno
          </p>
        </div>
        <div className="action-row">
          <button
            type="button"
            className={!showJson ? 'btn btn--primary btn--sm' : 'btn btn--sm'}
            onClick={() => setShowJson(false)}
          >
            <FileText size={14} strokeWidth={1.5} />
            Render(path)
          </button>
          <button
            type="button"
            className={showJson ? 'btn btn--primary btn--sm' : 'btn btn--sm'}
            onClick={() => setShowJson(true)}
            data-testid="toggle-stats-json-btn"
          >
            GetStatsJSON()
          </button>
          <button type="button" className="btn btn--sm" onClick={handleCopy}>
            {copied ? <Check size={14} strokeWidth={1.5} /> : <Copy size={14} strokeWidth={1.5} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <div className="sheet-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {!showJson && (
          <div className="action-row">
            {routes.map((r) => (
              <button
                key={r.value || 'root'}
                type="button"
                className={route === r.value ? 'btn btn--primary btn--sm' : 'btn btn--sm'}
                onClick={() => setRoute(r.value)}
                data-testid={`gnoweb-route-${r.value || 'root'}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
        <pre className="gnoweb-sheet" data-testid="gnoweb-output">
          {output}
        </pre>
      </div>
    </section>
  );
}
