import { useEffect, useState } from 'react';
import { SearchResult, searchBooks } from '../openLibrary';

/** Looks books up on Open Library as the title is typed (debounced, cancellable). */
export function useBookSearch(query: string) {
  const [results, setResults] = useState<SearchResult[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (query.trim().length < 3) {
      setResults([]);
      setError('');
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchBooks(query, controller.signal)
        .then((r) => {
          setResults(r);
          setError('');
        })
        .catch((e) => {
          if (e.name !== 'AbortError') setError('Book search is unavailable right now. You can still add books by hand.');
        });
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return { results, error, clear: () => setResults([]) };
}
