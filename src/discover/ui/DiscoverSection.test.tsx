import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import DiscoverSection from './DiscoverSection';
import type { DiscoverResponse } from '../discoverFlow';
import type { Embedder } from '../rerank/embedder';

const response = (over: Partial<DiscoverResponse> = {}): DiscoverResponse => ({
  items: [
    {
      candidate: {
        key: '/works/OL1W',
        title: 'The Cosy Bookshop',
        author: 'Jane Doe',
        year: 2019,
        pages: 240,
        subjects: ['cozy mysteries'],
        places: ['Ireland'],
        coverId: 123,
      },
      reasons: ["Matches your 'cosy' mood: tagged 'cozy mysteries' on Open Library."],
    },
  ],
  total: 1,
  semanticUsed: false,
  assumptions: ["Mood 'cosy' -> subject 'cozy mysteries': our own rule."],
  ...over,
});

const renderSection = (runDiscover: any = vi.fn(async () => response()), makeEmbedder?: () => Embedder) =>
  render(<DiscoverSection runDiscover={runDiscover} makeEmbedder={makeEmbedder} />);

describe('DiscoverSection', () => {
  test('renders the labelled form and submit button', () => {
    renderSection();
    expect(screen.getByRole('heading', { name: /find my next read/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Mood')).toBeInTheDocument();
    expect(screen.getByLabelText('Setting')).toBeInTheDocument();
    expect(screen.getByLabelText('Length')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Find books' })).toBeInTheDocument();
  });

  test('an empty submit asks for input and calls nothing', async () => {
    const runDiscover = vi.fn();
    renderSection(runDiscover);
    await userEvent.click(screen.getByRole('button', { name: 'Find books' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tell me a mood, a setting or a length first.');
    expect(runDiscover).not.toHaveBeenCalled();
  });

  test('a search shows results with grounded reasons and the labelled assumptions', async () => {
    const runDiscover = vi.fn(async () => response());
    renderSection(runDiscover);
    await userEvent.type(screen.getByLabelText('Mood'), 'cosy');
    await userEvent.click(screen.getByRole('button', { name: 'Find books' }));
    expect(await screen.findByText('The Cosy Bookshop (2019)')).toBeInTheDocument();
    expect(screen.getByText(/tagged 'cozy mysteries'/)).toBeInTheDocument();
    expect(screen.getByText(/our own rule/)).toBeInTheDocument();
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(runDiscover).toHaveBeenCalledWith({ vibe: { mood: 'cosy', setting: '', length: '' } }, {});
  });

  test('a search failure shows an alert', async () => {
    const runDiscover = vi.fn(async () => {
      throw new Error('Open Library returned 503');
    });
    renderSection(runDiscover);
    await userEvent.type(screen.getByLabelText('Mood'), 'cosy');
    await userEvent.click(screen.getByRole('button', { name: 'Find books' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Search failed: Open Library returned 503');
  });

  test('the AI tap is explicit, creates the embedder once and re-runs with it', async () => {
    const runDiscover = vi.fn(async (_req: any, deps: any) => response({ semanticUsed: !!deps.embedder }));
    const embedder: Embedder = { embed: vi.fn(), status: () => 'ready', dispose: vi.fn() };
    const makeEmbedder = vi.fn(() => embedder);
    renderSection(runDiscover, makeEmbedder);
    // No AI button before the first results.
    expect(screen.queryByRole('button', { name: /improve the order/i })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Mood'), 'cosy');
    await userEvent.click(screen.getByRole('button', { name: 'Find books' }));
    const aiButton = await screen.findByRole('button', { name: /improve the order/i });
    expect(makeEmbedder).not.toHaveBeenCalled();
    await userEvent.click(aiButton);
    await waitFor(() => expect(makeEmbedder).toHaveBeenCalledTimes(1));
    expect(runDiscover).toHaveBeenLastCalledWith(expect.anything(), { embedder });
    // After a semantic run the button is gone.
    await waitFor(() => expect(screen.queryByRole('button', { name: /improve the order/i })).not.toBeInTheDocument());
  });

  test('the fallback reason is shown when the semantic step could not run', async () => {
    const runDiscover = vi.fn(async () => response({ fallbackReason: 'The on-device ranking was unavailable (boom): showing rule-based results.' }));
    renderSection(runDiscover);
    await userEvent.type(screen.getByLabelText('Mood'), 'cosy');
    await userEvent.click(screen.getByRole('button', { name: 'Find books' }));
    expect(await screen.findByText(/showing rule-based results/)).toBeInTheDocument();
  });

  test('an empty result says so', async () => {
    const runDiscover = vi.fn(async () => response({ items: [], total: 0 }));
    renderSection(runDiscover);
    await userEvent.type(screen.getByLabelText('Mood'), 'cosy');
    await userEvent.click(screen.getByRole('button', { name: 'Find books' }));
    expect(await screen.findByText(/No books matched/)).toBeInTheDocument();
  });
});
