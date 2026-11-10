import { installPrimitives } from '@moruteaven/mocha-core';
import type { PropsWithChildren } from 'react';
import { taroPrimitives } from './ui/primitives';

// 端入口装配 UI 契约实现（BUILD-SPEC §3.5）
installPrimitives(taroPrimitives);

export default function App({ children }: PropsWithChildren) {
  return children;
}
