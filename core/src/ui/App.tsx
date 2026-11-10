import { useState } from 'react';
import { buildGreeting } from '../domain/greeting';
import type { PlatformAdapter } from '../platform/adapter';
import { Stack, Text, Button } from './primitives';

/**
 * 共享主界面：只用语义组件（BUILD-SPEC §3.5），
 * 由各端的 primitives 实现翻译成 div/View。
 */
export function App({ adapter }: { adapter: PlatformAdapter }) {
  const [count, setCount] = useState(0);

  return (
    <Stack
      direction="column"
      padding={48}
      gap={16}
      style={{ maxWidth: 640, margin: '0 auto', color: '#1f2937', lineHeight: 1.7 }}
    >
      <Text size="title">{buildGreeting(adapter.label)}</Text>
      <Text>一个 core，五个端。构建由 matcha 统一编排。</Text>
      <Button onPress={() => setCount((value) => value + 1)}>点击计数：{count}</Button>
      <Text size="caption" color="#6b7280">
        版本 {__APP_VERSION__} · 平台 {__PLATFORM__}
      </Text>
    </Stack>
  );
}
