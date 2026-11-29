import React, { useState } from 'react';
import { Book } from '../books';
import { SearchResult, coverUrl } from '../openLibrary';
import { useBookSearch } from '../hooks/useBookSearch';

export default function AddBook({ onAdd }: { onAdd: (b: Omit<Book, 'id'>) => void }) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const search = useBookSearch(title);

  const reset = () => {
    setTitle('');
    setAuthor('');
  };
  const addByHand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !author.trim()) return;
    onAdd({ title: title.trim(), author: author.trim(), status: 'want', rating: 0 });
    reset();
  };
  const addFromResult = (r: SearchResult) => {
    onAdd({ title: r.title, author: r.author, status: 'want', rating: 0, coverId: r.coverId, pages: r.pages, year: r.year });
    reset();
    search.clear();
  };

  return (
    <>
      <form onSubmit={addByHand} className="mb-8 flex flex-wrap gap-2" aria-label="Add a book">
        <input
          aria-label="Title"
          placeholder="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="min-w-[10rem] flex-1 rounded border border-slate-300 px-3 py-2"
        />
        <input
          aria-label="Author"
          placeholder="Author"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          className="min-w-[10rem] flex-1 rounded border border-slate-300 px-3 py-2"
        />
        <button type="submit" className="rounded bg-indigo-700 px-4 py-2 font-medium text-white hover:bg-indigo-800">
          Add book
        </button>
      </form>

      {search.results.length > 0 && (
        <ul aria-label="Search results" className="-mt-5 mb-8 divide-y rounded border border-slate-200 bg-white shadow-sm">
          {search.results.map((r) => (
            <li key={r.key}>
              <button type="button" onClick={() => addFromResult(r)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-indigo-50">
                {r.coverId ? <img src={coverUrl(r.coverId)} alt="" className="h-12 w-8 rounded object-cover" /> : <div className="h-12 w-8 rounded bg-slate-200" />}
                <span>
                  <span className="font-medium">{r.title}</span>
                  <span className="block text-sm text-slate-500">
                    {r.author}
                    {r.year ? ` · ${r.year}` : ''}
                    {r.pages ? ` · ${r.pages} pages` : ''}
                  </span>
                </span>
                <span className="ml-auto text-sm text-indigo-700">Add</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {search.error && <p className="-mt-5 mb-6 text-sm text-slate-500">{search.error}</p>}
    </>
  );
}
