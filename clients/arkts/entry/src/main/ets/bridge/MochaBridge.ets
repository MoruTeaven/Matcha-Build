import { webview } from '@kit.ArkWeb';
import { pasteboard } from '@kit.PasteboardKit';
import { hilog } from '@kit.PerformanceAnalysisKit';

const TAG = 'mocha.bridge';
const DOMAIN = 0x0001;

/**
 * 注入到 Web 组件 JS 环境的桥对象。
 *
 * 协议约定：所有方法入参/返回值都是 JSON 字符串（JSON.stringify 的对象），
 * 避免 ArkTS 对象与 JS 对象之间的序列化歧义。JS 侧对应契约见
 * `bridge/mocha-bridge.d.ts`。
 *
 * ArkTS 是 TypeScript 严格子集：这里不写 any / 动态属性，全部显式类型。
 */
class MochaBridgeObject {
  // ---------------------------------------------------------- 剪贴板
  clipboardGet(): string {
    try {
      const pb = pasteboard.getSystemPasteboard();
      const data = pb.getDataSync();
      const text = data ? data.getPrimaryText() : '';
      return JSON.stringify({ ok: true, text });
    } catch (e) {
      hilog.error(DOMAIN, TAG, 'clipboardGet failed: %{public}s', JSON.stringify(e));
      return JSON.stringify({ ok: false, text: '' });
    }
  }

  clipboardSet(json: string): string {
    try {
      const payload = JSON.parse(json) as { text?: string };
      const pb = pasteboard.getSystemPasteboard();
      pb.setDataSync(pasteboard.PasteData.plainText(payload.text ?? ''));
      return JSON.stringify({ ok: true });
    } catch (e) {
      hilog.error(DOMAIN, TAG, 'clipboardSet failed: %{public}s', JSON.stringify(e));
      return JSON.stringify({ ok: false });
    }
  }

  // ---------------------------------------------------------- 文件 / 媒体
  // TODO(鸿蒙能力桥): fileSaveText / fileOpenText 走 @ohos.file.fs 与文件选择器；
  // mediaPick 走 @ohos.file.picker（PhotoViewPicker / DocumentViewPicker）。
  // 未实现前返回明确的失败，前端按"能力未就绪"降级，不崩。

  fileSaveText(_json: string): string {
    return JSON.stringify({ ok: false, reason: 'not-implemented' });
  }

  fileOpenText(): string {
    return JSON.stringify({ ok: false, reason: 'not-implemented' });
  }

  mediaPick(_json: string): string {
    return JSON.stringify({ ok: false, reason: 'not-implemented' });
  }
}

/** 把桥对象注册进 Web 组件的 JS 环境，页面侧通过 `window.mochaBridge.*` 调用。 */
export function installMochaBridge(controller: webview.WebViewController): void {
  const bridge = new MochaBridgeObject();
  controller.registerJavaScriptProxy(bridge, 'mochaBridge', [
    'clipboardGet',
    'clipboardSet',
    'fileSaveText',
    'fileOpenText',
    'mediaPick',
  ]);
}
