import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Garante scrollTo no jsdom
Object.defineProperty(window, 'scrollTo', {
  value: () => {},
  writable: true,
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});
