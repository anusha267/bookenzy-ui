/**
 * Feature flags. Build-time only, so unfinished work can never be switched on by a visitor.
 * Set VITE_FEATURE_DISCOVER=true when building to enable "Find my next read".
 * Off by default for local builds; the Pages deploy workflow sets it (enabled Dec 12, 2026,
 * after the quality gate passed: recall@10 0.042 -> 0.292 on the fixed set).
 */
export const features = {
  get discover(): boolean {
    return import.meta.env.VITE_FEATURE_DISCOVER === 'true';
  },
};
