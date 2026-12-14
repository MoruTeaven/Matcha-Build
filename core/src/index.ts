/**
 * @moruteaven/mocha-core 公开出口。
 *
 * 端能力（opener / storage / clipboard / file / …）的实现状态盘点：
 * 见同目录 CAPABILITIES.md（随代码分发，agent 与开发者开工前先读）。
 */
export { App } from './ui/App';
export type { PlatformAdapter } from './platform/adapter';
export type {
  CapabilityId,
  CapabilityMap,
  CapabilityRegistry,
} from './platform/capability';
export { CAPABILITY_IDS, createCapabilityRegistry } from './platform/capability';
export type { ClipboardCapability } from './platform/clipboard';
export type {
  FileCapability,
  OpenedTextFile,
  OpenTextFileOptions,
  SaveTextFileOptions,
} from './platform/file';
export type {
  BridgeOk,
  ClipboardGetResult,
  FileOpenResult,
  MediaFile,
  MediaPickResult,
  RawMochaBridge,
} from './platform/harmony-bridge';
export type { ImageCapability } from './platform/image';
export type { PickedMedia, PickMediaOptions } from './platform/media';
export type { ShareCapability, ShareTextFileOptions } from './platform/share';
export type { VideoCapability } from './platform/video';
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
export type {
  BrowserSystemSource,
  SystemInfo,
  SystemInfoCapability,
  SystemInfoReader,
  SystemName,
} from './platform/system-info';
export {
  createSystemInfo,
  detectBrowserSystemInfo,
  normalizeSystemName,
  parseSystemString,
  parseUserAgent,
} from './platform/system-info';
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
