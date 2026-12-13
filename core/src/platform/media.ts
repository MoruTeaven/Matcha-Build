/**
 * 媒体选取的共享类型（`image` / `video` 两个能力共用）。
 *
 * ## 为什么图片、视频、文件要拆成三个能力
 *
 * 三者在宿主里调起的是**三个不同的系统界面**：图片进相册（还能直接拍照）、
 * 视频进相册、文件进文件管理器。用 `accept` / MIME 去表达这层差异并不可靠——
 * 同一个 `accept="image/*"` 在部分安卓 ROM 上弹的仍是文件管理器，在 iOS 上弹的是
 * 「照片图库」，桌面浏览器则直接进文件选择器。调用方想表达的是意图（「我要一张图」
 * 还是「我要一个文件」），不是文件类型，所以按动作拆开，由各端自己决定调起什么。
 *
 * 这也贴合宿主 API 的真实形态：微信 / 抖音的 `chooseImage`、`chooseVideo`、
 * `chooseMessageFile` 本来就是三个互不相干的接口，强行归一只能靠 MIME 猜。
 *
 * ## 为什么返回 url 而不是 base64
 *
 * 视频动辄几十上百 MB，转 base64 会让内存和主线程同时崩掉。所以统一返回
 * **宿主可直接渲染的地址**，各端各自给出「能塞进 src 的东西」：
 *
 * - Web / Taro H5：`blob:` URL（用完必须 `dispose()`）
 * - 小程序（微信 / 抖音）：临时文件路径（可直接给 `<image>` / `<video>`）
 * - Tauri：`convertFileSrc` 得到的 asset 协议地址
 * - uTools / ZTools（Electron）：`file://` 地址
 *
 * 调用方**不要假设它是 http URL**，也不要自己拼路径，直接塞进 `src` 即可。
 */
export interface PickedMedia {
  /** 原始文件名；宿主给不出时按扩展名补一个 */
  name: string;
  /**
   * 可直接用于 `<img src>` / `<video src>` 的地址。
   * 生命周期归各端所有，见 `dispose`。
   */
  url: string;
  /** MIME；宿主给不出时按类型兜底（`image/*` 或 `video/*`） */
  mime: string;
  /** 字节数；宿主给不出时省略 */
  size?: number;
  /**
   * 释放底层资源。**Web 的 `blob:` URL 用完必须调用**，否则内存泄漏；
   * 其它端（临时文件由宿主回收）不提供此方法。
   */
  dispose?(): void;
}

export interface PickMediaOptions {
  /** 是否允许多选；默认 `false`（单选） */
  multiple?: boolean;
  /** 多选上限；默认 7，`multiple` 为假时忽略。各端可能再受自身上限约束 */
  max?: number;
}
