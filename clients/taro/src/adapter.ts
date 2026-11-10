import { setClipboardData } from '@tarojs/taro';
import type { PlatformAdapter } from '@moruteaven/mocha-core';

export const taroAdapter: PlatformAdapter = {
  id: 'taro',
  label: '小程序',
  async copyText(text: string) {
    await setClipboardData({ data: text });
  },
  now: () => Date.now(),
};
