# @moruteaven/matcha-build-plugin-taro

[matcha-build](https://www.npmjs.com/package/@moruteaven/matcha-build) 的 Taro 插件：构建微信 / 抖音小程序与 H5 产物，按 `dist/taro/<platform>/` 归集。

## 用法

```ts
// build.config.ts
import { defineBuildConfig } from '@moruteaven/matcha-build';
import taroPlugin from '@moruteaven/matcha-build-plugin-taro';

export default defineBuildConfig({
  plugins: [taroPlugin],
  targets: {
    taro: {
      runner: 'taro',
      dir: 'clients/taro',
      outDir: 'dist/taro',
      platforms: ['weapp', 'tt', 'h5'],
    },
  },
});
```

`matcha build taro` 即输出各平台产物；构建期注入 `MATCHA_APP_VERSION` 供应用读取版本。

## 依赖

- peer：`@moruteaven/matcha-build`
- 项目内需已安装 Taro 编译依赖（`@tarojs/*`）与 Taro CLI；缺失时 preflight 会给出可操作报错。

MIT License.
