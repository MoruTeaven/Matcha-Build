/**
 * KV 数据存储能力契约（运行时能力，归应用 core；见 docs/PLUGIN-STANDARD.md §9/§10）。
 *
 * 这是「数据存储」而非「另存文件」：语义是按键读写的键值表，底层由各端决定
 * （localStorage / utools.dbStorage / @tauri-apps/plugin-store / Taro Storage）。
 *
 * 设计约束：
 * - 统一异步签名：底层同步的 API（localStorage、dbStorage）由实现侧 async 包一层。
 * - JSON 序列化统一在这里的辅助函数完成，各端只处理「字符串 <-> 存储」。
 * - 用 namespace 隔离不同功能模块的 key，避免互相覆盖。
 */

/** 序列化后的原始读写口：各端实现只需对接这一层 */
export interface StorageDriver {
  /** 读取原始字符串；不存在返回 null */
  readRaw(key: string): Promise<string | null>;
  /** 写入原始字符串 */
  writeRaw(key: string, value: string): Promise<void>;
  /** 删除单个 key */
  removeRaw(key: string): Promise<void>;
  /** 清空当前作用域（由驱动决定是全局还是命名空间） */
  clearRaw(): Promise<void>;
  /** 列出当前作用域的全部 key（用于 has / keys） */
  keysRaw(): Promise<string[]>;
}

/** 对外暴露的 KV 存储能力 */
export interface StorageCapability {
  readonly id: 'storage';
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
  has(key: string): Promise<boolean>;
  /** 清空当前作用域：在 namespace 实例上只清该命名空间，在根实例上等价全清 */
  clear(): Promise<void>;
  /** 显式全清整个存储（无视 namespace），用于「真的要清空一切」的场景 */
  clearAll(): Promise<void>;
  keys(): Promise<string[]>;
  /** 返回一个自动加前缀的子存储，前缀形如 "ns:" */
  namespace(ns: string): StorageCapability;
}

/** 序列化失败时返回 null，不让坏数据把业务打挂 */
function parse<T>(raw: string | null): T | null {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * 基于 StorageDriver 的通用实现：序列化 + namespace 逻辑与平台无关，
 * 各端只需实现一个极薄的驱动。
 */
export function createStorage(driver: StorageDriver, prefix = ''): StorageCapability {
  const fullKey = (key: string): string => (prefix ? `${prefix}:${key}` : key);

  return {
    id: 'storage',

    async get<T>(key: string): Promise<T | null> {
      return parse<T>(await driver.readRaw(fullKey(key)));
    },

    async set<T>(key: string, value: T): Promise<void> {
      await driver.writeRaw(fullKey(key), JSON.stringify(value));
    },

    async remove(key: string): Promise<void> {
      await driver.removeRaw(fullKey(key));
    },

    async has(key: string): Promise<boolean> {
      return (await driver.readRaw(fullKey(key))) !== null;
    },

    async clear(): Promise<void> {
      // 只清当前作用域：keysRaw 按前缀过滤，再逐个 removeRaw 加前缀删除，
      // 因此 namespace 实例不会误删其它模块的 key（修复 issue t-mx7qsfbz-lojipu）。
      // 直接用闭包而非 this，避免解构调用（const {clear}=store）丢失 this。
      const all = await driver.keysRaw();
      const scoped = prefix
        ? all.filter((k) => k.startsWith(`${prefix}:`))
        : all;
      for (const rawKey of scoped) {
        await driver.removeRaw(rawKey);
      }
    },

    async clearAll(): Promise<void> {
      await driver.clearRaw();
    },

    async keys(): Promise<string[]> {
      const all = await driver.keysRaw();
      return prefix ? all.filter((k) => k.startsWith(`${prefix}:`)).map((k) => k.slice(prefix.length + 1)) : all;
    },

    namespace(ns: string): StorageCapability {
      return createStorage(driver, prefix ? `${prefix}:${ns}` : ns);
    },
  };
}
