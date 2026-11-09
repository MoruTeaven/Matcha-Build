import { defineConfig } from '@tarojs/cli';
import devConfig from './dev';
import prodConfig from './prod';

export default defineConfig(async (merge, { command }) => {
  const baseConfig = {
    projectName: 'mocha',
    date: '2026-11-09',
    designWidth: 750,
    deviceRatio: { 640: 2.34 / 2, 750: 1, 375: 2, 828: 1.81 },
    sourceRoot: 'src',
    outputRoot: 'dist',
    framework: 'react',
    compiler: 'webpack5',
    cache: { enable: false },
    mini: {
      postcss: {
        pxtransform: { enable: true, config: {} },
        url: { enable: true, config: { limit: 1024 } },
      },
    },
    h5: {
      publicPath: '/',
      staticDirectory: 'static',
    },
  };

  return merge({}, baseConfig, command === 'dev' ? devConfig : prodConfig);
});
