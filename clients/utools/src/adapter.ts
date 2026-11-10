import type { PlatformAdapter } from '@moruteaven/mocha-core';

interface UtoolsApi {
  copyText?(text: string): boolean;
}

declare global {
  interface Window {
    utools?: UtoolsApi;
    mochaHost?: { platform: string };
  }
}

export const utoolsAdapter: PlatformAdapter = {
  id: 'utools',
  label: 'uTools',
  async copyText(text: string) {
    window.utools?.copyText?.(text);
  },
  now: () => Date.now(),
};
