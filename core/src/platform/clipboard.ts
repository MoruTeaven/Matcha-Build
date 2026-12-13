/**
 * 剪贴板能力契约（运行时能力，归应用 core；见 docs/PLUGIN-STANDARD.md §10.3）。
 *
 * 语义刻意收窄为「写入纯文本」，不含读取：
 * - 读取剪贴板在多数 WebView 里需要用户手势或额外权限，且隐私敏感；
 * - 需要读取时再单独加 `readText()`，并按能力可用性降级，不塞进本契约。
 *
 * 统一 Promise 签名：底层同步 API（utools.copyText）由实现侧 async 包一层。
 */
export interface ClipboardCapability {
  readonly id: 'clipboard';
  /** 写入纯文本；宿主未授权或版本不支持时抛错，由业务侧提示用户 */
  copyText(text: string): Promise<void>;
}
