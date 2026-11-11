# 更新记录

> 规则：版本日期写改动当天；只写用户可见内容，删实现细节；dev 条目在上一版是 dev 时追加，正式发布时合并。

## 0.1.0-dev.1 — 2026-11-09

- 新增 Matcha Build 构建编排器（`@moruteaven/matchabuild`）：一条 `matcha build` 命令即可构建 web / uTools / ZTools / tauri / taro 五个端，产物统一输出到 `dist/`。
- 新增 `build.config.ts` 作为唯一构建配置，各端不再各自复制构建脚本。
- 新增构建元数据 `dist/build-manifest.json`，记录版本、产物大小与校验结果。
- 小程序端（微信小程序 / H5）产物已打通，可直接导入开发者工具。
- 新增抖音小程序（tt）产物支持，与微信小程序 / H5 并列输出到 `dist/taro/tt/`。
- tauri 前端产物目录调整为 `dist/tauri/desktop/`，与小程序端的多平台目录规则统一。
- 新增跨端 UI 语义组件层（Stack / Text / Button / Box）：页面布局代码五端一份，各端自动翻译成对应控件。
- 新增 UI 契约门禁：共享 UI 代码里出现平台专属标签时构建直接失败。
- 构建器改为插件架构：官方内置 web 构建，uTools / ZTools / 小程序 / 桌面端通过插件接入，第三方可扩展新端。
- 构建器补齐发包材料（LICENSE、包 README），并已在独立项目中实测接入可用。
- 新增更新日志按端裁剪：可给单条记录标注适用端，构建后各端产物只带自己可见的更新记录。
