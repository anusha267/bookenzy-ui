import { useState } from 'react';
import { Book } from '../books';
import ProgressBar from './ProgressBar';

export default function PageProgress({ book, onUpdate }: { book: Book; onUpdate: (page: number) => void }) {
  const [value, setValue] = useState(String(book.currentPage ?? 0));
  if (!book.pages) return null;
  const current = Math.min(book.currentPage ?? 0, book.pages);
  return (
    <div className="mt-2">
      <ProgressBar value={current} max={book.pages} label={`Page progress for ${book.title}`} />
      <form
        aria-label={`Update current page for ${book.title}`}
        className="mt-1 flex flex-wrap items-center gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          const n = parseInt(value, 10);
          if (Number.isInteger(n) && n >= 0 && n <= 100000) onUpdate(n);
        }}
      >
        <label className="text-slate-500">On page</label>
        <input
          aria-label={`Current page of ${book.title}`}
          type="number"
          min={0}
          max={100000}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-20 rounded border border-slate-300 px-1 py-0.5"
        />
        <span className="text-slate-500">of {book.pages}</span>
        <button type="submit" className="text-indigo-700 underline">
          Update
        </button>
      </form>
    </div>
  );
}
