import { createElement } from 'react';
import type {
  BoxComponent,
  ButtonComponent,
  StackComponent,
  StackProps,
  TextComponent,
  TextProps,
  ButtonProps,
  BoxProps,
  TextSize,
  PrimitivesHost,
} from './contract';
import { getPrimitives } from './host';

/**
 * 语义组件：页面只 import 这里的名字，永不写平台标签。
 * 通过 createElement 保留组件边界（端实现里可以正常用 hooks）。
 * 实现由端入口注入——见 host.ts 与 BUILD-SPEC §3.5。
 */
export const Stack: StackComponent = (props: StackProps) => createElement(getPrimitives().Stack, props);
export const Text: TextComponent = (props: TextProps) => createElement(getPrimitives().Text, props);
export const Button: ButtonComponent = (props: ButtonProps) => createElement(getPrimitives().Button, props);
export const Box: BoxComponent = (props: BoxProps) => createElement(getPrimitives().Box, props);

export type {
  StackProps,
  TextProps,
  ButtonProps,
  BoxProps,
  TextSize,
  StackDirection,
  StackComponent,
  TextComponent,
  ButtonComponent,
  BoxComponent,
  PrimitivesHost,
} from './contract';
export { installPrimitives } from './host';
