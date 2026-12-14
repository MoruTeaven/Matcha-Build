import { webview } from '@kit.ArkWeb';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { installMochaBridge } from '../bridge/MochaBridge';

const TAG = 'mocha.index';
const DOMAIN = 0x0001;

/**
 * 壳页面：一个 Web 组件加载 rawfile/web/index.html（build:arkts 的产物）。
 * 业务代码（core + clients/web）跑在 Web 组件的 Chromium 里，
 * 检测到 window.mochaBridge 后自动切到鸿蒙适配器。
 */
@Entry
@Component
struct Index {
  private controller: webview.WebViewController = new webview.WebViewController();

  aboutToAppear(): void {
    installMochaBridge(this.controller);
  }

  build() {
    Column() {
      Web({ src: $rawfile('web/index.html'), controller: this.controller })
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .fileAccess(false)
        .mixedMode(MixedMode.All)
        .onError((error) => {
          hilog.error(DOMAIN, TAG, 'web onError: %{public}s', JSON.stringify(error));
        })
    }
    .width('100%')
    .height('100%')
  }
}
