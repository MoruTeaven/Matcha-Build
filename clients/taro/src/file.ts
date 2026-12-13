/**
 * Taro 端的文件能力实现。
 *
 * ## 为什么不直接对接 Taro 的「统一 API」
 *
 * Taro 的文件类 API 只有名字统一，各端实现差异极大，且 H5 端是空壳：
 *
 * | API | 微信小程序 | Taro H5 |
 * | --- | --- | --- |
 * | `chooseMessageFile` | 支持（仅聊天记录） | `permanentlyNotSupport` |
 * | `saveFileToDisk` | 支持（仅 PC 微信） | `temporarilyNotSupport` |
 * | `shareFileMessage` | 支持 | `temporarilyNotSupport` |
 * | `getFileSystemManager` | 支持 | `temporarilyNotSupport` |
 *
 * 更糟的是空壳在**生产环境假装成功**——`taro-h5/dist/index.esm.js:193,233`
 * 里两个 `NotSupport` helper 都是 `NODE_ENV === 'production'` 时
 * `return handle.success({ errMsg: '不支持 API' })`，只有开发环境才走 fail。
 * 也就是说直接调 Taro 统一 API，上线后点「导出」会弹成功、文件却没生成。
 *
 * 因此这里按 `getEnv()` 分派：H5 用浏览器原生 API，微信小程序用微信专有 API，
 * 都不用那个会假成功的统一层。抖音小程序没有任何对应 API，不注册。
 */
import Taro from '@tarojs/taro';
import type { FileCapability, ShareCapability } from '@moruteaven/mocha-core';

/**
 * 运行环境探测。模块加载期执行一次：
 * 任何一项探测失败都按「不支持该能力」处理——宁可不注册，也不虚报。
 */
function detectEnv(): string {
  try {
    return Taro.getEnv();
  } catch {
    return '';
  }
}

export const isWeapp = detectEnv() === 'WEAPP';
export const isH5 = detectEnv() === 'WEB';
export const isTt = detectEnv() === 'TT';
/** 鸿蒙原生（HARMONY）与鸿蒙混合（HARMONYHYBRID）都按鸿蒙处理 */
export const isHarmony = (() => {
  const env = detectEnv();
  return env === 'HARMONY' || env === 'HARMONYHYBRID';
})();

/**
 * PC 微信（Windows / macOS / 开发者工具）才有 `saveFileToDisk`；
 * 手机端调用该 API 必然失败，所以手机端不提供「另存」。
 */
export const isPcWeapp = (() => {
  if (!isWeapp) return false;
  try {
    const platform = Taro.getSystemInfoSync().platform;
    return platform === 'windows' || platform === 'mac';
  } catch {
    return false;
  }
})();

/** 用户取消在各平台都表现为失败回调 + errMsg 含 cancel，不该当成错误往上抛 */
export function isCancel(error: unknown): boolean {
  const detail = error as { errMsg?: string; message?: string } | undefined;
  return /cancel/i.test(detail?.errMsg ?? detail?.message ?? '');
}

/** Web 式 accept 转小程序 extension 列表；MIME（含 /）无对应概念，放弃过滤 */
function acceptToExtensions(accept?: string): string[] | undefined {
  if (!accept || accept.includes('/')) return undefined;
  const list = accept
    .split(',')
    .map((item) => item.trim().replace(/^\./, ''))
    .filter(Boolean);
  return list.length > 0 ? list : undefined;
}

// ---------------------------------------------------------------- H5

export const h5File: FileCapability = {
  id: 'file',
  async saveTextFile({ name, content, mime = 'text/plain;charset=utf-8' }) {
    if (typeof document === 'undefined') throw new Error('当前环境不支持另存文件');
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 7_000);
    return true;
  },
  async openTextFile({ accept = 'text/*' } = {}) {
    if (typeof document === 'undefined') throw new Error('当前环境不支持打开文件');
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.style.display = 'none';
      document.body.appendChild(input);

      const cleanup = () => {
        input.onchange = null;
        input.oncancel = null;
        input.remove();
      };

      input.onchange = () => {
        const picked = input.files?.[0];
        if (!picked) {
          cleanup();
          resolve(null);
          return;
        }
        picked
          .text()
          .then((text) => {
            cleanup();
            resolve({ name: picked.name, content: text });
          })
          .catch((error: unknown) => {
            cleanup();
            reject(error);
          });
      };
      input.oncancel = () => {
        cleanup();
        resolve(null);
      };

      input.click();
    });
  },
};

export const h5Share: ShareCapability = {
  id: 'share',
  async shareTextFile({ name, content, mime = 'text/plain;charset=utf-8' }) {
    const payload = new File([content], name, { type: mime });
    if (!navigator.share || !navigator.canShare?.({ files: [payload] })) {
      throw new Error('当前浏览器不支持分享文件');
    }
    try {
      await navigator.share({ files: [payload], title: name });
      return true;
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      throw error;
    }
  },
};

// ------------------------------------------------------- 微信小程序

/**
 * 写一份临时文件到小程序沙箱，返回路径。
 * `saveFileToDisk` 与 `shareFileMessage` 只接受本地/临时路径，因此必须先落一份。
 */
function writeTempTextFile(name: string, content: string): string {
  const path = `${Taro.env.USER_DATA_PATH}/${name}`;
  Taro.getFileSystemManager().writeFileSync(path, content, 'utf-8');
  return path;
}

/**
 * 打开文件：只能从聊天记录选（`chooseMessageFile`）。
 * 小程序没有访问手机文件管理器的 API，这不是实现取舍而是平台限制。
 */
const weappOpenTextFile: NonNullable<FileCapability['openTextFile']> = async ({ accept } = {}) => {
  const extensions = acceptToExtensions(accept);
  try {
    const res = await Taro.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: extensions,
    });
    const picked = res.tempFiles?.[0];
    if (!picked) return null;
    const content = Taro.getFileSystemManager().readFileSync(picked.path, 'utf-8');
    if (typeof content !== 'string') throw new Error('文件内容读取失败：非文本文件');
    return { name: picked.name, content };
  } catch (error) {
    if (isCancel(error)) return null;
    throw error;
  }
};

export const weappFile: FileCapability = {
  id: 'file',
  openTextFile: weappOpenTextFile,
  // 手机端不提供另存：saveFileToDisk 仅 PC 微信支持，这里按实际能力注册
  ...(isPcWeapp
    ? {
        async saveTextFile({ name, content }: { name: string; content: string }) {
          const path = writeTempTextFile(name, content);
          try {
            await Taro.saveFileToDisk({ filePath: path });
            return true;
          } catch (error) {
            if (isCancel(error)) return false;
            throw error;
          }
        },
      }
    : {}),
};

export const weappShare: ShareCapability = {
  id: 'share',
  async shareTextFile({ name, content }) {
    const path = writeTempTextFile(name, content);
    try {
      await Taro.shareFileMessage({ filePath: path, fileName: name });
      return true;
    } catch (error) {
      if (isCancel(error)) return false;
      throw error;
    }
  },
};
