import { lazy, Suspense, useState } from 'react';
import { computeGoalProgress, computeStats, countUndatedFinished } from './books';
import AuthPanel from './AuthPanel';
import AddBook from './components/AddBook';
import ReadingGoal from './components/ReadingGoal';
import Shelves from './components/Shelves';
import StatsPanel from './components/StatsPanel';
import { useGoal } from './hooks/useGoal';
import { useSession } from './hooks/useSession';
import { useShelf } from './hooks/useShelf';
import { exportShelfAsJson } from './exportShelf';
import { features } from './features';

// Lazy so the discover code (and its embedding worker) stays out of the main bundle while the
// flag is off: the chunk is fetched only when VITE_FEATURE_DISCOVER was on at build time.
const DiscoverSection = lazy(() => import('./discover/ui/DiscoverSection'));

function App() {
  const { session, signIn, signOut } = useSession();
  const shelf = useShelf(session, signOut);
  const goal = useGoal();
  const [filter, setFilter] = useState('');

  const { books } = shelf;
  const goalYear = new Date().getFullYear();

  return (
    <div className="min-h-screen bg-stone-50 text-slate-800">
      <header className="bg-indigo-700 text-white">
        <div className="mx-auto max-w-5xl px-4 py-6">
          <h1 className="text-3xl font-bold">Bookenzy</h1>
          <p className="text-indigo-100">Track what you want to read, what you are reading, and what you finished.</p>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {session ? (
          <div className="mb-6 flex items-center justify-between rounded border border-green-300 bg-green-50 p-3 text-sm">
            <span>
              Signed in as <strong>{session.username}</strong>. Your shelf is synced to your account.
              {shelf.syncing && ' Loading your shelf (the free server may be waking up)…'}
            </span>
            <button
              type="button"
              onClick={shelf.signOut}
              className="text-indigo-700 underline"
            >
              Sign out
            </button>
          </div>
        ) : (
          <>
            <p className="mb-6 rounded border border-amber-300 bg-amber-50 p-3 text-sm">
              Demo mode: your shelf is saved in this browser only. Sign in below to sync it to your account.
            </p>
            <AuthPanel onSignedIn={signIn} />
          </>
        )}
        {shelf.notice && (
          <p role="alert" className="mb-6 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">
            {shelf.notice}
          </p>
        )}

        <ReadingGoal
          year={goalYear}
          goal={goal.goal}
          finished={computeGoalProgress(books, goalYear)}
          undatedFinished={countUndatedFinished(books)}
          onSet={goal.set}
          onClear={goal.clear}
        />

        <AddBook onAdd={shelf.addItem} />

        {features.discover && (
          <Suspense fallback={null}>
            <DiscoverSection />
          </Suspense>
        )}

        <StatsPanel stats={computeStats(books)} />

        <div className="mb-6 flex gap-2">
          <input
            aria-label="Filter shelf"
            placeholder="Filter your shelf by title or author"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="flex-1 rounded border border-slate-300 px-3 py-2"
          />
          <button type="button" onClick={() => exportShelfAsJson(books)} className="rounded border border-indigo-700 px-4 py-2 text-indigo-700 hover:bg-indigo-50">
            Export JSON
          </button>
        </div>

        <Shelves books={books} filter={filter} onUpdate={shelf.updateItem} onRemove={shelf.removeItem} />
      </main>
    </div>
  );
}

export default App;
