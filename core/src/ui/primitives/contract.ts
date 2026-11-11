import type { CSSProperties, ReactNode } from 'react';

/**
 * UI 契约（BUILD-SPEC §3.5）：语义组件的类型定义。
 * 这里只有类型，没有实现——实现由各端注入（DOM 版 / taro 版）。
 * 契约要克制：组件宁少勿多，方法宁窄勿宽。
 */

export type TextSize = 'title' | 'body' | 'caption';

export type StackDirection = 'column' | 'row';

/** 纵向/横向布局容器（div / View） */
export interface StackProps {
  direction?: StackDirection;
  /** 间距。DOM 端为 px，taro 端自动换算 rpx（750 设计稿 ×2） */
  gap?: number;
  align?: 'flex-start' | 'center' | 'flex-end' | 'stretch';
  justify?: 'flex-start' | 'center' | 'flex-end' | 'space-between';
  /** 内边距。换算规则同 gap */
  padding?: number;
  /** 逃生口：跨端慎用，值尽量用字符串（无单位的数字在两端语义不同） */
  style?: CSSProperties;
  children?: ReactNode;
}

/** 文本（span / Text） */
export interface TextProps {
  size?: TextSize;
  color?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

/** 按钮（button / Button） */
export interface ButtonProps {
  onPress?: () => void;
  disabled?: boolean;
  /** 逃生口：同 Stack.style（跨端慎用，尺寸数字两端语义不同） */
  style?: CSSProperties;
  children?: ReactNode;
}

/** 通用块容器（div / View） */
export interface BoxProps {
  padding?: number;
  style?: CSSProperties;
  children?: ReactNode;
}

export type StackComponent = (props: StackProps) => ReactNode;
export type TextComponent = (props: TextProps) => ReactNode;
export type ButtonComponent = (props: ButtonProps) => ReactNode;
export type BoxComponent = (props: BoxProps) => ReactNode;

/** 各端注入的实现集合（installPrimitives 的参数） */
export interface PrimitivesHost {
  Stack: StackComponent;
  Text: TextComponent;
  Button: ButtonComponent;
  Box: BoxComponent;
}
