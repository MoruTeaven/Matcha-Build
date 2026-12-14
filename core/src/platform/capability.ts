/**
 * 端能力注册表 + 可选探针（见 docs/PLUGIN-STANDARD.md §9）。
 *
 * core 业务只认契约，不认平台：通过 adapter.capabilities.get('storage') 取能力，
 * 取不到返回 null，由业务侧降级。禁止在业务里 if (平台 === ...) 判断。
 *
 * 各能力的实现状态盘点见 ../../CAPABILITIES.md（随代码分发的唯一清单）。
 */
import type { ClipboardCapability } from './clipboard';
import type { FileCapability } from './file';
import type { ImageCapability } from './image';
import type { OpenerCapability } from './opener';
import type { ShareCapability } from './share';
import type { StorageCapability } from './storage';
import type { SystemInfoCapability } from './system-info';
import type { VideoCapability } from './video';

/**
 * 全部能力 id 的唯一真相源：CapabilityId 由它推导，新增能力只改这一行
 * （再加 CapabilityMap 一行）。导出给 agent / 工具做枚举，避免读文档猜。
 */
export const CAPABILITY_IDS = [
  'clipboard',
  'file',
  'image',
  'opener',
  'share',
  'storage',
  'systemInfo',
  'video',
] as const;

export type CapabilityId = (typeof CAPABILITY_IDS)[number];

/** 能力 id → 接口类型映射；新增能力时与 CAPABILITY_IDS 同步各加一行 */
export interface CapabilityMap {
  clipboard: ClipboardCapability;
  file: FileCapability;
  image: ImageCapability;
  opener: OpenerCapability;
  share: ShareCapability;
  storage: StorageCapability;
  systemInfo: SystemInfoCapability;
  video: VideoCapability;
}

export interface CapabilityRegistry {
  /** 取能力；不支持时返回 null，绝不抛异常 */
  get<K extends CapabilityId>(id: K): CapabilityMap[K] | null;
  /** 是否支持某能力 */
  has(id: CapabilityId): boolean;
  /** 当前端提供的全部能力，便于 UI 做功能开关 */
  readonly available: readonly CapabilityId[];
}

export function createCapabilityRegistry(
  entries: Partial<{ [K in CapabilityId]: CapabilityMap[K] }>,
): CapabilityRegistry {
  const available = CAPABILITY_IDS.filter((id) => entries[id] != null);

  return {
    available,
    get<K extends CapabilityId>(id: K): CapabilityMap[K] | null {
      return (entries[id] ?? null) as CapabilityMap[K] | null;
    },
    has(id: CapabilityId): boolean {
      return entries[id] != null;
    },
  };
}
