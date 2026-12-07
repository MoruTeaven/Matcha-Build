/**
 * 自检配置归一化：把 build.config.ts 的 selfcheck 段（或 SDK 传入的覆盖项）
 * 合并成一份完整的运行配置。老项目零配置也能跑（给通用默认值）。
 */

export const CATEGORIES = ['config-env', 'artifacts', 'release', 'runtime'];

export const DEFAULT_SELFCHECK = {
  categories: CATEGORIES,
  /** 每个 checker 的开关：true / false / 参数对象 */
  checks: {},
  release: {
    versionPattern: '^\\d+\\.\\d+\\.\\d+$',
    changelog: { file: 'CHANGELOG.md' },
  },
  external: [],
  strict: false,
  allowSkip: [],
};

/** 检查器默认开关：mocha 专属规则默认关闭，通用规则默认开启 */
export const CHECK_DEFAULTS = {
  'config.load': true,
  'env.tools': true,
  'env.disk': true,
  'artifacts.presence': true,
  'artifacts.gates': true,
  'artifacts.manifest': true,
  'artifacts.changelog': true,
  'release.version-format': true,
  'release.manifest-version': true,
  'release.manifest-env': true,
  'release.changelog-head': false, // mocha 专属：默认关
  'release.plugin-version': true,
  'release.git-clean': false, // 强规则：默认关
  'release.git-commit': true,
  'runtime.bundle-eval': true,
  'runtime.entry-load': true,
  'runtime.manifest-refs': true,
  'runtime.storage-smoke': false, // 端实现差异大：默认关
};

function isEnabled(id, checks, categories) {
  const category = id.split('.')[0];
  const categoryMap = { 'config': 'config-env', 'env': 'config-env', 'artifacts': 'artifacts', 'release': 'release', 'runtime': 'runtime' };
  if (!categories.includes(categoryMap[category] ?? category)) return false;
  const value = checks[id];
  if (value === false) return false;
  if (value === undefined) return CHECK_DEFAULTS[id] ?? true;
  return true;
}

/**
 * 归一化配置
 * @param {object} raw - build.config.ts 的 selfcheck 段（可选）
 * @param {object} overrides - SDK/CLI 传入的覆盖项（可选）
 */
export function normalizeSelfCheck(raw = {}, overrides = {}) {
  const merged = {
    ...DEFAULT_SELFCHECK,
    ...raw,
    ...overrides,
    release: { ...DEFAULT_SELFCHECK.release, ...(raw.release ?? {}), ...(overrides.release ?? {}) },
    checks: { ...(raw.checks ?? {}), ...(overrides.checks ?? {}) },
  };

  merged.categories = Array.isArray(merged.categories) && merged.categories.length ? merged.categories : CATEGORIES;
  for (const c of merged.categories) {
    if (!CATEGORIES.includes(c)) throw new Error(`未知自检分类：${c}（可用：${CATEGORIES.join(' / ')}）`);
  }
  merged.external = Array.isArray(merged.external) ? merged.external : [];
  merged.allowSkip = Array.isArray(merged.allowSkip) ? merged.allowSkip : [];
  merged.strict = merged.strict === true;

  /** 某个 checker 是否启用；返回 false 或参数对象/true */
  merged.enabled = (id) => (isEnabled(id, merged.checks, merged.categories) ? merged.checks[id] ?? true : false);

  return merged;
}
