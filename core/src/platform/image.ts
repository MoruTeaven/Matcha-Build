/**
 * 图片能力契约（从相册 / 相机取图）。
 *
 * 与 `file`、`video` 分开：图片在移动端调起的是相册（可选拍照），
 * 不是文件管理器。详见 `./media.ts` 顶部的说明。
 *
 * 取消语义为正常返回：用户取消 → `null`，不抛错。
 * 平台不支持该能力时**不注册**，由业务侧降级（例如隐藏选图入口）。
 */
import type { PickedMedia, PickMediaOptions } from './media';

export interface ImageCapability {
  readonly id: 'image';
  /**
   * 从相册选取图片（移动端通常还能唤起相机）；用户取消返回 null。
   *
   * 返回数组是为了和 `video` 保持一致的形状：单选时长度为 1。
   * 多选数量受 `options.max` 与宿主自身上限（如微信默认 9）共同约束。
   */
  pickImage(options?: PickMediaOptions): Promise<PickedMedia[] | null>;
}
