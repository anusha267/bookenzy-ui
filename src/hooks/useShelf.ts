import { useEffect, useState } from 'react';
import { ApiError, Session, createItem, deleteItem, fetchShelf, patchItem } from '../api';
import { Book, loadBooks, saveBooks } from '../books';
import { loadSession } from '../session';

/**
 * The shelf. Demo mode (no session) keeps it in this browser; signed in, the server is the
 * source of truth. All mutations go through here so both modes behave the same.
 */
export function useShelf(session: Session | null, onSessionExpired: () => void) {
  const [books, setBooks] = useState<Book[]>(() => (loadSession() ? [] : loadBooks()));
  const [notice, setNotice] = useState('');
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!session) saveBooks(books);
  }, [books, session]);

  // Leaving signed-in mode: swap the server copy for this browser's demo shelf in the same render
  // as the session change, so server data is never written to local storage.
  const backToDemo = () => {
    onSessionExpired();
    setBooks(loadBooks());
  };

  const handleApiError = (e: unknown) => {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
      backToDemo();
      setNotice('Your session expired. Sign in again to keep syncing.');
    } else {
      setNotice(e instanceof Error ? e.message : 'Something went wrong');
    }
  };

  useEffect(() => {
    if (!session) return;
    setNotice('');
    let cancelled = false;
    setSyncing(true);
    fetchShelf(session.token)
      .then((items) => !cancelled && setBooks(items))
      .catch((e) => !cancelled && handleApiError(e))
      .finally(() => !cancelled && setSyncing(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  const addItem = async (item: Omit<Book, 'id'>) => {
    if (!session) {
      setBooks((prev) => [...prev, { ...item, id: `${Date.now()}` }]);
      return;
    }
    try {
      const created = await createItem(session.token, item);
      setBooks((prev) => [...prev, created]);
    } catch (e) {
      handleApiError(e);
    }
  };

  const updateItem = async (id: string, patch: Partial<Book>) => {
    const before = books;
    // Mirror the server: finishedAt is set when a book first becomes finished and cleared if it moves back.
    setBooks(
      before.map((b) => {
        if (b.id !== id) return b;
        const next = { ...b, ...patch };
        if (patch.status === 'finished' && b.status !== 'finished') next.finishedAt = new Date().toISOString();
        if (patch.status && patch.status !== 'finished') next.finishedAt = null;
        return next;
      })
    );
    if (!session) return;
    try {
      const updated = await patchItem(session.token, id, {
        status: patch.status,
        rating: patch.rating,
        currentPage: patch.currentPage,
      });
      setBooks((prev) => prev.map((b) => (b.id === id ? updated : b)));
    } catch (e) {
      setBooks(before);
      handleApiError(e);
    }
  };

  const removeItem = async (id: string) => {
    const before = books;
    setBooks(before.filter((b) => b.id !== id));
    if (!session) return;
    try {
      await deleteItem(session.token, id);
    } catch (e) {
      setBooks(before);
      handleApiError(e);
    }
  };

  return { books, notice, syncing, signOut: () => {
      backToDemo();
      setNotice('');
    }, addItem, updateItem, removeItem };
}
