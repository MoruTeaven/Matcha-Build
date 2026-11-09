import type { PlatformAdapter } from '@mocha/core';

export const tauriAdapter: PlatformAdapter = {
  id: 'tauri',
  label: 'Tauri',
  async copyText(text: string) {
    await navigator.clipboard?.writeText(text);
  },
  now: () => Date.now(),
};
