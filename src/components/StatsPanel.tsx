import { Stats } from '../books';

export default function StatsPanel({ stats }: { stats: Stats }) {
  const items = [
    ['Books', String(stats.total)],
    ['Finished', String(stats.finished)],
    ['Pages read', stats.pagesRead.toLocaleString()],
    ['Average rating', stats.averageRating === null ? '-' : stats.averageRating.toFixed(1)],
  ];
  return (
    <section aria-label="Reading stats" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-lg border border-slate-200 bg-white p-3 text-center shadow-sm">
          <div className="text-2xl font-bold text-indigo-700">{value}</div>
          <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
        </div>
      ))}
    </section>
  );
}
