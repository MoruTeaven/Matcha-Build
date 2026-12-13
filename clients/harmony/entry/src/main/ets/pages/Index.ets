import { webview } from '@kit.ArkWeb';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { installMochaBridge } from '../bridge/MochaBridge';

const TAG = 'mocha.index';
const DOMAIN = 0x0001;

/**
 * 壳页面：一个 Web 组件加载 rawfile/index.html。
 * 业务代码（clients/web + core）打包后放进 rawfile/web/，
 * index.html 负责注入桥并加载它。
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
      Web({ src: $rawfile('index.html'), controller: this.controller })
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
