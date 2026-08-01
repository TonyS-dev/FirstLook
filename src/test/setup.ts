import { afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';

// No `globals: true` in vite.config.ts (every other test file explicitly
// imports from 'vitest'), so React Testing Library's auto-cleanup never
// triggers on its own; without this, each render() in a file leaks into the
// next test's DOM.
afterEach(cleanup);
