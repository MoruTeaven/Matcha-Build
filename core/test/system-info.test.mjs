/**
 * systemInfo 契约回归测试（node:test，零额外依赖）。
 * 与 storage.test.mjs 同法：用 TypeScript 的 transpileModule 转成 ESM 后加载。
 *
 * 守三件事：
 * - 两个变量各归各位：宿主给的拼串必须拆成 system + version，不把版本粘在系统名里；
 * - 版本只做格式归一（下划线转点、去尾 `.0`），不猜、不「友好化」；
 * - 拿不到时返回 null 交给业务侧降级，绝不抛异常。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const tmp = mkdtempSync(path.join(tmpdir(), 'mocha-system-info-test-'));
function loadModule(relativePath) {
  const source = readFileSync(path.resolve(relativePath), 'utf-8');
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const entry = path.join(tmp, `${relativePath.replace(/[\\/]/g, '_')}.mjs`);
  writeFileSync(entry, js, 'utf-8');
  return import(pathToFileURL(entry).href);
}

const {
  createSystemInfo,
  detectBrowserSystemInfo,
  normalizeSystemName,
  parseSystemString,
  parseUserAgent,
} = await loadModule('core/src/platform/system-info.ts');

test('normalizeSystemName 收敛各宿主叫法，认不出的返回 null', () => {
  assert.equal(normalizeSystemName('android'), 'Android');
  assert.equal(normalizeSystemName('Win32'), 'Windows');
  assert.equal(normalizeSystemName('darwin'), 'macOS');
  assert.equal(normalizeSystemName('Mac OS X'), 'macOS');
  assert.equal(normalizeSystemName('OpenHarmony'), 'HarmonyOS');
  assert.equal(normalizeSystemName('FreeBSD'), null);
  assert.equal(normalizeSystemName(''), null);
});

test('parseSystemString 把「系统 + 版本」拼串拆成两个变量', () => {
  assert.deepEqual(parseSystemString('Android 11'), { system: 'Android', version: '11' });
  assert.deepEqual(parseSystemString('iOS 16.0'), { system: 'iOS', version: '16' });
  assert.deepEqual(parseSystemString('OpenHarmony 5.0'), { system: 'HarmonyOS', version: '5' });
  assert.deepEqual(parseSystemString('Windows 10.0.22631'), {
    system: 'Windows',
    version: '10.0.22631',
  });
  // iOS UA 的版本写的是下划线
  assert.deepEqual(parseSystemString('Mac OS X 10_15_7'), { system: 'macOS', version: '10.15.7' });
  // 没有版本段时留空串，不编数字
  assert.deepEqual(parseSystemString('Windows'), { system: 'Windows', version: '' });
  assert.deepEqual(parseSystemString('Android'), { system: 'Android', version: '' });
});

test('parseSystemString 对空值与不认识的系统给 null', () => {
  assert.equal(parseSystemString(''), null);
  assert.equal(parseSystemString('   '), null);
  assert.equal(parseSystemString(null), null);
  assert.equal(parseSystemString(undefined), null);
  assert.equal(parseSystemString('Nintendo Switch'), null);
});

test('parseUserAgent 从 UA 粗判系统', () => {
  const android =
    'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';
  assert.deepEqual(parseUserAgent(android), { system: 'Android', version: '13' });

  const iphone =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
  assert.deepEqual(parseUserAgent(iphone), { system: 'iOS', version: '17.4' });

  const windows =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
  assert.deepEqual(parseUserAgent(windows), { system: 'Windows', version: '10' });

  const mac =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
  assert.deepEqual(parseUserAgent(mac), { system: 'macOS', version: '10.15.7' });

  // 鸿蒙 ArkWeb 的 UA 同时含 Linux / Android 字样，必须以 OpenHarmony 为准
  const harmony =
    'Mozilla/5.0 (Phone; OpenHarmony 5.0) AppleWebKit/537.36 (KHTML, like Gecko) ArkWeb/4.1.6.1 Mobile';
  assert.deepEqual(parseUserAgent(harmony), { system: 'HarmonyOS', version: '5' });

  assert.equal(parseUserAgent(''), null);
  assert.equal(parseUserAgent(null), null);
});

test('detectBrowserSystemInfo 优先 Client Hints，UA 兜底', async () => {
  const fromHints = await detectBrowserSystemInfo({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0',
    userAgentData: {
      platform: 'Windows',
      getHighEntropyValues: async () => ({ platformVersion: '10.0.22631' }),
    },
  });
  assert.deepEqual(fromHints, { system: 'Windows', version: '10.0.22631' });

  // 没有 UA-CH：退回 UA（Chrome 冻结的场景下版本只能是 UA 里那个）
  const fromUaOnly = await detectBrowserSystemInfo({
    userAgent:
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
  });
  assert.deepEqual(fromUaOnly, { system: 'Android', version: '10' });

  // 隐私模式抛错：降级到 UA 而不是整个能力失效
  const fallback = await detectBrowserSystemInfo({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Safari/604.1',
    userAgentData: {
      platform: 'iOS',
      getHighEntropyValues: async () => {
        throw new Error('denied');
      },
    },
  });
  assert.deepEqual(fallback, { system: 'iOS', version: '17.4' });

  // 鸿蒙：UA-CH 的 platform 可能仍报 Android，以 UA 为准
  const harmony = await detectBrowserSystemInfo({
    userAgent: 'Mozilla/5.0 (Phone; OpenHarmony 5.0) ArkWeb/4.1.6.1 Mobile',
    userAgentData: {
      platform: 'Android',
      getHighEntropyValues: async () => ({ platformVersion: '12' }),
    },
  });
  assert.deepEqual(harmony, { system: 'HarmonyOS', version: '5' });

  // 什么都没有：返回 null，交给业务侧降级
  assert.equal(await detectBrowserSystemInfo({}), null);
});

test('createSystemInfo 把读取函数包成能力，读取失败返回 null', async () => {
  const sync = createSystemInfo(() => ({ system: 'Android', version: '11' }));
  assert.equal(sync.id, 'systemInfo');
  assert.deepEqual(await sync.getSystemInfo(), { system: 'Android', version: '11' });

  let calls = 0;
  const asyncReader = createSystemInfo(async () => {
    calls += 1;
    return null;
  });
  assert.equal(await asyncReader.getSystemInfo(), null);
  assert.equal(calls, 1);

  const broken = createSystemInfo(() => {
    throw new Error('宿主不支持');
  });
  assert.equal(await broken.getSystemInfo(), null);
});
