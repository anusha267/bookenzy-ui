export default function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className="h-2 w-full rounded bg-slate-200"
    >
      <div className="h-2 rounded bg-indigo-600" style={{ width: `${pct}%` }} />
    </div>
  );
}
