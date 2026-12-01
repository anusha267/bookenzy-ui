import { vi } from 'vitest';
import { features } from './features';

afterEach(() => vi.unstubAllEnvs());

test('discover is off by default', () => {
  expect(features.discover).toBe(false);
});

test('discover turns on only for the exact string "true"', () => {
  vi.stubEnv('VITE_FEATURE_DISCOVER', 'true');
  expect(features.discover).toBe(true);
  vi.stubEnv('VITE_FEATURE_DISCOVER', '1');
  expect(features.discover).toBe(false);
  vi.stubEnv('VITE_FEATURE_DISCOVER', 'false');
  expect(features.discover).toBe(false);
});

test('the app shows no discover UI while the flag is off', async () => {
  const { render, screen } = await import('@testing-library/react');
  const { default: App } = await import('./App');
  window.localStorage.clear();
  render(<App />);
  expect(screen.queryByText(/find my next read/i)).not.toBeInTheDocument();
});
