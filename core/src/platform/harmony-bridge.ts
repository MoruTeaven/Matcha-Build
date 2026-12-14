/**
 * 鸿蒙 JSBridge 协议契约（JS 侧视图）。
 *
 * ArkTS 实现：clients/arkts/entry/src/main/ets/bridge/MochaBridge.ets
 * （registerJavaScriptProxy 注入 window.mochaBridge，同步、JSON 字符串入参/出参）。
 * 约定：跨语言只传 JSON 字符串；失败也返回 { ok: false } 而不是抛异常。
 * `mediaPick` 的 `url` 必须是 Web 组件可直接渲染的地址（ArkTS 侧负责把 uri 转成可加载形式）。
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

declare global {
  interface Window {
    mochaBridge?: RawMochaBridge
  }
}
