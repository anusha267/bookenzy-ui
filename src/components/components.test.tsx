import { vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Stars from './Stars';
import AddBook from './AddBook';
import ReadingGoal from './ReadingGoal';
import { exportShelfAsJson } from '../exportShelf';

test('Stars: clicking the current rating clears it, another star sets it', () => {
  const onChange = vi.fn();
  render(<Stars value={3} onChange={onChange} />);
  fireEvent.click(screen.getByLabelText('3 stars'));
  fireEvent.click(screen.getByLabelText('5 stars'));
  expect(onChange.mock.calls).toEqual([[0], [5]]);
});

test('ReadingGoal: clear goal button calls onClear and goal reached is announced', () => {
  const onClear = vi.fn();
  render(<ReadingGoal year={2026} goal={2} finished={2} undatedFinished={0} onSet={() => {}} onClear={onClear} />);
  expect(screen.getByText(/goal reached/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /clear goal/i }));
  expect(onClear).toHaveBeenCalled();
});

test('ReadingGoal: ignores zero and non-numeric goals', () => {
  const onSet = vi.fn();
  render(<ReadingGoal year={2026} goal={null} finished={0} undatedFinished={0} onSet={onSet} onClear={() => {}} />);
  fireEvent.change(screen.getByLabelText('Goal in books'), { target: { value: '0' } });
  fireEvent.submit(screen.getByRole('form', { name: /set reading goal/i }));
  expect(onSet).not.toHaveBeenCalled();
});

test('AddBook: picking a search result adds it with its metadata and clears the form', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ docs: [{ key: '/works/1', title: 'Dune', author_name: ['Frank Herbert'], cover_i: 7, first_publish_year: 1965, number_of_pages_median: 412 }] }),
  })) as any;
  const onAdd = vi.fn();
  render(<AddBook onAdd={onAdd} />);
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Dune' } });
  fireEvent.click(await screen.findByRole('button', { name: /dune/i }, { timeout: 2000 }));
  expect(onAdd).toHaveBeenCalledWith({ title: 'Dune', author: 'Frank Herbert', status: 'want', rating: 0, coverId: 7, pages: 412, year: 1965 });
  expect(screen.getByLabelText('Title')).toHaveValue('');
  expect(screen.queryByRole('list', { name: /search results/i })).not.toBeInTheDocument();
  globalThis.fetch = realFetch;
});

test('AddBook: shows a fallback message when search fails and still adds by hand', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })) as any;
  const onAdd = vi.fn();
  render(<AddBook onAdd={onAdd} />);
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: ' Emma ' } });
  fireEvent.change(screen.getByLabelText('Author'), { target: { value: 'Jane Austen' } });
  expect(await screen.findByText(/book search is unavailable/i, {}, { timeout: 2000 })).toBeInTheDocument();
  fireEvent.submit(screen.getByRole('form', { name: /add a book/i }));
  expect(onAdd).toHaveBeenCalledWith({ title: 'Emma', author: 'Jane Austen', status: 'want', rating: 0 });
  globalThis.fetch = realFetch;
});

test('exportShelfAsJson downloads the shelf as bookenzy-shelf.json', () => {
  let blob: Blob | undefined;
  (URL as any).createObjectURL = vi.fn((b: Blob) => ((blob = b), 'blob:x'));
  (URL as any).revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  exportShelfAsJson([{ id: '1', title: 'T', author: 'A', status: 'want', rating: 0 }]);
  expect(click).toHaveBeenCalled();
  expect(blob?.type).toBe('application/json');
  click.mockRestore();
});
