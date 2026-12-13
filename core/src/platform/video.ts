/**
 * 视频能力契约（从相册取视频）。
 *
 * 与 `image`、`file` 分开：宿主里是独立的接口与界面（微信 `chooseVideo`、
 * 浏览器 `accept="video/*"` 的媒体库），且很多平台支持图片却不支持视频
 * （例如抖音小程序：`chooseImage` 支持、`chooseVideo` 不在跨端标注内）。
 *
 * 取消语义为正常返回：用户取消 → `null`，不抛错。
 * 平台不支持该能力时**不注册**，由业务侧降级。
 */
import type { PickedMedia, PickMediaOptions } from './media';

export interface VideoCapability {
  readonly id: 'video';
  /**
   * 从相册选取视频；用户取消返回 null。
   *
   * 返回数组是为了和 `image` 保持一致的形状：单选时长度为 1。
   * 注意视频体积大，各端通常有单文件时长/大小上限（如微信默认 60 秒）。
   */
  pickVideo(options?: PickMediaOptions): Promise<PickedMedia[] | null>;
}
