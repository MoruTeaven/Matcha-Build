/**
 * Taro 端的图片 / 视频选取。
 *
 * ## 三个平台三条路，不能共用 Taro 的 chooseImage
 *
 * - **微信小程序**：`Taro.chooseImage` / `Taro.chooseVideo`，返回临时文件路径，
 *   可直接塞进 `<image src>` / `<video src>`。
 * - **抖音小程序**：`chooseImage` 支持（Taro 标注 `weapp, alipay, swan, tt, h5`），
 *   但 `chooseVideo` 的标注里没有 tt，所以抖音端只注册 `image`，不注册 `video`。
 * - **鸿蒙**：`chooseMedia` 的标注是 `weapp, h5, harmony_hybrid, harmony`——唯一同时覆盖
 *   鸿蒙原生与混合的选媒体接口，所以鸿蒙端图片与视频**统一走 `chooseMedia`**，
 *   而不是 `chooseImage`（后者只标了 `harmony_hybrid`，纯鸿蒙原生没有）。
 *   鸿蒙没有 `chooseMessageFile` / `saveFileToDisk` / `shareFileMessage`，
 *   `file` 与 `share` 在鸿蒙端不注册。
 * - **H5**：**不用** `Taro.chooseImage`。它的 h5 实现
 *   （`taro-h5/dist/api/media/video/chooseMedia.js:157`）会把视频
 *   `readAsDataURL` 成 base64——几十 MB 的视频会同时打爆内存与主线程；
 *   图片的 blob URL 也不回收。这里改用浏览器原生 `<input type="file">`，
 *   拿 blob URL 并交给调用方 `dispose()` 释放。
 *
 * 取消语义与 `file` 一致：用户取消 → `null`，不抛错。
 */
import Taro from '@tarojs/taro';
import type {
  ImageCapability,
  PickedMedia,
  PickMediaOptions,
  VideoCapability,
} from '@moruteaven/mocha-core';
import { isCancel } from './file';

/** 小程序只给临时路径，靠扩展名还原 MIME；认不出就诚实标成二进制 */
const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  heic: 'image/heic',
  heif: 'image/heif',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
  avi: 'video/x-msvideo',
  mkv: 'video/x-matroska',
};

function extensionOf(pathOrName: string): string {
  const clean = pathOrName.split('?')[0].split('#')[0];
  const base = clean.split('/').pop() ?? clean;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

function fileNameOf(path: string, fallback: string): string {
  const base = path.split('?')[0].split('/').pop();
  return base && base.length > 0 ? base : fallback;
}

/** 小程序临时路径 → PickedMedia。临时文件由宿主回收，不提供 dispose */
function fromTempFile(
  path: string,
  size: number | undefined,
  fallbackName: string,
): PickedMedia {
  return {
    name: fileNameOf(path, fallbackName),
    url: path,
    mime: MIME_BY_EXTENSION[extensionOf(path)] ?? 'application/octet-stream',
    ...(size != null ? { size } : {}),
  };
}

// ---------------------------------------------------------------- H5

/**
 * 浏览器原生选取。图片与视频只差 `accept`——桌面浏览器都进文件选择器，
 * 移动端由系统映射成「照片图库 / 相册」。
 */
function h5Pick(
  accept: string,
  { multiple = false, max = 7 }: PickMediaOptions = {},
): Promise<PickedMedia[] | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    if (multiple) input.multiple = true;
    input.style.display = 'none';
    document.body.appendChild(input);

    const cleanup = () => {
      input.onchange = null;
      input.oncancel = null;
      input.remove();
    };

    input.onchange = () => {
      // 移除元素前必须先取快照
      const files = Array.from(input.files ?? []).slice(0, multiple ? max : 1);
      cleanup();
      if (files.length === 0) {
        resolve(null);
        return;
      }
      resolve(
        files.map((file) => {
          const url = URL.createObjectURL(file);
          return {
            name: file.name,
            url,
            mime: file.type || MIME_BY_EXTENSION[extensionOf(file.name)] || 'application/octet-stream',
            size: file.size,
            dispose: () => URL.revokeObjectURL(url),
          };
        }),
      );
    };
    // Chrome 113+ 才有 cancel 事件
    input.oncancel = () => {
      cleanup();
      resolve(null);
    };

    input.click();
  });
}

export const h5Image: ImageCapability = {
  id: 'image',
  pickImage: (options) => h5Pick('image/*', options),
};

export const h5Video: VideoCapability = {
  id: 'video',
  pickVideo: (options) => h5Pick('video/*', options),
};

// ---------------------------------------------------------- 小程序

/**
 * 微信与抖音共用的图片选取（`chooseImage` 两端都在跨端标注内）。
 * 手机会弹「拍摄 / 从相册选择」，桌面微信开发者工具直接进文件选择器。
 */
export const miniImage: ImageCapability = {
  id: 'image',
  async pickImage(options = {}) {
    try {
      const res = await Taro.chooseImage({
        count: options.multiple ? (options.max ?? 7) : 1,
        sizeType: ['original', 'compressed'],
        sourceType: ['album', 'camera'],
      });
      const paths = res.tempFilePaths ?? [];
      const details = (res.tempFiles ?? []) as { size?: number }[];
      return paths.map((path, index) =>
        fromTempFile(path, details[index]?.size, `image-${index + 1}`),
      );
    } catch (error) {
      if (isCancel(error)) return null;
      throw error;
    }
  },
};

/**
 * 微信小程序的视频选取。
 * `chooseVideo` 一次只返回一个文件，所以 `multiple` 无效——这是平台限制，
 * 需要多选视频只能在业务侧连续调用。
 */
export const miniVideo: VideoCapability = {
  id: 'video',
  async pickVideo() {
    try {
      const res = await Taro.chooseVideo({
        sourceType: ['album', 'camera'],
        maxDuration: 60,
        camera: 'back',
      });
      if (!res.tempFilePath) return null;
      return [fromTempFile(res.tempFilePath, res.size, 'video.mp4')];
    } catch (error) {
      if (isCancel(error)) return null;
      throw error;
    }
  },
};

// ---------------------------------------------------------------- 鸿蒙

/**
 * 鸿蒙（原生与混合）的媒体选取。
 * `chooseMedia` 是唯一同时覆盖 `harmony` 与 `harmony_hybrid` 的选媒体接口，
 * 且能按 `mediaType` 区分图片与视频，因此两端共用。
 */
function harmonyPick(
  mediaType: 'image' | 'video',
  options: PickMediaOptions = {},
): Promise<PickedMedia[] | null> {
  return Taro.chooseMedia({
    count: options.multiple ? (options.max ?? 7) : 1,
    mediaType: [mediaType],
    sourceType: ['album', 'camera'],
    ...(mediaType === 'video' ? { maxDuration: 60 } : {}),
  })
    .then((res) => {
      const files = (res.tempFiles ?? []) as { tempFilePath: string; size?: number }[];
      if (files.length === 0) return null;
      return files.map((file, index) =>
        fromTempFile(
          file.tempFilePath,
          file.size,
          mediaType === 'image' ? `image-${index + 1}` : 'video.mp4',
        ),
      );
    })
    .catch((error) => {
      if (isCancel(error)) return null;
      throw error;
    });
}

export const harmonyImage: ImageCapability = {
  id: 'image',
  pickImage: (options) => harmonyPick('image', options),
};

export const harmonyVideo: VideoCapability = {
  id: 'video',
  pickVideo: (options) => harmonyPick('video', options),
};
