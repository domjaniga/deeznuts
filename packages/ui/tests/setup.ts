import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest has no globals, so Testing Library's automatic cleanup is wired up here.
afterEach(() => {
  cleanup();
  window.location.hash = '';
});
