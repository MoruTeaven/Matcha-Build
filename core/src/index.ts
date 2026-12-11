export { App } from './ui/App';
export type { PlatformAdapter } from './platform/adapter';
export type {
  CapabilityId,
  CapabilityMap,
  CapabilityRegistry,
} from './platform/capability';
export { createCapabilityRegistry } from './platform/capability';
export type {
  ExternalLinkProtocol,
  OpenerCapability,
} from './platform/opener';
export {
  InvalidExternalUrlError,
  assertExternalUrl,
  isExternalUrl,
} from './platform/opener';
export type { StorageCapability, StorageDriver } from './platform/storage';
export { createStorage } from './platform/storage';
export { buildGreeting } from './domain/greeting';
export {
  Stack,
  Text,
  Button,
  Box,
  installPrimitives,
} from './ui/primitives';
export type {
  StackProps,
  TextProps,
  ButtonProps,
  BoxProps,
  TextSize,
  StackDirection,
  PrimitivesHost,
} from './ui/primitives';

declare global {
  /**
   * 构建期注入的版本号与平台标识。
   * vite 端由 matcha 的 define 注入，Taro 端由 defineConstants 注入。
   * 声明随 @moruteaven/mocha-core 模块走，任何引用 core 的端都能获得类型。
   */
  const __APP_VERSION__: string;
  const __PLATFORM__: string;
}
