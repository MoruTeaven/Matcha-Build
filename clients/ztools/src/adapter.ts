import type { PlatformAdapter } from '@moruteaven/mocha-core';

interface ZtoolsApi {
  copyText?(text: string): boolean;
}

declare global {
  interface Window {
    ztools?: ZtoolsApi;
    mochaHost?: { platform: string };
  }
}

export const ztoolsAdapter: PlatformAdapter = {
  id: 'ztools',
  label: 'ZTools',
  async copyText(text: string) {
    window.ztools?.copyText?.(text);
  },
  now: () => Date.now(),
};
