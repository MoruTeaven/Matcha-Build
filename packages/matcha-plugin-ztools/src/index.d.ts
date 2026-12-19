import type { RunnerPlugin } from '@moruteaven/matcha-build';

declare const plugin: RunnerPlugin;
export default plugin;

/** ZTools 规范：应用 id（plugin.json 的 name）必须小写；已是小写或无 name 时原样返回。 */
export declare function lowercaseAppId<T extends { name?: unknown }>(plugin: T): T;

/** 构建期把产物 plugin.json 的 name 转小写；文件不存在或无需改动时跳过。 */
export declare function applyLowercaseAppId(target: { outDirAbs: string }): Promise<void>;
