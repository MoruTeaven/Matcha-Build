import path from 'node:path';
import { defineConfig } from '@tarojs/cli';
import devConfig from './dev';
import prodConfig from './prod';

const coreSrc = path.resolve(__dirname, '../../../core/src');

export default defineConfig(async (merge, { command }) => {
  const baseConfig = {
    projectName: 'mocha',
    date: '2026-11-09',
    designWidth: 750,
    deviceRatio: { 640: 2.34 / 2, 750: 1, 375: 2, 828: 1.81 },
    sourceRoot: 'src',
    outputRoot: 'dist',
    plugins: [
      '@tarojs/plugin-html',
      // 鸿蒙 hybrid 插件只在启用鸿蒙构建时装载。
      // Taro 4.3.2 的 CLI 不会自动加载它——对 `--type harmony-hybrid` 硬编码了旧包名
      // `@tarojs/plugin-platform-harmony`（npm 上最高 3.6.0，依赖 Taro 3.x，与 4.3.2 不兼容），
      // 真正配套 4.x 的 `plugin-platform-harmony-hybrid` 必须显式注册。
      // 默认不装，避免影响 weapp / h5 / tt 的构建。
      ...(process.env.MATCHA_INCLUDE_HARMONY === '1'
        ? ['@tarojs/plugin-platform-harmony-hybrid']
        : []),
    ],
    framework: 'react',
    compiler: 'webpack5',
    cache: { enable: false },
    defineConstants: {
      __APP_VERSION__: JSON.stringify(process.env.MATCHA_APP_VERSION ?? '0.0.0'),
      __PLATFORM__: JSON.stringify('taro'),
    },
    // quiet 关掉会清屏的 fancy 进度条（CI/日志场景更干净），编译错误仍会输出
    logger: {
      stats: false,
      quiet: true,
    },
    mini: {
      // core 的 TS 源码在 clients/taro/src 之外，必须显式纳入编译范围，
      // 否则 webpack 找不到能处理 .ts/.tsx 的 loader
      compile: {
        include: [coreSrc],
      },
      postcss: {
        pxtransform: { enable: true, config: {} },
        url: { enable: true, config: { limit: 1024 } },
      },
    },
    h5: {
      publicPath: '/',
      staticDirectory: 'static',
      compile: {
        include: [coreSrc],
      },
    },
  };

  return merge({}, baseConfig, command === 'dev' ? devConfig : prodConfig);
});
