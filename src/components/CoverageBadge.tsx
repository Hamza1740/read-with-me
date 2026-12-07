import { label, LABEL_TEXT, type Coverage } from '../core/coverage';
import { useApp } from '../app/AppContext';

/** "96.4% · Just right" pill, coloured by label. */
export function CoverageBadge({ cov, compact = false }: { cov: Coverage; compact?: boolean }) {
  const { settings } = useApp();
  const l = label(cov.pct, settings.thresholds);
  return (
    <span className={`badge badge-${l}`} title={`${cov.known} of ${cov.total} running words known`}>
      {formatPct(cov.pct)}
      {!compact && <> · {LABEL_TEXT[l].name}</>}
    </span>
  );
}

/** One decimal below 99.95, so 97.96 doesn't round up to a misleading "98%". */
export function formatPct(p: number): string {
  const f = Math.floor(p * 10) / 10;
  return `${f.toFixed(f >= 99.95 ? 0 : 1)}%`;
}
