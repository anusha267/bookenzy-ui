import React, { useState } from 'react';
import ProgressBar from './ProgressBar';

interface Props {
  year: number;
  goal: number | null;
  finished: number;
  undatedFinished: number;
  onSet: (n: number) => void;
  onClear: () => void;
}

export default function ReadingGoal({ year, goal, finished, undatedFinished, onSet, onClear }: Props) {
  const [input, setInput] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseInt(input, 10);
    if (Number.isInteger(n) && n > 0) {
      onSet(n);
      setInput('');
    }
  };
  return (
    <section aria-label="Reading goal" className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{year} reading goal</h2>
        {goal !== null && (
          <button type="button" onClick={onClear} className="text-sm text-slate-400 hover:text-red-600">
            Clear goal
          </button>
        )}
      </div>
      {goal === null ? (
        <form onSubmit={submit} aria-label="Set reading goal" className="flex flex-wrap items-center gap-2">
          <label className="text-sm text-slate-600" htmlFor="goal-input">
            How many books do you want to read this year?
          </label>
          <input
            id="goal-input"
            aria-label="Goal in books"
            type="number"
            min={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="w-24 rounded border border-slate-300 px-2 py-1"
          />
          <button type="submit" className="rounded bg-indigo-700 px-3 py-1 text-sm font-medium text-white hover:bg-indigo-800">
            Set goal
          </button>
        </form>
      ) : (
        <>
          <ProgressBar value={finished} max={goal} label="Reading goal progress" />
          <p className="mt-2 text-sm text-slate-600">
            {finished} of {goal} books finished this year
            {finished >= goal ? '. Goal reached!' : ''}
          </p>
          {undatedFinished > 0 && (
            <p className="mt-1 text-xs text-slate-400">
              {undatedFinished} more finished, completion {undatedFinished === 1 ? 'date' : 'dates'} unknown, not counted for {year}.
            </p>
          )}
        </>
      )}
    </section>
  );
}
