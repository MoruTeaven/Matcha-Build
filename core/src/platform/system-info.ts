/**
 * 系统信息能力契约（运行时能力，归应用 core；见 docs/PLUGIN-STANDARD.md §10.7）。
 *
 * 只抽象两个变量：`system`（归一化系统名）与 `version`（系统版本）。
 * 刻意不返回 "Android 11" 这种拼串——各端本来就各写各的（"Android 11" / "iOS 16.0" /
 * "Windows 10.0.22631"），合在一起业务侧还得再拆一遍，拆错就是脏数据。
 *
 * 设计约束：
 * - 版本原样保留宿主格式，不做「友好化」：Windows 内核 10.0.22631 才是 11，但把内核
 *   版本映射成市场名要维护一张随时过期的表，宁可不做；
 * - 宿主给不出可信版本时 `version` 为空字符串，不编一个看起来像真的数字；
 * - 本端完全无法判定时 `getSystemInfo()` 返回 null，由业务侧降级，不抛异常。
 *
 * 本文件只做纯逻辑（字符串/结构映射），不 import 任何平台 SDK：浏览器内核宿主
 * （Web / Taro H5 / 鸿蒙 ArkWeb）用 `detectBrowserSystemInfo`，桌面宿主用各自桥接。
 */

/** 归一化系统名（新增系统在这里加一项，并同步 NAME_ALIASES） */
export type SystemName =
  | 'Android'
  | 'iOS'
  | 'Windows'
  | 'macOS'
  | 'Linux'
  | 'HarmonyOS';

/** 系统信息：就这两个变量 */
export interface SystemInfo {
  /** 归一化系统名 */
  system: SystemName;
  /** 系统版本，宿主原样格式；宿主无法给出可信版本时为空字符串 */
  version: string;
}

/** 系统信息能力 */
export interface SystemInfoCapability {
  readonly id: 'systemInfo';
  /** 取系统与版本；本端无法判定时返回 null，绝不抛异常 */
  getSystemInfo(): Promise<SystemInfo | null>;
}

/** 各端只需实现这一个读取函数，工厂负责包成能力（与 createStorage 同一套分工） */
export type SystemInfoReader = () => SystemInfo | null | Promise<SystemInfo | null>;

export function createSystemInfo(read: SystemInfoReader): SystemInfoCapability {
  return {
    id: 'systemInfo',
    async getSystemInfo() {
      try {
        return await read();
      } catch {
        // 宿主 API 抛错（权限、版本不支持、隐私模式）一律按「拿不到」处理
        return null;
      }
    },
  };
}

/**
 * 系统名别名字典：把各宿主自己的叫法收敛到 SystemName。
 * key 必须是小写、空格压成一个的形式（见 cleanName）。
 */
const NAME_ALIASES: Readonly<Record<string, SystemName>> = {
  android: 'Android',
  'android os': 'Android',
  ios: 'iOS',
  ipados: 'iOS',
  iphone: 'iOS',
  ipad: 'iOS',
  windows: 'Windows',
  'windows nt': 'Windows',
  'windows phone': 'Windows',
  win: 'Windows',
  win32: 'Windows',
  mac: 'macOS',
  macos: 'macOS',
  'mac os': 'macOS',
  'mac os x': 'macOS',
  darwin: 'macOS',
  linux: 'Linux',
  harmonyos: 'HarmonyOS',
  openharmony: 'HarmonyOS',
  ohos: 'HarmonyOS',
};

function cleanName(raw: string): string {
  return raw.trim().replace(/[\s_]+/g, ' ').toLowerCase();
}

/** 归一化系统名；不认识返回 null（宁可不认，不经猜） */
export function normalizeSystemName(raw: string): SystemName | null {
  return NAME_ALIASES[cleanName(raw)] ?? null;
}

