/**
 * 分享能力契约（把文本文件转发给其它人 / 应用）。
 *
 * 为什么与 `file.saveTextFile` 分开：
 * - `saveTextFile` 的语义是「落盘到用户选的位置」，是一个**存储**动作；
 * - `shareTextFile` 的语义是「交给系统转发面板」，是一个**分享**动作，不保证落盘。
 * 微信小程序里这两件事分别对应 `shareFileMessage`（转发到聊天，手机+PC）
 * 与 `saveFileToDisk`（仅 PC 微信）——混成一个方法会让调用方无法表达意图。
 *
 * 取消语义：用户放弃分享返回 `false`，不抛错；平台不支持或真实失败才抛错。
 * 「当前端有没有分享能力」由能力是否注册决定，业务侧取不到就不渲染入口。
 */
export interface ShareTextFileOptions {
  /** 展示给接收方的文件名（含扩展名） */
  name: string;
  /** 文本内容 */
  content: string;
  /** MIME，用于 Web 端构造 File 对象；其它端忽略 */
  mime?: string;
}

export interface ShareCapability {
  readonly id: 'share';
  /** 转发文本文件；用户取消返回 false */
  shareTextFile(options: ShareTextFileOptions): Promise<boolean>;
}
