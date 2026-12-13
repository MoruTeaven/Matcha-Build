/**
 * 鸿蒙 JSBridge 协议契约（JS 侧视图）。
 *
 * ArkTS 实现：entry/src/main/ets/bridge/MochaBridge.ets（window.mochaBridge，同步 JSON 方法）
 * JS 侧桥：  entry/src/main/resources/rawfile/bridge.js（window.mochaHarmony，Promise 化）
 *
 * 约定：跨语言只传 JSON 字符串，避免对象序列化歧义。
 * ArkTS 侧返回形如 { ok, ... }，失败也返回 ok:false 而不是抛异常。
 */

export interface ClipboardGetResult { ok: boolean; text: string }
export interface BridgeOk { ok: boolean; reason?: string; path?: string }
export interface FileOpenResult { ok: boolean; reason?: string; name?: string; content?: string }
export interface MediaFile { name: string; url: string; mime: string; size?: number }
export interface MediaPickResult { ok: boolean; reason?: string; files?: MediaFile[] }

/** ArkTS 注入的原始同步桥（window.mochaBridge） */
export interface RawMochaBridge {
  clipboardGet(): string
  clipboardSet(json: string): string
  fileSaveText(json: string): string
  fileOpenText(): string
  mediaPick(json: string): string
}

/** JS 侧 Promise 化桥（window.mochaHarmony） */
export interface HarmonyBridge {
  isAvailable: boolean
  clipboardGet(): Promise<ClipboardGetResult>
  clipboardSet(text: string): Promise<BridgeOk>
  fileSaveText(payload: { name: string; content: string }): Promise<BridgeOk>
  fileOpenText(): Promise<FileOpenResult>
  mediaPick(payload: { kind: 'image' | 'video'; multiple: boolean; max: number }): Promise<MediaPickResult>
}

declare global {
  interface Window {
    mochaBridge?: RawMochaBridge
    mochaHarmony?: HarmonyBridge
  }
}
