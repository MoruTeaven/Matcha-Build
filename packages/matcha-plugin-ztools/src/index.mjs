import {
  applyAssets,
  applyManifest,
  defineRunnerPlugin,
  getRunner,
} from '@moruteaven/matcha-build';
import { applyLowercaseAppId } from './lowercase.mjs';

/**
 * ZTools 插件式宿主：与 uTools 同构，复用内核 vite runner + 清单能力。
 */
export default defineRunnerPlugin({
  id: 'ztools',

  async build(target, ctx) {
    const front = await getRunner('vite').build(target, ctx);
    await applyAssets(target, ctx);
    await applyManifest(target, ctx);
    // ZTools 规范：应用 id 必须小写，构建期自动转换（放在 applyManifest 之后，避免被拷贝覆盖）。
    await applyLowercaseAppId(target);
    return { ...front, runner: 'ztools' };
  },

  async dev(target, ctx) {
    await getRunner('vite').dev(target, ctx);
  },
});
