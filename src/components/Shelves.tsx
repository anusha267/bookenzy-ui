import { Book, STATUS_LABELS, matchesQuery } from '../books';
import BookCard, { STATUSES } from './BookCard';

interface Props {
  books: Book[];
  filter: string;
  onUpdate: (id: string, patch: Partial<Book>) => void;
  onRemove: (id: string) => void;
}

export default function Shelves({ books, filter, onUpdate, onRemove }: Props) {
  return (
    <div className="grid gap-6 md:grid-cols-3">
      {STATUSES.map((s) => {
        const list = books.filter((b) => b.status === s && matchesQuery(b, filter));
        return (
          <section key={s} aria-label={STATUS_LABELS[s]}>
            <h2 className="mb-3 text-lg font-semibold">
              {STATUS_LABELS[s]} <span className="text-slate-400">({list.length})</span>
            </h2>
            <ul className="space-y-3">
              {list.length === 0 && <li className="text-sm text-slate-400">Nothing here yet.</li>}
              {list.map((b) => (
                <BookCard key={b.id} book={b} onUpdate={(patch) => onUpdate(b.id, patch)} onRemove={() => onRemove(b.id)} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