/** 版本串归一化：下划线转点（iOS UA 写 16_0），去掉末尾多余的点与 ".0" 段 */
function normalizeVersion(raw: string): string {
  const token = (raw.split(/[\s(；;，,]/)[0] ?? '').replace(/_/g, '.').replace(/\.+$/, '');
  // "13.0.0" → "13"、"16.0" → "16"；"10.0.22631" 不受影响
  return token.replace(/(?:\.0)+$/, '');
}

/**
 * 解析宿主给的「系统 + 版本」拼串，如 "Android 11" / "iOS 16.0" /
 * "OpenHarmony 5.0" / "Windows 10.0.22631" / "Mac OS X 10_15_7"。
 * 没有版本段（"Windows"、"Android"）时 version 为空字符串。
 */
export function parseSystemString(raw: string | null | undefined): SystemInfo | null {
  if (!raw) return null;
  const text = raw.trim().replace(/\s+/g, ' ');
  if (!text) return null;

  // 版本从第一个数字开始，它前面就是系统名（"Windows NT 10.0" 的 NT 归系统名）
  const digitAt = text.search(/\d/);
  const head = digitAt === -1 ? text : text.slice(0, digitAt).trim();
  const tail = digitAt === -1 ? '' : text.slice(digitAt);

  const system = normalizeSystemName(head) ?? normalizeSystemName(text);
  if (!system) return null;
  return { system, version: normalizeVersion(tail) };
}

/** 浏览器内核宿主的最小结构：只用到 navigator 上这两块，方便测试注入假对象 */
export interface BrowserSystemSource {
  userAgent?: string;
  /** Client Hints（Chromium 系专有）：platform 如 "Android" / "Windows" / "macOS" */
  userAgentData?: {
    platform?: string;
    getHighEntropyValues?(hints: string[]): Promise<{ platformVersion?: string }>;
  };
}

/**
 * 从 User-Agent 粗判系统（纯函数）。
 *
 * 只做兜底：UA 上的版本会被浏览器主动冻结——Chrome 110+ 把所有 Android ≥10
 * 一律报成 `Android 10`，Safari / WKWebView 的 macOS 永远是 `10_15_7`。
 * 能拿到 Client Hints 时优先走 `detectBrowserSystemInfo`。
 */
export function parseUserAgent(userAgent: string | null | undefined): SystemInfo | null {
  if (!userAgent) return null;
  const ua = userAgent;

  // 鸿蒙 ArkWeb 的 UA 同时带 Linux / Android 字样，必须先判
  const harmony = /(?:OpenHarmony|HarmonyOS)\s*([\d.]*)/i.exec(ua);
  if (harmony) return { system: 'HarmonyOS', version: normalizeVersion(harmony[1] ?? '') };

  const android = /Android\s+([\d.]+)/i.exec(ua);
  if (android) return { system: 'Android', version: normalizeVersion(android[1] ?? '') };
  if (/Android/i.test(ua)) return { system: 'Android', version: '' };

  if (/iPhone|iPad|iPod/i.test(ua)) {
    // "CPU iPhone OS 17_4 like Mac OS X"
    const ios = /OS\s+(\d+[_.]\d+(?:[_.]\d+)?)/.exec(ua);
    return { system: 'iOS', version: normalizeVersion(ios?.[1] ?? '') };
  }

  const windows = /Windows NT\s+([\d.]+)/i.exec(ua);
  if (windows) return { system: 'Windows', version: normalizeVersion(windows[1] ?? '') };

  const mac = /Mac OS X\s+(\d+[_.]\d+(?:[_.]\d+)?)/i.exec(ua);
  if (mac) return { system: 'macOS', version: normalizeVersion(mac[1] ?? '') };

  if (/Linux|X11/i.test(ua)) return { system: 'Linux', version: '' };

  return null;
}

function defaultBrowserSource(): BrowserSystemSource {
  const nav = (globalThis as { navigator?: BrowserSystemSource }).navigator;
  return nav ?? {};
}

/**
 * 浏览器内核宿主的系统探测：Client Hints 优先（版本是真的），UA 兜底。
 * 供 Web、Taro H5、鸿蒙 ArkWeb 复用；拿不到时返回 null。
 */
export async function detectBrowserSystemInfo(
  source: BrowserSystemSource = defaultBrowserSource(),
): Promise<SystemInfo | null> {
  const fromUa = parseUserAgent(source.userAgent);

  // 鸿蒙 ArkWeb 的 UA-CH platform 可能仍报 Android，UA 里的 OpenHarmony 更可信
  if (fromUa?.system === 'HarmonyOS') return fromUa;

  const data = source.userAgentData;
  if (data?.getHighEntropyValues) {
    try {
      const { platformVersion } = await data.getHighEntropyValues(['platformVersion']);
      const system = normalizeSystemName(data.platform ?? '');
      // Windows 给 "10.0.22631"、Android 给 "13.0.0"；Linux 通常给空串
      if (system) return { system, version: normalizeVersion(platformVersion ?? '') };
    } catch {
      // 隐私模式 / 权限拒绝：降级到 UA
    }
  }

  return fromUa;
}
