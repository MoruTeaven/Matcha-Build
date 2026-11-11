# @moruteaven/matchabuild-plugin-utools

[matchabuild](https://www.npmjs.com/package/@moruteaven/matchabuild) 的 uTools 插件：vite 出前端产物 + uTools 插件清单（`plugin.json` / `preload.js`）就位与校验。

## 用法

```ts
// build.config.ts
import { defineBuildConfig } from '@moruteaven/matchabuild';
import utoolsPlugin from '@moruteaven/matchabuild-plugin-utools';

export default defineBuildConfig({
  plugins: [utoolsPlugin],
  targets: {
    utools: {
      runner: 'utools',
      dir: 'clients/utools',
      outDir: 'dist/uTools',
      plugins: [/* vite 插件 */],
      manifest: {
        kind: 'utools',
        copy: ['plugin.json', 'preload.js'],
        generate: { 'package.json': { type: 'commonjs' } },
        require: ['plugin.json', 'preload.js', 'logo.png'],
      },
      assets: ['core/assets/logo.png'],
    },
  },
});
```

`matcha build utools` 产出可直接上传 uTools 开发者平台的插件目录。

## 依赖

- peer：`@moruteaven/matchabuild`（内核导出 `applyManifest` / `applyAssets`，本插件复用，不重写拷贝/校验逻辑）

MIT License.
