/**
 * Feature flags. Build-time only, so unfinished work can never be switched on by a visitor.
 * Set VITE_FEATURE_DISCOVER=true when building to enable "Find my next read".
 * Off by default; the feature stays invisible until it is complete.
 */
export const features = {
  get discover(): boolean {
    return import.meta.env.VITE_FEATURE_DISCOVER === 'true';
  },
};
