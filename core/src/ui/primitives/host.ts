import type { PrimitivesHost } from './contract';

let host: PrimitivesHost | null = null;

/** 各端入口装配时调用（Web 系：installDomPrimitives；taro：installPrimitives(taroPrimitives)） */
export function installPrimitives(impl: PrimitivesHost): void {
  host = impl;
}

/** 语义组件渲染时取实现；未装配立即失败，避免静默渲染错误 */
export function getPrimitives(): PrimitivesHost {
  if (!host) {
    throw new Error(
      'UI 契约未装配：请在端入口调用 installPrimitives（Web 系端用 @moruteaven/mocha-ui-dom 的 installDomPrimitives，taro 端用 src/ui/primitives 的 taroPrimitives）',
    );
  }
  return host;
}
