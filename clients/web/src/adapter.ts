import type { PlatformAdapter } from '@mocha/core';

export const webAdapter: PlatformAdapter = {
  id: 'web',
  label: 'Web',
  async copyText(text: string) {
    await navigator.clipboard?.writeText(text);
  },
  now: () => Date.now(),
};
