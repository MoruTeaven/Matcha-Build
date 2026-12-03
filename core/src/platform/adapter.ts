/**
 * 平台适配器契约：core 里唯一允许触碰平台差异的地方。
 * 实现放在各 clients/<target>/src/adapter.ts，core 不 import 任何平台 SDK。
 */
import type { CapabilityRegistry } from './capability';

export interface PlatformAdapter {
  /** 平台标识，与 build.config.ts 的 target id 对齐 */
  readonly id: string;
  /** 展示名 */
  readonly label: string;
  /** 端能力注册表（存储等可选能力，见 docs/PLUGIN-STANDARD.md §9） */
  readonly capabilities: CapabilityRegistry;
  /** 复制文本（各端实现不同，deprecated：逐步迁到 clipboard 能力） */
  copyText(text: string): Promise<void>;
  /** 单调时间，便于测试替换 */
  now(): number;
}
