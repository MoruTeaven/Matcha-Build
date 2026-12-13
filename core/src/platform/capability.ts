/**
 * 端能力注册表 + 可选探针（见 docs/PLUGIN-STANDARD.md §9）。
 *
 * core 业务只认契约，不认平台：通过 adapter.capabilities.get('storage') 取能力，
 * 取不到返回 null，由业务侧降级。禁止在业务里 if (平台 === ...) 判断。
 *
 * 各能力的实现状态盘点见 ../../CAPABILITIES.md（随代码分发的唯一清单）。
 */
import type { OpenerCapability } from './opener';
import type { StorageCapability } from './storage';

export type CapabilityId = 'opener' | 'storage';

/** 能力 id → 接口类型映射；新增能力时各加一行 */
export interface CapabilityMap {
  opener: OpenerCapability;
  storage: StorageCapability;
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
  const available = Object.keys(entries).filter(
    (key) => entries[key as CapabilityId] != null,
  ) as CapabilityId[];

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
