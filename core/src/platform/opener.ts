/**
 * 外部链接能力契约（运行时能力，归应用 core；见 docs/PLUGIN-STANDARD.md §9/§10）。
 *
 * 业务侧只认契约，不认平台：
 * - 只允许 http/https/mailto 三种协议，杜绝 javascript: 等危险协议；
 * - 统一 Promise 签名，底层同步 API 由实现侧 async 包一层；
 * - 能力缺失时 get('opener') 返回 null，由业务侧降级，不静默吞掉。
 */

export type ExternalLinkProtocol = 'http:' | 'https:' | 'mailto:';

/** 外部链接打开能力 */
export interface OpenerCapability {
  readonly id: 'opener';
  /** 用系统默认浏览器打开链接；协议不合法时抛 InvalidExternalUrlError */
  openExternal(url: string): Promise<void>;
}

/** URL 协议不在允许清单时抛出，调用方可以按类型捕获 */
export class InvalidExternalUrlError extends Error {
  readonly url: string;

  constructor(url: string) {
    super('不支持的外部链接协议，只允许 http/https/mailto');
    this.name = 'InvalidExternalUrlError';
    this.url = url;
  }
}

const ALLOWED_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:', 'mailto:']);

/** 是否为允许的外部链接（解析失败或协议不合法均返回 false） */
export function isExternalUrl(url: string): boolean {
  try {
    return ALLOWED_PROTOCOLS.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

/** 校验并归一化 URL；协议不合法时抛 InvalidExternalUrlError */
export function assertExternalUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new InvalidExternalUrlError(url);
  }
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new InvalidExternalUrlError(url);
  }
  return parsed.href;
}
