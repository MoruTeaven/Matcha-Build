/**
 * Taro 端的系统信息能力实现（systemInfo）。
 *
 * 小程序（微信 / 抖音）：`getDeviceInfo()` 的 `system` 是一个「系统 + 版本」拼串
 * （"Android 11" / "iOS 16.0" / "Windows 10.0.22631"），交给 core 的
 * `parseSystemString` 拆成 system + version 两个变量；`getSystemInfoSync()` 已在小程序侧
 * 废弃，只在拿不到 `getDeviceInfo` 的旧基础库上兜底。
 *
 * H5：没有宿主 API，走浏览器内核探测（Client Hints 优先，UA 兜底），
 * 与 Web 端是同一份实现（core 的 `detectBrowserSystemInfo`）。
 */
import Taro from '@tarojs/taro';
import {
  detectBrowserSystemInfo,
  parseSystemString,
  type SystemInfo,
} from '@moruteaven/mocha-core';

/** 小程序：取宿主给的拼串并拆成两个变量；拿不到返回 null */
export function miniSystemInfo(): SystemInfo | null {
  try {
    const info = Taro.getDeviceInfo?.();
    const parsed = parseSystemString(info?.system);
    if (parsed) return parsed;
  } catch {
    // 旧基础库没有 getDeviceInfo：往下兜底
  }

  try {
    return parseSystemString(Taro.getSystemInfoSync().system);
  } catch {
    return null;
  }
}

/** H5：浏览器内核探测，与 Web 端同一份逻辑 */
export function h5SystemInfo(): Promise<SystemInfo | null> {
  return detectBrowserSystemInfo();
}
