/** 纯逻辑：不依赖 DOM、不依赖任何平台 SDK */
export function buildGreeting(platformLabel: string): string {
  return `mocha 已运行在 ${platformLabel}`;
}
