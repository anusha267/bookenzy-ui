import { Book, STATUS_LABELS, Status } from '../books';
import { coverUrl } from '../openLibrary';
import PageProgress from './PageProgress';
import Stars from './Stars';

export const STATUSES: Status[] = ['want', 'reading', 'finished'];

interface Props {
  book: Book;
  onUpdate: (patch: Partial<Book>) => void;
  onRemove: () => void;
}

export default function BookCard({ book: b, onUpdate, onRemove }: Props) {
  return (
    <li className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
      <div className="mb-2 flex gap-3">
        {b.coverId && <img src={coverUrl(b.coverId)} alt="" loading="lazy" className="h-16 w-11 rounded object-cover" />}
        <div>
          <div className="font-medium">{b.title}</div>
          <div className="text-sm text-slate-500">
            {b.author}
            {b.pages ? ` · ${b.pages} pages` : ''}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <select
          aria-label={`Status of ${b.title}`}
          value={b.status}
          onChange={(e) => onUpdate({ status: e.target.value as Status })}
          className="rounded border border-slate-300 px-1 py-0.5 text-sm"
        >
          {STATUSES.map((x) => (
            <option key={x} value={x}>
              {STATUS_LABELS[x]}
            </option>
          ))}
        </select>
        <Stars value={b.rating} onChange={(n) => onUpdate({ rating: n })} />
        <button type="button" aria-label={`Remove ${b.title}`} onClick={onRemove} className="text-sm text-slate-400 hover:text-red-600">
          Remove
        </button>
      </div>
      {b.status === 'reading' && <PageProgress book={b} onUpdate={(n) => onUpdate({ currentPage: n })} />}
    </li>
  );
}
