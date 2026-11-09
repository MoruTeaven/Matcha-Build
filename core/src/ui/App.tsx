import { useState } from 'react';
import { buildGreeting } from '../domain/greeting';
import type { PlatformAdapter } from '../platform/adapter';

const styles = {
  main: {
    fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    padding: '48px 40px',
    maxWidth: 640,
    margin: '0 auto',
    color: '#1f2937',
    lineHeight: 1.7,
  },
  meta: {
    color: '#6b7280',
    fontSize: 14,
  },
  button: {
    padding: '8px 16px',
    border: '1px solid #d1d5db',
    borderRadius: 8,
    background: '#fff',
    cursor: 'pointer',
  },
} as const;

export function App({ adapter }: { adapter: PlatformAdapter }) {
  const [count, setCount] = useState(0);

  return (
    <main style={styles.main}>
      <h1>{buildGreeting(adapter.label)}</h1>
      <p>一个 core，五个端。构建由 matcha 统一编排。</p>
      <button style={styles.button} onClick={() => setCount((value) => value + 1)}>
        点击计数：{count}
      </button>
      <p style={styles.meta}>
        版本 {__APP_VERSION__} · 平台 {__PLATFORM__}
      </p>
    </main>
  );
}
