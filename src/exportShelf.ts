import { Book } from './books';

export function exportShelfAsJson(books: Book[]): void {
  const blob = new Blob([JSON.stringify(books, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'bookenzy-shelf.json';
  a.click();
  URL.revokeObjectURL(a.href);
}
