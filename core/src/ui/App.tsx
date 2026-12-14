import { useEffect, useState } from 'react';
import { buildGreeting } from '../domain/greeting';
import type { PlatformAdapter } from '../platform/adapter';
import type { SystemInfo } from '../platform/system-info';
import { Stack, Text, Button, Box } from './primitives';

/**
 * 共享主界面：只用语义组件（BUILD-SPEC §3.5），
 * 由各端的 primitives 实现翻译成 div/View。
 */
export function App({ adapter }: { adapter: PlatformAdapter }) {
  const [count, setCount] = useState(0);
  const [stored, setStored] = useState<string>('—');
  const [storageReady, setStorageReady] = useState(false);
  const [linkOpened, setLinkOpened] = useState(false);
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);

  // 能力探针：取不到 storage 时禁用演示区，业务侧降级
  const storage = adapter.capabilities.get('storage');
  const opener = adapter.capabilities.get('opener');
  const systemInfoCapability = adapter.capabilities.get('systemInfo');
  useEffect(() => {
    if (!systemInfoCapability) return;
    void systemInfoCapability.getSystemInfo().then(setSystemInfo);
  }, [systemInfoCapability]);

  useEffect(() => {
    setStorageReady(storage != null);
    if (storage) {
      void storage.get<string>('count').then((value) => setStored(value ?? '—'));
    }
  }, [storage]);

  async function handleSave() {
    if (!storage) return;
    // 用 namespace 隔离，避免和其它功能的 key 撞车
    const store = storage.namespace('demo');
    await store.set('count', count);
    setStored(String(count));
  }

  async function handleLoad() {
    if (!storage) return;
    const value = await storage.namespace('demo').get<number>('count');
    if (value != null) setCount(value);
    setStored(value == null ? '—' : String(value));
  }

  async function handleClear() {
    if (!storage) return;
    await storage.namespace('demo').remove('count');
    setStored('—');
  }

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

      {storageReady ? (
        <Box style={{ border: '1px solid #d1d5db', padding: 16 }}>
          <Text size="caption" color="#6b7280">数据存储演示（KV，已存值：{stored}）</Text>
          <Button onPress={handleSave}>保存计数</Button>
          <Button onPress={handleLoad}>读取计数</Button>
          <Button onPress={handleClear}>删除</Button>
        </Box>
      ) : (
        <Text size="caption" color="#9ca3af">当前端不支持数据存储，演示已隐藏。</Text>
      )}

      <Box style={{ border: '1px solid #d1d5db', padding: 16 }}>
        <Text size="caption" color="#6b7280">外部链接演示（交给系统默认浏览器）</Text>
        {opener ? (
          <Button
            onPress={async () => {
              await opener.openExternal('https://example.com/mocha');
              setLinkOpened(true);
            }}
          >
            在浏览器打开链接
          </Button>
        ) : (
          <Text size="caption" color="#9ca3af">当前端不支持打开外部链接，演示已隐藏。</Text>
        )}
        {linkOpened ? (
          <Text size="caption" color="#16a34a">已交给系统默认浏览器打开。</Text>
        ) : null}
      </Box>

      <Box style={{ border: '1px solid #d1d5db', padding: 16 }}>
        <Text size="caption" color="#6b7280">系统信息演示（系统与版本是两个变量）</Text>
        {systemInfo ? (
          <Text>
            系统：{systemInfo.system}　版本：{systemInfo.version || '未知'}
          </Text>
        ) : (
          <Text size="caption" color="#9ca3af">当前端拿不到系统信息，演示已隐藏。</Text>
        )}
      </Box>

      <Text size="caption" color="#6b7280">
        版本 {__APP_VERSION__} · 平台 {__PLATFORM__}
      </Text>
    </Stack>
  );
}
