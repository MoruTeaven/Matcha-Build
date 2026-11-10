import type { PlatformAdapter } from '@moruteaven/mocha-core';

export const tauriAdapter: PlatformAdapter = {
  id: 'tauri',
  label: 'Tauri',
  async copyText(text: string) {
    await navigator.clipboard?.writeText(text);
  },
  now: () => Date.now(),
};
