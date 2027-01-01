/**
 * flash-routing-fixture.mjs —— 模型路由新模块的确定性断言 fixture。
 *
 * 约束（plan §5 V1）：
 * - **只测新模块**，不访问生产环境、不访问网络、不触发真实 LLM；
 * - 主模块（`lib/index.js`）经 `import()` 加载时**不得有副作用**——它的 `apply` 只在被调用时
 *   才注册东西，`import` 本身只取常量/纯函数；
 * - 所有结论用**机器 assert**，不靠 print。
 *
 * 用法（stdout 为 JSON，退出码非 0 即失败）：
 *   node flash-routing-fixture.mjs <插件 lib 目录绝对路径>
 *
 * 由 `test_flash_routing.py`（stdlib unittest）驱动，两者都进入常驻测试。
 */
import { deepStrictEqual } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve as resolvePath } from 'node:path';

const libDir = process.argv[2];
if (!libDir) {
  console.error('usage: node flash-routing-fixture.mjs <plugin lib dir>');
  process.exit(2);
}

/**
 * 极简断言收集器：每条都记录成 {name, ok, detail}，最后统一输出。
 *
 * **必须 await**：否则 async 用例返回的 Promise 会被当成"成功 detail"直接记绿，
 * 里面的断言根本没跑——那正是假绿。这里显式 await 回调并把 rejection 记成失败。
 */
const results = [];
async function check(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail: detail === undefined ? '' : String(detail) });
  } catch (error) {
    results.push({ name, ok: false, detail: `${error.name}: ${error.message}` });
  }
}
function assert(cond, message) {
  if (!cond) throw new Error(message ?? 'assertion failed');
}
function assertEqual(actual, expected, message) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${message ?? 'not equal'}: got ${a}, want ${b}`);
}
function assertThrows(fn, message) {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  if (!threw) throw new Error(message ?? 'expected a throw, got none');
}

const policyUrl = pathToFileURL(resolvePath(libDir, 'policy.js')).href;
const delegationUrl = pathToFileURL(resolvePath(libDir, 'delegation.js')).href;
const setupUrl = pathToFileURL(resolvePath(libDir, 'setup.js')).href;
const teamFitUrl = pathToFileURL(resolvePath(libDir, 'team-fit.js')).href;
const entryUrl = pathToFileURL(resolvePath(libDir, 'index.js')).href;

const policy = await import(policyUrl);
const delegation = await import(delegationUrl);
const setup = await import(setupUrl);
const teamFit = await import(teamFitUrl);
const entry = await import(entryUrl);
const { installWatchdog, sumUsage } = await import(pathToFileURL(resolvePath(libDir, 'watchdog.js')).href);
const autoUpdate = await import(pathToFileURL(resolvePath(libDir, 'auto-update.js')).href);
const { default: schema } = await import('@deepseek-ai/schemastery');

/**
 * 真实原生 `subagent` 定义的 parameters 形状（2026-10-05 在运行中的宿主里实测）。
 *
 * 宿主 `defineTool` 交付的是 JSON Schema：`provider` / `model` 在 `properties` 下，
 * 顶层没有这两个键（实测 `hasTopLevelProvider=false` / `hasPropertiesProvider=true`）。
 * mock 必须与宿主一致——旧 mock 写成顶层 `{provider, model}`，正是它让 fixture 放过了
 * 那个"四个工具一个都装不上"的契约误判。
 */
const NATIVE_SUBAGENT_PARAMETERS = {
  type: 'object',
  properties: {
    description: { type: 'string' },
    prompt: { type: 'string' },
    provider: { type: 'string' },
    model: { type: 'string' },
    reasoning_effort: { type: 'string' },
    run_in_background: { type: 'boolean' },
  },
  required: ['description', 'prompt'],
};

/** 原生 subagent 定义替身：parameters 用真实 JSON Schema 形状。 */
function nativeSubagentDefinition() {
  return {
    parameters: structuredClone(NATIVE_SUBAGENT_PARAMETERS),
    output: { schema: { type: 'object' }, render: () => [] },
  };
}

/**
 * 构造 fake agent 的 `session` 替身。**两份 header 数据别合并**（生产实现故意分开读）：
 *
 * - `header` 是 **durable session header**，也是 `roleOf(agent)` 的唯一角色判据：
 *   宿主 `dsh-session` 只允许 `origin` 为 `'subagent'` 或省略，`delegationDepth` 为非负安全整数；
 *   顶层会话用 `{}` / `{ delegationDepth: 0 }`，子代用 `{ origin: 'subagent', delegationDepth: 1 }`。
 * - `requestHeader()` 是 0.2.2 的 `EpochHeader`（`{config, tools}`，**没有** origin/depth），
 *   只供执行期读路由，不能拿来判角色。
 *
 * @param header - durable header（roleOf 判据）。
 * @param requestHeader - 执行期 header 读取器。
 * @returns `{ header, requestHeader }`。
 */
function makeSession(header, requestHeader = () => ({})) {
  return { header, requestHeader };
}

/** 顶层 fake agent 的 session（宿主里根会话没有 origin，depth 为 0）。 */
function rootSession(requestHeader) {
  return makeSession({ delegationDepth: 0 }, requestHeader);
}

/** 子代 fake agent 的 session（宿主唯一的 origin 取值就是 'subagent'）。 */
function childSession(requestHeader, depth = 1) {
  return makeSession({ origin: 'subagent', delegationDepth: depth }, requestHeader);
}

/**
 * fixture 用的「agent 自己的 ctx」替身。
 *
 * 生产实现经 **agent 自己的 ctx** 注册（宿主官方指引：`dsh-tools:2634` 的重复注册报错原文
 * "register through that agent's `agent.ctx` instead"），不再自建 scope。所以这里给出
 * `{get, tools, on}` 三件套，并把每个注册的 disposer 包一层记进 `disposedRegistrations`——
 * 这样"卸载时确实回收了该 agent 上的注册"仍被真实断言，而不是被替身抹平。
 *
 * 注意：本 helper 只造 ctx；**agent 对象本身的 durable `session.header`** 由各 case 用
 * `rootSession(...)` / `childSession(...)` 提供（roleOf 的新判据）。
 *
 * @param shared - `{get, tools, on, disposedRegistrations}` 收集器。
 * @returns 可直接挂到 candidate agent 上的 ctx 替身。
 */
function makeAgentCtx(shared) {
  const record = (label, disposer) => () => {
    shared.disposedRegistrations?.push(label);
    return disposer?.();
  };
  return {
    get: shared.get,
    tools: {
      ...shared.tools,
      register: (definition) => record(definition.name, shared.tools.register(definition)),
      guard: (guard) => record('guard', shared.tools.guard(guard)),
    },
    on: (event, callback) => record(event, shared.on(event, callback)),
  };
}

/**
 * 宿主 `dsh-tools` 的 `assertSupportedJsonSchema` 子集（镜像实现，用于常驻守护）。
 *
 * 为什么必须常驻：`tools.register` 会**校验 `output.schema`**（`dsh-tools:2882`），违规直接抛
 * `JsonSchemaError`。2026-10-05 真实宿主实测：把 `required: true` 写在 `type:"string"` 上时，
 * 三个控制工具全部注册失败 → 整个安装 try 块抛异常 → 清理后**零注册**（四个工具全无）。
 * 旧 fixture 把 `register` mock 成 no-op，这类错误完全不可见——所以这里按宿主规则自己校验。
 *
 * 规则取自 `dsh-tools:163-260`：关键字白名单 `type/oneOf/properties/required/additionalProperties/
 * items/enum/const` + 注解 `description/title/default/examples`；`type` 必须是单一字符串；
 * `required` 只允许出现在 `object` 上且为**字符串数组**并命名已声明属性；`items` 只允许在 `array` 上。
 */
const SUPPORTED_SCHEMA_KEYWORDS = new Set([
  'type',
  'oneOf',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'enum',
  'const',
  'description',
  'title',
  'default',
  'examples',
]);
const SUPPORTED_SCHEMA_TYPES = ['object', 'array', 'string', 'number', 'integer', 'boolean', 'null'];
const KEYWORD_ALLOWED_TYPES = {
  properties: ['object'],
  required: ['object'],
  additionalProperties: ['object'],
  items: ['array'],
  enum: ['string', 'number', 'integer', 'boolean', 'null'],
  const: ['string', 'number', 'integer', 'boolean', 'null'],
};

/** 收集违反宿主子集的诊断（空数组＝合法）。 */
function schemaViolations(schema, path = 'schema', out = []) {
  if (schema === null || typeof schema !== 'object' || Array.isArray(schema)) {
    out.push(`${path} must be a schema object`);
    return out;
  }
  for (const key of Object.keys(schema)) {
    if (!SUPPORTED_SCHEMA_KEYWORDS.has(key)) out.push(`${path}.${key} is not a supported keyword`);
  }
  const hasType = Object.hasOwn(schema, 'type');
  const hasOneOf = Object.hasOwn(schema, 'oneOf');
  if (hasType && hasOneOf) {
    out.push(`${path} cannot declare both type and oneOf`);
    return out;
  }
  if (hasOneOf) {
    if (!Array.isArray(schema.oneOf) || schema.oneOf.length < 2) {
      out.push(`${path}.oneOf must be an array of at least two schemas`);
    } else {
      schema.oneOf.forEach((entry, index) => schemaViolations(entry, `${path}.oneOf[${index}]`, out));
    }
    return out;
  }
  if (!hasType) {
    out.push(`${path} must declare type or oneOf`);
    return out;
  }
  const type = schema.type;
  if (typeof type !== 'string' || !SUPPORTED_SCHEMA_TYPES.includes(type)) {
    out.push(`${path}.type must be one of ${SUPPORTED_SCHEMA_TYPES.join('/')}`);
    return out;
  }
  for (const [key, allowed] of Object.entries(KEYWORD_ALLOWED_TYPES)) {
    if (Object.hasOwn(schema, key) && !allowed.includes(type)) {
      out.push(`${path}.${key} is not supported on type "${type}"`);
    }
  }
  if (type === 'object') {
    if (Object.hasOwn(schema, 'properties')) {
      const properties = schema.properties;
      if (properties === null || typeof properties !== 'object' || Array.isArray(properties)) {
        out.push(`${path}.properties must be an object of schemas`);
      } else {
        for (const [key, entry] of Object.entries(properties)) {
          schemaViolations(entry, `${path}.properties.${key}`, out);
        }
        if (Object.hasOwn(schema, 'required')) {
          if (!Array.isArray(schema.required) || schema.required.some((entry) => typeof entry !== 'string')) {
            out.push(`${path}.required must be an array of strings`);
          } else {
            for (const key of schema.required) {
              if (!Object.hasOwn(properties, key)) out.push(`${path}.required names "${key}" which is not in properties`);
            }
          }
        }
      }
    }
    if (Object.hasOwn(schema, 'additionalProperties') && typeof schema.additionalProperties !== 'boolean') {
      out.push(`${path}.additionalProperties must be a boolean`);
    }
  }
  if (type === 'array' && Object.hasOwn(schema, 'items')) schemaViolations(schema.items, `${path}.items`, out);
  return out;
}

/** 断言 schema 落在宿主支持的子集内（否则 register 会抛 JsonSchemaError）。 */
function assertSupportedSchema(schema, label) {
  const violations = schemaViolations(schema);
  assert(violations.length === 0, `${label} 不是宿主支持的 JSON Schema 子集: ${violations.join('; ')}`);
}

/**
 * 断言值是**无损 JSON 值**（镜像宿主 `dsh-util-values` 的 `isJsonValue` 判据）。
 *
 * 为什么必须单独守**值**：`assertSupportedSchema` 只校验 schema，不校验值。宿主对工具返回值
 * 还有一道无损 JSON 校验，`snapshotToolValue` 会对不合规的值抛 ToolOutputError——整个工具返回值
 * 变成错误结果。2026-10-19 实测：`{..., note: undefined}` → `isJsonValue=false`；**不带该键** → true。
 * 即"键存在但值为 undefined"过不了，而 `value.note === undefined` 这种断言对两种形状**都成立**，
 * 所以坏形状曾经从测试里逃逸（`list_subagents` / `wait_subagents` 恰好在"有子代 running"这个
 * 主用例下把错误结果交给模型）。
 *
 * 规则：`null` / 数组 / 仅含无损值的对象 / string·number·boolean 合法；对象**自有可枚举键**的
 * 值不得是 `undefined`，也不得是函数、symbol、bigint。
 */
function assertLosslessJsonValue(value, path = 'value') {
  if (value === null) return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertLosslessJsonValue(item, `${path}[${index}]`));
    return;
  }
  if (typeof value === 'object') {
    for (const key of Object.keys(value)) {
      assert(
        value[key] !== undefined,
        `${path}.${key} 的值是 undefined——宿主的无损 JSON 校验会拒绝整个工具返回值（键存在即为违规）`,
      );
      assertLosslessJsonValue(value[key], `${path}.${key}`);
    }
    return;
  }
  assert(['string', 'number', 'boolean'].includes(typeof value), `${path} 不是无损 JSON 值（${typeof value}）`);
}

// ── 1. 唯一规则：模型 ID 以 flash 结尾 ────────────────────────────────────────
await check('isFlashModel: 小写后缀命中', () => {
  assert(policy.isFlashModel('deepseek-flash') === true);
});
await check('isFlashModel: 大写后缀命中（大小写不敏感）', () => {
  assert(policy.isFlashModel('DeepSeek-FLASH') === true);
  assert(policy.isFlashModel('deepseek-Flash') === true);
});
await check('isFlashModel: 非后缀不误命中', () => {
  assert(policy.isFlashModel('flash-lite') === false, 'flash-lite 不是后缀');
  assert(policy.isFlashModel('flash') === true, 'flash 本身是后缀');
  assert(policy.isFlashModel('example-v4-flashx') === false);
  assert(policy.isFlashModel('example-main') === false);
});
await check('isFlashModel: provider 名不参与判断', () => {
  // 唯一规则只看 model id；这些是 provider 名/其他标识，不该被当成 Flash。
  assert(policy.isFlashModel('fixture-executor') === false);
  assert(policy.isFlashModel('fixture-account') === false);
  assert(policy.isFlashModel('fixture-expert') === false);
});
await check('isFlashModel: 空值/非字符串安全', () => {
  assert(policy.isFlashModel(undefined) === false);
  assert(policy.isFlashModel(null) === false);
  assert(policy.isFlashModel('') === false);
  assert(policy.isFlashModel(123) === false);
});
// ── 1b. 模式判定：路由匹配取代 flash 后缀（后缀只是 economyRoutes 为空时的 legacy 回退）──
// 判定口径（plan §2.2）：① executor 的 provider+model 完全相等；② 命中 economyRoutes
// （双方 provider 都非空时都比，任一方为空时只比 model）；③ economyRoutes 为空时回退 flash 后缀。
const MODE_CFG = Object.freeze({
  executor: Object.freeze({ provider: 'exec-provider', model: 'exec-model', reasoningEffort: 'max' }),
  economyRoutes: Object.freeze([]),
});

await check('modeForRoute: 与 executor 的 provider+model 完全相等 → economize', () => {
  assertEqual(policy.modeForRoute({ provider: 'exec-provider', model: 'exec-model' }, MODE_CFG), 'economize');
  assertEqual(policy.modeForRoute({ provider: 'exec-provider', model: 'exec-model' }, MODE_CFG), policy.MODE_ECONOMIZE);
});

await check('modeForRoute: 命中 economyRoutes（provider+model 都比）→ economize', () => {
  const cfg = { executor: { provider: '', model: '' }, economyRoutes: [{ provider: 'eco-provider', model: 'eco-model' }] };
  assertEqual(policy.modeForRoute({ provider: 'eco-provider', model: 'eco-model' }, cfg), 'economize');
  assertEqual(policy.modeForRoute({ provider: 'other-provider', model: 'eco-model' }, cfg), 'boss', 'provider 不同且两边都非空 → 不命中');
  assertEqual(policy.modeForRoute({ provider: 'eco-provider', model: 'other-model' }, cfg), 'boss', 'model 不同 → 不命中');
});

await check('modeForRoute: 仅 model 命中（任一方 provider 为空）→ economize', () => {
  const cfgNoProvider = { economyRoutes: [{ provider: '', model: 'eco-model' }] };
  assertEqual(policy.modeForRoute({ provider: 'any-provider', model: 'eco-model' }, cfgNoProvider), 'economize', '条目 provider 为空 → 只比 model');
  const cfgWithProvider = { economyRoutes: [{ provider: 'eco-provider', model: 'eco-model' }] };
  assertEqual(policy.modeForRoute({ provider: '', model: 'eco-model' }, cfgWithProvider), 'economize', 'route provider 为空 → 只比 model');
});

await check('modeForRoute: 不命中 → boss（含 model 缺失/空）', () => {
  assertEqual(policy.modeForRoute({ provider: 'other-provider', model: 'other-model' }, MODE_CFG), 'boss');
  assertEqual(policy.modeForRoute({ provider: 'exec-provider', model: 'other-model' }, MODE_CFG), 'boss');
  assertEqual(policy.modeForRoute({ provider: 'exec-provider', model: '' }, MODE_CFG), 'boss', '空 model 不猜模式');
  assertEqual(policy.modeForRoute({ provider: 'exec-provider' }, MODE_CFG), 'boss');
  assertEqual(policy.modeForRoute(undefined, MODE_CFG), 'boss');
  assertEqual(policy.modeForRoute({ provider: 'exec-provider', model: 'exec-model' }, undefined), 'boss', '无 cfg 时不命中');
});

await check('modeForRoute: economyRoutes 为空时保留 flash 后缀兼容（legacy）', () => {
  const cfg = { executor: { provider: '', model: '' }, economyRoutes: [] };
  assertEqual(policy.modeForRoute({ provider: 'any-provider', model: 'deepseek-flash' }, cfg), 'economize');
  assertEqual(policy.modeForRoute({ provider: 'any-provider', model: 'DEEPSEEK-FLASH' }, cfg), 'economize', '大小写不敏感');
  assertEqual(policy.modeForRoute({ provider: 'any-provider', model: 'flash-lite' }, cfg), 'boss', '后缀才算');
});

await check('modeForRoute: economyRoutes 非空时 flash 后缀失效（旧规则不再参与）', () => {
  const cfg = { executor: { provider: '', model: '' }, economyRoutes: [{ provider: '', model: 'explicit-model' }] };
  assertEqual(policy.modeForRoute({ provider: 'any-provider', model: 'deepseek-flash' }, cfg), 'boss', '配了显式列表就不再用后缀猜');
  assertEqual(policy.modeForRoute({ provider: 'any-provider', model: 'explicit-model' }, cfg), 'economize');
});

// ── 2. 角色判定：durable session header（origin/depth）+ options 冷恢复兜底 ────────
// 旧实现读 EpochHeader（0.2.2 的 requestHeader 里没有 origin/depth），导致冷恢复子代
// 永远判成 root；新实现读 agent.session.header，并允许 options.subagentDepth 兜底。
await check('roleOf: header.origin=subagent 判 child', () => {
  assertEqual(policy.roleOf({ session: makeSession({ origin: 'subagent' }) }), 'child');
  assertEqual(policy.roleOf({ session: makeSession({ origin: 'subagent', delegationDepth: 0 }) }), 'child', 'origin 命中即可，不要求 depth');
});
await check('roleOf: header.delegationDepth > 0 判 child', () => {
  for (const depth of [1, 2, 7]) {
    assertEqual(policy.roleOf({ session: makeSession({ delegationDepth: depth }) }), 'child', `depth=${depth} 应判 child`);
  }
  assertEqual(policy.roleOf({ session: makeSession({ origin: 'anything-else', delegationDepth: 1 }) }), 'child', 'depth 判据独立于 origin 的非法值');
});
await check('roleOf: options.subagentDepth > 0 判 child（冷恢复没有 header.depth 时的兜底）', () => {
  assertEqual(policy.roleOf({ options: { subagentDepth: 1 } }), 'child');
  assertEqual(policy.roleOf({ options: { subagentDepth: 3 } }), 'child');
});
await check('roleOf: 顶层（无 origin、无正 depth）判 root', () => {
  assertEqual(policy.roleOf({ session: makeSession({}), options: {} }), 'root');
  assertEqual(policy.roleOf({ session: makeSession({ delegationDepth: 0 }), options: { subagentDepth: 0 } }), 'root');
  assertEqual(policy.roleOf(undefined), 'root');
  assertEqual(policy.roleOf({}), 'root');
  // 普通 fork 带 parentSession，但没有 subagent origin/正 depth —— 不是子代。
  assertEqual(policy.roleOf({ session: makeSession({ parentSession: 'sess-abc' }) }), 'root', 'parentSession 不能单独当子代依据');
});
await check('roleOf: 优先级 origin > header.depth > options.depth（任一命中即 child）', () => {
  assertEqual(
    policy.roleOf({ session: makeSession({ origin: 'subagent', delegationDepth: 0 }), options: { subagentDepth: 0 } }),
    'child',
    'origin=subagent 优先，其它判据为 0 也不影响',
  );
  assertEqual(
    policy.roleOf({ session: makeSession({ delegationDepth: 1 }), options: { subagentDepth: 0 } }),
    'child',
    'header.depth 次之',
  );
  assertEqual(
    policy.roleOf({ session: makeSession({ delegationDepth: 0 }), options: { subagentDepth: 2 } }),
    'child',
    'options 兜底第三',
  );
});
await check('roleOf: session 缺失时只用 options（不抛）', () => {
  assertEqual(policy.roleOf({ options: { subagentDepth: 1 } }), 'child');
  assertEqual(policy.roleOf({ options: {} }), 'root');
  assertEqual(policy.roleOf({ session: undefined, options: { subagentDepth: 0 } }), 'root');
  assertEqual(policy.roleOf({ session: null, options: { subagentDepth: 2 } }), 'child');
});
await check('roleOf: 非法 depth 值不判 child', () => {
  for (const bad of ['1', NaN, Infinity, -Infinity, -1, null, true, {}]) {
    assertEqual(
      policy.roleOf({ session: makeSession({ delegationDepth: bad }), options: {} }),
      'root',
      `header.delegationDepth=${String(bad)} 不该判 child`,
    );
    assertEqual(policy.roleOf({ options: { subagentDepth: bad } }), 'root', `options.subagentDepth=${String(bad)} 不该判 child`);
  }
});
await check('resolveCallerRole: 无 agent 明确失败', () => {
  const r = policy.resolveCallerRole({});
  assert(r.ok === false, 'exec.agent 缺失必须失败');
  assert(/calling agent/.test(r.reason));
});
await check('resolveCallerRole: 过期 agent（无 requestHeader）失败', () => {
  const r = policy.resolveCallerRole({ agent: { id: 'a', session: {}, options: {} } });
  assert(r.ok === false, '无 session.requestHeader 视为过期身份');
});
await check('resolveCallerRole: live root 成功（角色来自 durable header）', () => {
  const agent = {
    id: 'a',
    options: { model: 'example-main' },
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
  };
  const r = policy.resolveCallerRole({ agent });
  assert(r.ok === true);
  assert(r.role === 'root');
  assert(r.agent === agent, 'resolveCallerRole 必须回传 agent');
  assertEqual(r.header.id, 's1', 'header 取的是 session.requestHeader()（执行期 header）');
});

// ── 3. 显式 pair 的完整性与路由默认值 ────────────────────────────────────────
await check('classifyExplicitRoute: 完整 pair', () => {
  assertEqual(policy.classifyExplicitRoute({ provider: 'fixture-expert', model: 'example-opus' }), {
    kind: 'pair', provider: 'fixture-expert', model: 'example-opus',
  });
});
await check('classifyExplicitRoute: 只有 provider 立即失败', () => {
  const r = policy.classifyExplicitRoute({ provider: 'fixture-expert' });
  assert(r.kind === 'invalid');
  assert(/model/.test(r.reason));
});
await check('classifyExplicitRoute: 只有 model 立即失败', () => {
  const r = policy.classifyExplicitRoute({ model: 'example-opus' });
  assert(r.kind === 'invalid');
  assert(/provider/.test(r.reason));
});
await check('classifyExplicitRoute: 都没有 = none', () => {
  assertEqual(policy.classifyExplicitRoute({ prompt: 'x' }), { kind: 'none' });
});

const EXECUTOR = { provider: 'fixture-executor', model: 'example-v4-flash', reasoningEffort: 'low' };

await check('resolveDelegationArgs: Flash 模式不补任何 route', () => {
  const r = policy.resolveDelegationArgs({ prompt: 'x' }, 'economize', EXECUTOR);
  assert(r.ok === true);
  assert(r.applied === 'inherit');
  assert(r.args.provider === undefined, 'Flash 不该注入 provider');
  assert(r.args.model === undefined, 'Flash 不该注入 model');
});
await check('resolveDelegationArgs: 非 Flash 尊重 executor 显式配置 low', () => {
  const r = policy.resolveDelegationArgs({ prompt: 'x' }, 'boss', EXECUTOR);
  assert(r.ok === true);
  assert(r.applied === 'executor');
  assertEqual([r.args.provider, r.args.model, r.args.reasoning_effort], ['fixture-executor', 'example-v4-flash', 'low']);
});
await check('resolveDelegationArgs: executor 未配置 effort 时缺省 max', () => {
  const resolved = policy.resolveDelegationArgs({ prompt: 'x' }, 'boss', { provider: EXECUTOR.provider, model: EXECUTOR.model });
  assert(resolved.ok === true);
  assertEqual(resolved.args.reasoning_effort, 'max');
});
await check('resolveDelegationArgs: 显式偏离推荐档位时保留调用方选择并标记 deviation 供工具层要求理由', () => {
  for (const effort of ['low', 'off', 'high', 'xhigh']) {
    const resolved = policy.resolveDelegationArgs({ prompt: 'x', reasoning_effort: effort }, 'boss', { ...EXECUTOR, reasoningEffort: 'max' });
    assert(resolved.ok === true);
    assertEqual(resolved.args.reasoning_effort, effort, `调用方显式传 ${effort} 时应保留，不硬覆盖`);
    assertEqual(resolved.deviation, true, '显式档位与推荐值不同必须标记偏离');
    assertEqual(resolved.recommendedEffort, 'max', '偏离结果必须带出推荐档位供提示');
  }
  const same = policy.resolveDelegationArgs({ prompt: 'x', reasoning_effort: 'max' }, 'boss', { ...EXECUTOR, reasoningEffort: 'max' });
  assertEqual(same.args.reasoning_effort, 'max');
  assertEqual(same.deviation, undefined, '显式档位与推荐值相同不算偏离');
});
await check('resolveDelegationArgs: 旧配置显式 executor 档位作为推荐，调用方显式值优先', () => {
  const r = policy.resolveDelegationArgs({ prompt: 'x', reasoning_effort: 'max' }, 'boss', EXECUTOR);
  assertEqual(r.args.reasoning_effort, 'max', '调用方显式档位保留');
  assertEqual(r.args.provider, 'fixture-executor', 'route 仍补 executor');
  assertEqual(r.deviation, true);
  assertEqual(r.recommendedEffort, 'low', '旧配置的 low 作为推荐档位带出');
  const omitted = policy.resolveDelegationArgs({ prompt: 'x' }, 'boss', EXECUTOR);
  assertEqual(omitted.args.reasoning_effort, 'low', '未点名档位时自动采用旧配置推荐值');
  assertEqual(omitted.deviation, undefined);
});
await check('resolveDelegationArgs: 把 default/(default) 这类填空标记当成没点名档位', () => {
  for (const marker of ['default', '(default)']) {
    const resolved = policy.resolveDelegationArgs(
      { prompt: 'x', provider: 'fixture-expert', model: 'example-opus', reasoning_effort: marker },
      'boss',
      EXECUTOR,
      { executors: [], experts: [{ provider: 'fixture-expert', model: 'example-opus', reasoningEffort: 'high' }] },
    );
    assert(resolved.ok === true);
    assertEqual(resolved.args.reasoning_effort, 'high', `marker=${marker} 应回落到配置档位 high`);
  }
  const unconfigured = policy.resolveDelegationArgs(
    { prompt: 'x', provider: 'fixture-expert', model: 'example-opus', reasoning_effort: 'JSONP-not-a-marker' },
    'boss',
    EXECUTOR,
    { executors: [], experts: [{ provider: 'fixture-expert', model: 'example-opus', reasoningEffort: '' }] },
  );
  assertEqual(unconfigured.args.reasoning_effort, 'JSONP-not-a-marker', '留空的模型保留调用方传值，非 marker 不被删除');
  const boss = policy.resolveDelegationArgs({ prompt: 'x', reasoning_effort: 'default' }, 'boss', EXECUTOR);
  assertEqual(boss.args.reasoning_effort, 'low', '标记值应回落到执行档的默认档位');
});
await check('resolveDelegationArgs: 完整显式 pair 不被改写、不注入 effort', () => {
  const r = policy.resolveDelegationArgs(
    { prompt: 'x', provider: 'fixture-expert', model: 'example-opus' },
    'boss',
    EXECUTOR,
  );
  assert(r.applied === 'explicit');
  assertEqual([r.args.provider, r.args.model], ['fixture-expert', 'example-opus']);
  assert(r.args.reasoning_effort === undefined, '完整显式路线不注入策略 effort');
});
await check('resolveDelegationArgs: half pair 失败，不偷偷补 Go', () => {
  const r = policy.resolveDelegationArgs({ prompt: 'x', provider: 'fixture-expert' }, 'boss', EXECUTOR);
  assert(r.ok === false, 'half pair 必须失败');
  assert(r.reason.includes('model'));
});
await check('resolveDelegationArgs: 非 Flash 但 executor 未配置 → 明确失败', () => {
  const r = policy.resolveDelegationArgs({ prompt: 'x' }, 'boss', { provider: '', model: '', reasoningEffort: 'low' });
  assert(r.ok === false, '没有 executor 配置时必须失败而不是静默继承');
});
await check('resolveDelegationArgs: 输入不被修改（Frozen input 不变）', () => {
  const original = Object.freeze({ prompt: 'x' });
  const r = policy.resolveDelegationArgs(original, 'boss', EXECUTOR);
  assert(r.ok === true);
  assertEqual(Object.keys(original), ['prompt'], '原参数对象不得被改写');
  assert(original.provider === undefined);
  assert(r.args !== original, '必须返回派生对象，不是同一个引用');
});

// ── 3b. 允许集合：显式点名能落到哪些模型上 ────────────────────────────────────
await check('configuredRouteKeys: 两组列表生效，economyRoutes 不算可点名', () => {
  const keys = policy.configuredRouteKeys({
    modelGroups: {
      executors: [{ provider: 'p1', model: 'm1' }],
      experts: [{ provider: 'p2', model: 'm2' }],
    },
    executor: { provider: 'ignored', model: 'ignored' },
    experts: [{ provider: 'ignored', model: 'ignored' }],
    economyRoutes: [{ provider: 'p3', model: 'm3' }],
  });
  assert(keys.has(policy.routeKey({ provider: 'p1', model: 'm1' })), '执行组必须可点名');
  assert(keys.has(policy.routeKey({ provider: 'p2', model: 'm2' })), '专家组必须可点名');
  assert(!keys.has(policy.routeKey({ provider: 'ignored', model: 'ignored' })), '两组生效时旧 executor/experts 不再参与');
  assert(!keys.has(policy.routeKey({ provider: 'p3', model: 'm3' })), 'economyRoutes 只判定 Flash 模式，不是派活列表');
  assertEqual(keys.size, 2);
});
await check('configuredRouteKeys: legacy（undefined 或字符串 legacy）回退 executor + experts', () => {
  for (const modelGroups of [undefined, 'legacy']) {
    const keys = policy.configuredRouteKeys({
      modelGroups,
      executor: EXECUTOR,
      experts: [{ provider: 'fixture-expert', model: 'example-opus' }],
    });
    assert(keys.has(policy.routeKey(EXECUTOR)), `modelGroups=${String(modelGroups)} 时执行路由必须可点名`);
    assert(keys.has(policy.routeKey({ provider: 'fixture-expert', model: 'example-opus' })), 'legacy 专家组必须可点名');
    assertEqual(keys.size, 2);
  }
});
await check('configuredRouteKeys: fallbacks[].alternatives 纳入允许集合（看护改派用）', () => {
  const fallback = { provider: 'fixture-fallback', model: 'example-backup' };
  const keys = policy.configuredRouteKeys({
    modelGroups: { executors: [{ provider: 'p1', model: 'm1' }], experts: [] },
    fallbacks: [
      { primary: { provider: 'p1', model: 'm1' }, alternatives: [fallback] },
      null,
      { primary: { provider: 'x', model: 'y' } },
    ],
  });
  assert(keys.has(policy.routeKey(fallback)), '旧备选链必须可点名，否则看护改派会被门禁误杀');
});
await check('configuredRouteKeys: 缺 provider/model 的行不收；routeInConfiguration 只认完整 pair', () => {
  const keys = policy.configuredRouteKeys({
    modelGroups: undefined,
    executor: { provider: 'p1', model: '' },
    experts: [{ provider: '', model: 'm2' }, null, { provider: 'p3', model: 'm3' }],
  });
  assertEqual([...keys], [policy.routeKey({ provider: 'p3', model: 'm3' })], '只收 provider 与 model 都非空的行');
  const configured = { modelGroups: { executors: [{ provider: 'p1', model: 'm1' }], experts: [] } };
  assert(policy.routeInConfiguration({ provider: 'p1', model: 'm1' }, configured), '配置内完整 pair 必须放行');
  assert(!policy.routeInConfiguration({ provider: 'p1', model: 'm2' }, configured), '配置外完整 pair 必须拒绝');
  assert(!policy.routeInConfiguration({ provider: 'p1' }, configured), '缺 model 不算配置内');
  assert(!policy.routeInConfiguration({ provider: 'p1', model: 'm1' }), '没有配置快照时不得放行');
});

// ── 4. assembly 路由解析：变量优先、缺 model 报错、listener 回退 agent.options ────
await check('routeFromAssembly: provider+model 变量都取到', () => {
  assertEqual(policy.routeFromAssembly({ variables: { provider: 'fixture-main', model: 'example-main' } }), {
    provider: 'fixture-main',
    model: 'example-main',
  });
});
await check('routeFromAssembly: 只有 model 时 provider 为空串', () => {
  assertEqual(policy.routeFromAssembly({ variables: { model: 'deepseek-flash' } }), { provider: '', model: 'deepseek-flash' });
  assertEqual(policy.routeFromAssembly({ variables: { provider: 42, model: 'm' } }), { provider: '', model: 'm' }, '非字符串 provider 按空串处理');
});
await check('routeFromAssembly: model 缺失/空值明确报错，不猜模型', () => {
  assertThrows(() => policy.routeFromAssembly({ variables: {} }), '缺 model 必须抛错');
  assertThrows(() => policy.routeFromAssembly({ variables: { model: '' } }), '空 model 必须抛错');
  assertThrows(() => policy.routeFromAssembly({}), '无 variables 必须抛错');
  assertThrows(() => policy.routeFromAssembly(undefined), 'undefined assembly 必须抛错');
});
await check('assembly listener: variables 缺 model 时回退 agent.options；缺两处不崩且警告', async () => {
  const assemblyListeners = [];
  const lookedUpServices = [];
  const warns = [];
  const disposedRegistrations = [];
  const candidate = {
    id: 'options-root',
    ctx: {},
    // durable header 判 root；requestHeader 的 config 故意与 options 不同，证明回退读的是 options。
    session: rootSession(() => ({ id: 's-opt', config: { provider: 'header-provider', model: 'header-model' } })),
    options: { provider: 'opt-provider', model: 'opt-model' },
  };
  const tools = {
    get: (name) => (name === 'subagent' ? nativeSubagentDefinition() : name === 'list_subagent_models' ? {} : undefined),
    register: () => () => {},
    guard: () => () => {},
  };
  const fakeCtx = {
    logger: { info() {}, warn: (m) => warns.push(m), error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    get: (name) => {
      lookedUpServices.push(name);
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({
    get: fakeCtx.get,
    tools,
    on: (event, listener) => {
      if (event === 'system-prompt/assemble') assemblyListeners.push(listener);
      return () => {};
    },
    disposedRegistrations,
  });
  entry.apply(fakeCtx, entry.Config({ enabled: true, executor: EXECUTOR }));
  await new Promise((resolve) => setTimeout(resolve, 50));
  assertEqual(assemblyListeners.length, 1);
  const listener = assemblyListeners[0];
  const expectedFor = (route) =>
    policy.routingTextFor('root', route, { executor: EXECUTOR, experts: [], texts: { economize: '', boss: '', child: '' } });

  // ① variables 里没有 model → 回退 agent.options 的 provider/model。
  const fallbackAssembly = { variables: {}, sections: [{ name: policy.ROUTING_SECTION, text: '' }] };
  const resolved = await listener(fallbackAssembly, { agent: candidate, scope: candidate }, async () => fallbackAssembly);
  assertEqual(
    resolved.sections[0].text,
    expectedFor({ provider: 'opt-provider', model: 'opt-model' }),
    'variables 缺 model 必须回退 agent.options 路由',
  );
  assertEqual(resolved.sections[0].interpolate, false);
  assert(!lookedUpServices.includes('sessionController'), '0.2.2 没有 sessionController，不得再查询该死通道');

  // ② variables 有 model 时优先于 options（描述 GUI 即将发起的这笔请求）。
  const variablesAssembly = {
    variables: { provider: 'var-provider', model: 'var-model' },
    sections: [{ name: policy.ROUTING_SECTION, text: '' }],
  };
  const fromVariables = await listener(variablesAssembly, { agent: candidate, scope: candidate }, async () => variablesAssembly);
  assertEqual(fromVariables.sections[0].text, expectedFor({ provider: 'var-provider', model: 'var-model' }), 'assembly 变量必须优先于 agent.options');

  // ③ 两处都没有 model → routeFromAssembly 抛错，listener 只警告并保持原段（不得把 assembly 弄挂）。
  const missingAssembly = { variables: {}, sections: [{ name: policy.ROUTING_SECTION, text: 'STALE' }] };
  const originalOptions = candidate.options;
  candidate.options = {};
  let crashed = false;
  let fromMissing;
  try {
    fromMissing = await listener(missingAssembly, { agent: candidate, scope: candidate }, async () => missingAssembly);
  } catch {
    crashed = true;
  } finally {
    candidate.options = originalOptions;
  }
  assert(crashed === false, '两处都缺 model 时不得把 assembly 弄挂');
  assertEqual(fromMissing.sections[0].text, 'STALE', '缺 model 时保持原段');
  assertEqual(warns.filter((m) => m.includes('assembly section left unchanged')).length, 1, '缺 model 必须 warn 一次');
});
await check('routingTextFor: 两种顶层模式文本不同且都含关键内容', () => {
  const renderContext = { executor: EXECUTOR, experts: [], texts: {}, economyRoutes: [] };
  const eco = policy.routingTextFor('root', { provider: 'dev-provider', model: 'deepseek-flash' }, renderContext);
  const boss = policy.routingTextFor('root', { provider: 'dev-provider', model: 'example-main' }, renderContext);
  assert(eco !== boss, '两模式正文必须不同');
  assert(eco.includes('delegate_task') && boss.includes('delegate_task'));
  assert(eco.includes(EXECUTOR.provider) && eco.includes(`推荐 reasoning_effort: "${EXECUTOR.reasoningEffort}"`),
    'Flash 段也必须展示用户配置的执行模型推荐档位，避免主脑看不到设置');
  assert(boss.includes(EXECUTOR.provider) && boss.includes(EXECUTOR.model), 'boss 段应通过占位符注入执行路由');
});
await check('routingTextFor: 子代文案不含主脑升级策略，且写明禁止再委派', () => {
  const child = policy.routingTextFor('child', undefined);
  assert(
    child !==
      policy.routingTextFor('root', { provider: 'dev-provider', model: 'example-main' }, { executor: EXECUTOR, experts: [], texts: { economize: '', boss: '', child: '' } }),
    'child 不能复用 boss 文本',
  );
  assert(child.includes('delegate_task'), '要写明哪些能力不可用');
  assert(!child.includes('fixture-expert'), 'child 段不得包含主脑升级策略（不得出现 fixture-expert 路由）');
});

// ── 5. 嵌套调用：0.2.2 的批量执行形状 ───────────────────────────────────────
await check('buildNestedCall: 批量形状 + arguments 是 JSON 文本 + agent/signal 透传', () => {
  const outerExec = { callId: 'C1', signal: 'sig', agent: 'ag' };
  const nested = delegation.buildNestedCall(outerExec, { prompt: 'x', provider: 'fixture-expert' });
  assertEqual(nested.calls.length, 1, '必须是"只含一个 call 的批量"');
  assertEqual(nested.calls[0].id, 'C1:delegate');
  assertEqual(nested.calls[0].name, 'subagent', '必须调用原生 subagent');
  assertEqual(typeof nested.calls[0].arguments, 'string', 'arguments 必须是 JSON 文本');
  assertEqual(JSON.parse(nested.calls[0].arguments), { prompt: 'x', provider: 'fixture-expert' });
  assertEqual(nested.signal, 'sig', 'signal 必须同一条（取消要能传播）');
  assertEqual(nested.agent, 'ag');
  assert(!('parent' in nested) && !('rootCallId' in nested), '0.2.2 批量 API 没有 parent/rootCallId 通道');
});
await check('buildNestedCall: toolSet / toolStep 按存在性透传且不同时出现', () => {
  const withToolSet = delegation.buildNestedCall({ callId: 'C1', signal: 's', agent: 'a', toolSet: 'ts' }, {});
  assertEqual(withToolSet.toolSet, 'ts');
  assert(!('toolStep' in withToolSet), '旧宿主没有 toolStep 时不得加键');
  const withToolStep = delegation.buildNestedCall({ callId: 'C1', signal: 's', agent: 'a', toolStep: 'step' }, {});
  assertEqual(withToolStep.toolStep, 'step');
  assert(!('toolSet' in withToolStep), '有 toolStep 时只传 toolStep');
  const both = delegation.buildNestedCall({ callId: 'C1', signal: 's', agent: 'a', toolSet: 'ts', toolStep: 'step' }, {});
  assertEqual(both.toolStep, 'step');
  assert(!('toolSet' in both), '两者同时存在时只传 toolStep');
  for (const outerExec of [
    { callId: 'C1', signal: 's', agent: 'a' },
    { callId: 'C1', signal: 's', agent: 'a', toolSet: null, toolStep: undefined },
  ]) {
    const without = delegation.buildNestedCall(outerExec, {});
    assert(!('toolSet' in without), '没有 toolSet 时不得凭空造一个');
    assert(!('toolStep' in without), '没有 toolStep 时不得凭空造一个');
  }
});
await check('childDisplayName: 名字就是「模型 + 渠道」，放不下时依次让位', () => {
  // 1) 全名 + 全渠道刚好 32 位（当前实际用到的组合）。
  assertEqual(policy.childDisplayName({ provider: 'opencode-go2', model: 'deepseek-v4.1-flash' }),
    'deepseek-v4-1-flash-opencode-go2');
  // 2) 放不下时先把渠道压成末段（opencode-go2 → go2）。
  assertEqual(policy.childDisplayName({ provider: 'opencode-go2', model: 'deepseek-v4.1-flash-thinking' }),
    'deepseek-v4-1-flash-thinking-go2');
  // 3) 还放不下就截短模型，但必须保住渠道末段。
  const long = policy.childDisplayName({ provider: 'opencode-go2', model: 'deepseek-v4.1-flash-thinking-extended' });
  assert(long.length <= 32, `名字不得超过 32 字符，实际 ${long.length}`);
  assert(long.endsWith('-go2'), `必须保住渠道末段，实际 ${long}`);
  // 4) 重试序号追加在末尾，且仍在 32 位内。
  const retry = policy.childDisplayName({ provider: 'opencode-go2', model: 'deepseek-v4.1-flash', attempt: 2 });
  assert(retry.endsWith('-2'), `重试要追加序号，实际 ${retry}`);
  assert(retry.length <= 32, `重试名字也不得超长，实际 ${retry.length}`);
  // 5) 路由信息缺失时的兜底。
  assertEqual(policy.childDisplayName({ provider: 'p', model: '' }), 'p');
  assertEqual(policy.childDisplayName({ provider: '', model: 'm' }), 'm');
  assertEqual(policy.childDisplayName({}), 'agent-1');
  assertEqual(policy.childDisplayName({ attempt: 1 }), 'agent-2');
  // 6) 数字开头、中文与括号都要归一成宿主允许的形状。
  const numeric = policy.childDisplayName({ provider: 'p', model: '360-flash' });
  assert(/^[a-z]/u.test(numeric), `必须以字母开头，实际 ${numeric}`);
  assertEqual(policy.childDisplayName({ provider: 'a_b', model: 'x (y)' }), 'x-y-a-b');
  // 7) lead 是根代理保留名。
  assertEqual(policy.childDisplayName({ provider: '', model: 'lead' }), 'agent-lead');
});
await check('freeChildName: 在已占用的号之外取下一个空号（不再靠撞墙）', () => {
  const route = { provider: 'opencode-go2', model: 'deepseek-v4.1-flash' };
  const base = policy.childDisplayName(route);
  // 没人占用 → 基础名。
  assertEqual(policy.freeChildName(route), base);
  // 宿主目录里已有的名字要跳过；序号按 childDisplayName 自己的让位规则算，不能字符串拼。
  const taken = new Set([0, 1, 2].map((attempt) => policy.childDisplayName({ ...route, attempt })));
  assertEqual(policy.freeChildName({ ...route, taken }), policy.childDisplayName({ ...route, attempt: 3 }));
  // 名字数组也接受（调用方把投影条目摊平后传进来）。
  assertEqual(policy.freeChildName({ ...route, taken: [base] }), policy.childDisplayName({ ...route, attempt: 1 }));
  // 69 个同路由子代（真实会话实测规模）之后仍有空号，且始终满足宿主 32 位上限。
  const many = new Set(Array.from({ length: 69 }, (_, attempt) => policy.childDisplayName({ ...route, attempt })));
  const next = policy.freeChildName({ ...route, taken: many });
  assert(!many.has(next), `取到的名字不得已被占用，实际 ${next}`);
  assert(next.length <= 32, `名字不得超过 32 字符，实际 ${next.length}`);
  assert(/^[a-z]/u.test(next), `必须以字母开头，实际 ${next}`);
  // 全占满时也得返回一个合法名字交给宿主裁决，不能返回 undefined。
  const full = new Set(Array.from({ length: 12 }, (_, attempt) => policy.childDisplayName({ ...route, attempt })));
  const overflow = policy.freeChildName({ ...route, taken: full, limit: 12 });
  assert(typeof overflow === 'string' && overflow.length > 0 && overflow.length <= 32,
    `兜底名字必须是合法字符串，实际 ${String(overflow)}`);
});
await check('resultOfNestedCall: 按 callId 取 result', () => {
  const result = { isError: false, value: { kind: 'activation', name: 'child-1' } };
  const batch = { results: [{ callId: 'C1:delegate', result }], additionalContexts: [], concluded: false };
  assertEqual(delegation.resultOfNestedCall(batch, 'C1:delegate'), result);
  assertEqual(delegation.resultOfNestedCall({ results: [] }, 'C1:delegate'), undefined);
  assertEqual(delegation.resultOfNestedCall(undefined, 'C1:delegate'), undefined);
});
await check('describeBatchFailure: 带出 cause 链（不再只剩通用文案）', () => {
  const text = delegation.describeBatchFailure(new Error('Tool batch execution failed', {
    cause: new TypeError('signal is undefined'),
  }));
  assert(text.includes('Tool batch execution failed'), '必须含外层文案');
  assert(text.includes('signal is undefined'), '必须含根因');
});

// ── 6. inner error 不得被当成成功 ────────────────────────────────────────────
await check('describeInnerFailure: 保留 message/info/content 的可读诊断', () => {
  const text = delegation.describeInnerFailure({
    isError: true,
    error: { message: 'route not allowed', info: { code: 'X' } },
    content: [{ type: 'text', text: 'partial result' }],
  });
  assert(text.includes('route not allowed'), '必须含 error.message');
  assert(text.includes('"code":"X"') || text.includes('"code": "X"'), '必须含 error.info');
  assert(text.includes('partial result'), '必须保留部分结果文字');
});
await check('describeInnerFailure: 空错误也要有兜底文本', () => {
  const text = delegation.describeInnerFailure({});
  assert(text.length > 0);
});
await check('describeInnerFailure: 新旧未授权路由文案都追加修复提示', () => {
  for (const message of [
    'provider "p" model "m" is not allowed for this Session',
    'provider "p" model "m" is not allowed by the current subagent model selection setting',
  ]) {
    const text = delegation.describeInnerFailure({ isError: true, error: { message } });
    assert(text.includes(message), `必须保留宿主原文：${message}`);
    assert(text.includes('hint:') && text.includes('allowedModels') && text.includes('configure_submodel'),
      `未授权路由必须追加修复提示：${message}`);
  }
});
await check('createDelegateTool: 新旧宿主未授权路由文案都转成统一提示', async () => {
  for (const message of [
    'provider "p" model "m" is not allowed for this Session',
    'provider "p" model "m" is not allowed by the current subagent model selection setting',
  ]) {
    const ctx = {
      tools: {
        execute: async () => ({
          results: [{ callId: 'C1:delegate', result: { isError: true, error: { message }, content: [] } }],
          additionalContexts: [],
          concluded: false,
        }),
      },
    };
    const tool = delegation.createDelegateTool({
      ctx,
      nativeDefinition: nativeSubagentDefinition(),
      executor: EXECUTOR,
      logger: { info() {} },
    });
    const exec = {
      callId: 'C1',
      signal: undefined,
      agent: {
        id: 'a',
        options: { model: 'example-main' },
        session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
      },
    };
    let thrown;
    try {
      await tool.execute({ prompt: 'x' }, exec);
    } catch (error) {
      thrown = error;
    }
    assert(thrown !== undefined, `未授权路由必须抛出：${message}`);
    assertEqual(
      thrown.message,
      'This model is not allowed for the current conversation. Check the subagent settings and start a new conversation.',
      `新旧未授权文案必须转成同一条提示：${message}`,
    );
  }
});
await check('createDelegateTool: host 声明按原生定义透传', () => {
  for (const nativeDefinition of [
    { ...nativeSubagentDefinition(), host: 'independent' },
    nativeSubagentDefinition(),
  ]) {
    const tool = delegation.createDelegateTool({
      ctx: { tools: { execute: async () => ({ results: [] }) } },
      nativeDefinition,
      executor: EXECUTOR,
      logger: { info() {} },
    });
    if (nativeDefinition.host === undefined) {
      assert(!Object.hasOwn(tool, 'host'), '原生定义没有 host 时不得凭空添加 host 键');
    } else {
      assertEqual(tool.host, nativeDefinition.host, 'delegate_task 必须沿用原生 host 声明');
    }
  }
});
await check('createDelegateTool: 子调用 isError 时抛出（不当成功 value）', async () => {
  // 0.2.2 的批量返回值：{results:[{callId, result}]}；失败信息在 result 里。
  const ctx = {
    tools: {
      execute: async () => ({
        results: [{ callId: 'C1:delegate', result: { isError: true, error: { message: 'child route denied' }, content: [] } }],
        additionalContexts: [],
        concluded: false,
      }),
    },
  };
  const nativeDefinition = {
    parameters: structuredClone(NATIVE_SUBAGENT_PARAMETERS),
    output: { schema: { type: 'object' }, render: () => [{ type: 'text', text: 'x' }] },
  };
  const tool = delegation.createDelegateTool({
    ctx,
    nativeDefinition,
    executor: EXECUTOR,
    logger: { info() {} },
  });
  const exec = {
    callId: 'C1',
    signal: undefined,
    agent: {
      id: 'a',
      options: { model: 'example-main' },
      session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    },
    deferContext() { throw new Error('must not defer on failure'); },
    concludeTurn() { throw new Error('must not conclude on failure'); },
  };
  let threw = false;
  try {
    await tool.execute({ prompt: 'x' }, exec);
  } catch (error) {
    threw = true;
    assert(error.message.includes('Delegation was refused'), '必须点明派活被拒');
    assert(error.message.includes('child route denied'), '宿主真实原因必须带出来，不能被通用话术吞掉');
  }
  assert(threw, '子调用 isError 必须抛出，不能作为成功 value 返回');
});
await check('createDelegateTool: 档位被拒时带出宿主原文并给出修复指引', async () => {
  const ctx = {
    tools: {
      execute: async () => ({
        results: [{
          callId: 'C1:delegate',
          result: {
            isError: true,
            error: { message: 'provider "opencode-go3" model "deepseek-v4.1-flash" does not support reasoning effort "default"' },
            content: [],
          },
        }],
        additionalContexts: [],
        concluded: false,
      }),
    },
  };
  const nativeDefinition = {
    parameters: structuredClone(NATIVE_SUBAGENT_PARAMETERS),
    output: { schema: { type: 'object' }, render: () => [{ type: 'text', text: 'x' }] },
  };
  // 显式点名必须落在配置内：把用例点名的 opencode-go3 模型加进专家组，保住原断言（宿主档位拒绝）。
  const tool = delegation.createDelegateTool({
    ctx, nativeDefinition, executor: EXECUTOR, logger: { info() {} },
    experts: [EXECUTOR, { provider: 'opencode-go3', model: 'deepseek-v4.1-flash' }],
  });
  const exec = {
    callId: 'C1',
    signal: undefined,
    agent: {
      id: 'a',
      options: { model: 'example-main' },
      session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    },
    deferContext() { throw new Error('must not defer on failure'); },
    concludeTurn() { throw new Error('must not conclude on failure'); },
  };
  let message = '';
  try {
    await tool.execute({ prompt: 'x', provider: 'opencode-go3', model: 'deepseek-v4.1-flash', reasoning_effort: 'default' }, exec);
  } catch (error) {
    message = error.message;
  }
  assert(message.includes('does not support reasoning effort'), '必须保留宿主的档位原文');
  assert(message.includes('hint:'), '必须给出修复指引，否则模型只会重试');
  assert(message.includes('list_subagent_models'), '指引要指向能查档位的地方');
});
await check('createDelegateTool: 成功时只返回 result.value 并转移延迟上下文', async () => {
  const deferred = [];
  const ctx = {
    tools: {
      execute: async (input) => {
        // 断言嵌套调用符合 0.2.2 批量契约。
        assertEqual(Array.isArray(input.calls), true, '入参必须是批量形状');
        assertEqual(input.calls.length, 1);
        assertEqual(input.calls[0].name, 'subagent');
        assertEqual(input.calls[0].id, 'C1:delegate');
        assertEqual(typeof input.calls[0].arguments, 'string', 'arguments 必须是 JSON 文本');
        const parsed = JSON.parse(input.calls[0].arguments);
        assert(parsed.provider === 'fixture-executor', '非 Flash 应注入 Go pair');
        assert(parsed.reasoning_effort === 'low');
        assert(!('parent' in input) && !('rootCallId' in input), '不得再传 parent/rootCallId');
        return {
          results: [{
            callId: 'C1:delegate',
            result: {
              isError: false,
              value: { kind: 'activation', name: 'child-1' },
              additionalContexts: ['ctx-1'],
              concludesTurn: true,
            },
          }],
          additionalContexts: ['ctx-1'],
          concluded: true,
        };
      },
    },
  };
  const nativeDefinition = {
    parameters: structuredClone(NATIVE_SUBAGENT_PARAMETERS),
    output: { schema: { type: 'object' }, render: () => [{ type: 'text', text: 'x' }] },
  };
  const tool = delegation.createDelegateTool({ ctx, nativeDefinition, executor: EXECUTOR, logger: { info() {} } });
  let concluded = false;
  const exec = {
    callId: 'C1',
    signal: undefined,
    agent: {
      id: 'a',
      options: { model: 'example-main' },
      session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    },
    deferContext: (c) => deferred.push(c),
    concludeTurn: () => { concluded = true; },
  };
  const value = await tool.execute({ prompt: 'x' }, exec);
  assertEqual(value, { kind: 'activation', name: 'child-1' }, '成功只返回 result.value');
  assertEqual(deferred, ['ctx-1'], 'additionalContexts 必须转移到 deferContext');
  assert(concluded === true, 'concludesTurn 为 true 才调用 concludeTurn');
});
await check('createDelegateTool: 子代名字由「模型 + 渠道」拼成，不再用调用方给的名字', async () => {
  const names = [];
  const schemas = [];
  const ctx = {
    tools: {
      execute: async (input) => {
        names.push(JSON.parse(input.calls[0].arguments).name);
        return {
          results: [{ callId: 'C1:delegate', result: { isError: false, value: { kind: 'activation', name: 'child-1' } } }],
          additionalContexts: [],
          concluded: false,
        };
      },
    },
  };
  const nativeDefinition = {
    parameters: structuredClone(NATIVE_SUBAGENT_PARAMETERS),
    output: { schema: { type: 'object' }, render: () => [{ type: 'text', text: 'x' }] },
  };
  const tool = delegation.createDelegateTool({ ctx, nativeDefinition, executor: EXECUTOR, logger: { info() {} } });
  schemas.push(tool.parameters);
  const makeExec = () => ({
    callId: 'C1',
    signal: undefined,
    agent: {
      id: 'a',
      options: { model: 'example-main' },
      session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    },
    deferContext() {},
    concludeTurn() {},
  });
  await tool.execute({ prompt: 'x' }, makeExec());
  // 即使调用方强行传 name，显示名也仍然只由路由决定。
  await tool.execute({ prompt: 'x', name: 'gather-logs' }, makeExec());
  const expected = policy.childDisplayName({ provider: EXECUTOR.provider, model: EXECUTOR.model });
  // 宿主不许重名：同一个路由的第 2 个子代自动取下一个空号，但主体仍是「模型 + 渠道」。
  assertEqual(names, [expected, `${expected}-1`], '名字必须由执行路由的模型+渠道决定，并自动跳号');
  assert(!Object.hasOwn(tool.parameters.properties, 'name'),
    '对外 schema 不应再暴露 name 参数（名字由插件决定）');
});
await check('createDelegateTool: 撞名就换序号重试，用尽次数后把宿主原文抛出来', async () => {
  const names = [];
  const takenResponse = (name) => ({
    results: [{
      callId: 'C1:delegate',
      result: { isError: true, content: [{ type: 'text', text: `agent name "${name}" is already used by another subagent you created; choose another name` }] },
    }],
  });
  const okResponse = {
    results: [{ callId: 'C1:delegate', result: { isError: false, value: { kind: 'activation', name: 'child-1' } } }],
  };
  const nativeDefinition = {
    parameters: structuredClone(NATIVE_SUBAGENT_PARAMETERS),
    output: { schema: { type: 'object' }, render: () => [{ type: 'text', text: 'x' }] },
  };
  const makeExec = () => ({
    callId: 'C1',
    signal: undefined,
    agent: {
      id: 'a',
      options: { model: 'example-main' },
      session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    },
    deferContext() {},
    concludeTurn() {},
  });
  const base = policy.childDisplayName({ provider: EXECUTOR.provider, model: EXECUTOR.model });

  // 第一次撞名，第二次换序号成功。
  const retryingTool = delegation.createDelegateTool({
    ctx: { tools: { execute: async (input) => {
      const asked = JSON.parse(input.calls[0].arguments).name;
      names.push(asked);
      return names.length === 1 ? takenResponse(asked) : okResponse;
    } } },
    nativeDefinition, executor: EXECUTOR, logger: { info() {} },
  });
  const value = await retryingTool.execute({ prompt: 'x' }, makeExec());
  assertEqual(value, { kind: 'activation', name: 'child-1' }, '重试成功要正常返回');
  assertEqual(names.length, 2, '撞名后要重试一次');
  assertEqual(names[0], base, '首次用基础名');
  assertEqual(names[1], policy.childDisplayName({ provider: EXECUTOR.provider, model: EXECUTOR.model, attempt: 1 }),
    '重试要追加序号');

  // 一直撞名：重试用尽后必须把宿主原文报出来，不能只说“拒绝”。
  const stuckTool = delegation.createDelegateTool({
    ctx: { tools: { execute: async (input) => takenResponse(JSON.parse(input.calls[0].arguments).name) } },
    nativeDefinition, executor: EXECUTOR, logger: { info() {} },
  });
  let threw = false;
  try { await stuckTool.execute({ prompt: 'x' }, makeExec()); } catch (error) {
    threw = true;
    assert(String(error.message).includes('already used'), '必须带出宿主原文');
  }
  assert(threw === true, '用尽重试次数后必须报错，不得静默成功');
});
await check('createDelegateTool: 先读父会话目录直接取空号（第 4 个同路由子代不再被拒）', async () => {
  const names = [];
  const route = { provider: EXECUTOR.provider, model: EXECUTOR.model };
  // 宿主目录：真实会话里同路由已经派过 3 个——正是过去必然撞名的那一步。
  const catalog = [0, 1, 2].map((attempt) => ({
    id: `child-${attempt}`, mode: 'continuable', name: policy.childDisplayName({ ...route, attempt }),
  }));
  const ctx = {
    get: (key) => (key === 'sessionProjections' ? {
      snapshot: () => ({ values: { subagentCatalog: catalog } }),
    } : undefined),
    tools: {
      execute: async (input) => {
        names.push(JSON.parse(input.calls[0].arguments).name);
        return {
          results: [{ callId: 'C1:delegate', result: { isError: false, value: { kind: 'activation', name: 'child-4' } } }],
        };
      },
    },
  };
  const tool = delegation.createDelegateTool({ ctx, nativeDefinition: {
    parameters: structuredClone(NATIVE_SUBAGENT_PARAMETERS),
    output: { schema: { type: 'object' }, render: () => [{ type: 'text', text: 'x' }] },
  }, executor: EXECUTOR, logger: { info() {} } });
  const value = await tool.execute({ prompt: 'x' }, {
    callId: 'C1', signal: undefined,
    agent: {
      id: 'a',
      options: { model: 'example-main' },
      session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    },
    deferContext() {}, concludeTurn() {},
  });
  assertEqual(value, { kind: 'activation', name: 'child-4' });
  assertEqual(names.length, 1, '取到空号就应一次成功，不能再撞墙重试');
  assertEqual(names[0], policy.childDisplayName({ ...route, attempt: 3 }), '第 4 个必须直接取下一个空号');
});
await check('createDelegateTool: 读不到父会话目录时退回撞名重试，不阻断委派', async () => {
  const names = [];
  const ctx = {
    get: () => { throw new Error('sessionProjections unavailable'); },
    tools: {
      execute: async (input) => {
        names.push(JSON.parse(input.calls[0].arguments).name);
        return {
          results: [{ callId: 'C1:delegate', result: { isError: false, value: { kind: 'activation', name: 'child-1' } } }],
        };
      },
    },
  };
  const tool = delegation.createDelegateTool({ ctx, nativeDefinition: {
    parameters: structuredClone(NATIVE_SUBAGENT_PARAMETERS),
    output: { schema: { type: 'object' }, render: () => [{ type: 'text', text: 'x' }] },
  }, executor: EXECUTOR, logger: { info() {} } });
  const value = await tool.execute({ prompt: 'x' }, {
    callId: 'C1', signal: undefined,
    agent: {
      id: 'a',
      options: { model: 'example-main' },
      session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    },
    deferContext() {}, concludeTurn() {},
  });
  assertEqual(value, { kind: 'activation', name: 'child-1' });
  assertEqual(names, [policy.childDisplayName({ provider: EXECUTOR.provider, model: EXECUTOR.model })],
    '读不到目录就用基础名，不得因此中断委派');
});
await check('createDelegateTool: 同一路由连派 20 个子代全部成功（宿主按名字判重）', async () => {
  // 宿主替身：名字被用过就直接拒绝，语义与 dsh-subagent 的 SiblingNameReservations 一致。
  // 不提供 projections，只看插件自己的内存记录——投影不可用/落后的最坏情况也要撑住。
  const used = new Set();
  const asked = [];
  const ctx = {
    tools: {
      execute: async (input) => {
        const name = JSON.parse(input.calls[0].arguments).name;
        asked.push(name);
        if (used.has(name)) {
          return {
            results: [{
              callId: 'C1:delegate',
              result: {
                isError: true,
                content: [{ type: 'text', text: `agent name "${name}" is already used by another subagent you created; choose another name` }],
              },
            }],
          };
        }
        used.add(name);
        return { results: [{ callId: 'C1:delegate', result: { isError: false, value: { kind: 'activation', name } } }] };
      },
    },
  };
  const tool = delegation.createDelegateTool({ ctx, nativeDefinition: {
    parameters: structuredClone(NATIVE_SUBAGENT_PARAMETERS),
    output: { schema: { type: 'object' }, render: () => [{ type: 'text', text: 'x' }] },
  }, executor: EXECUTOR, logger: { info() {} } });
  const makeExec = () => ({
    callId: 'C1', signal: undefined,
    agent: {
      id: 'a',
      options: { model: 'example-main' },
      session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    },
    deferContext() {}, concludeTurn() {},
  });
  for (let index = 0; index < 20; index += 1) await tool.execute({ prompt: 'x' }, makeExec());
  assertEqual(used.size, 20, '20 次派活必须都拿到不同的名字');
  assertEqual(new Set(asked).size, asked.length, '不得出现重名（第 4 个起曾永久失败）');
  assert(asked.every((name) => name.length <= 32), '每个名字都不得超过宿主 32 位上限');
});
await check('createDelegateTool: 子代调用被拒绝（只有顶层可用）', async () => {
  const tool = delegation.createDelegateTool({
    ctx: { tools: { execute: async () => ({ isError: false, value: {} }) } },
    nativeDefinition: { parameters: {}, output: { schema: { type: 'object' }, render: () => [] } },
    executor: EXECUTOR,
    logger: { info() {} },
  });
  const exec = {
    callId: 'C1', token: 't',
    agent: {
      id: 'child',
      options: {},
      session: childSession(() => ({ config: {} })),
    },
    deferContext() {}, concludeTurn() {},
  };
  let threw = false;
  try {
    await tool.execute({ prompt: 'x' }, exec);
  } catch (error) {
    threw = true;
    assert(error.message.includes('Only the main conversation'));
  }
  assert(threw, '子代调用 delegate_task 必须失败');
});

// ── 6b. delegate_task 硬门禁：显式点名必须落在插件配置的派活列表内 ──────────────
const gateNativeDefinition = {
  parameters: structuredClone(NATIVE_SUBAGENT_PARAMETERS),
  output: { schema: { type: 'object' }, render: () => [] },
};
/** 顶层主脑（fixture-main/example-main，非经济路由）。 */
const gateExec = () => ({
  callId: 'C1',
  signal: undefined,
  agent: {
    id: 'a',
    options: { model: 'example-main' },
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
  },
  deferContext() {},
  concludeTurn() {},
});
await check('createDelegateTool: 配置外完整 pair → 拒绝且不调用宿主', async () => {
  let called = 0;
  const tool = delegation.createDelegateTool({
    ctx: { tools: { execute: async () => { called += 1; return { results: [] }; } } },
    nativeDefinition: gateNativeDefinition,
    executor: EXECUTOR,
    logger: { info() {} },
  });
  let message = '';
  try {
    await tool.execute({ prompt: 'x', provider: 'fixture-expert', model: 'example-opus' }, gateExec());
  } catch (error) {
    message = error.message;
  }
  assert(message.includes('not in your delegation model list'), `必须点明模型不在派活列表；实际: ${message}`);
  assert(message.includes('Submodel auto-routing'), '必须给出真实界面路径');
  assertEqual(called, 0, '门禁必须在调用宿主之前拒绝');
});
await check('createDelegateTool: 配置内完整 pair → 放行（applied=explicit）', async () => {
  let sent = null;
  const tool = delegation.createDelegateTool({
    ctx: { tools: { execute: async (input) => {
      sent = JSON.parse(input.calls[0].arguments);
      return {
        results: [{ callId: 'C1:delegate', result: { isError: false, value: { kind: 'activation', name: 'child-1' } } }],
        additionalContexts: [],
        concluded: false,
      };
    } } },
    nativeDefinition: gateNativeDefinition,
    executor: EXECUTOR,
    experts: [{ provider: 'fixture-expert', model: 'example-opus' }],
    logger: { info() {} },
  });
  const value = await tool.execute({ prompt: 'x', provider: 'fixture-expert', model: 'example-opus' }, gateExec());
  assertEqual(value, { kind: 'activation', name: 'child-1' });
  assertEqual([sent.provider, sent.model], ['fixture-expert', 'example-opus'], '显式 pair 原样交给宿主');
});
await check('createDelegateTool: 不点名时 boss 注入 executor、economize 继承，均不受门禁影响', async () => {
  const sentRoutes = [];
  const tool = delegation.createDelegateTool({
    ctx: { tools: { execute: async (input) => {
      const parsed = JSON.parse(input.calls[0].arguments);
      sentRoutes.push({ provider: parsed.provider, model: parsed.model, reasoning_effort: parsed.reasoning_effort });
      return { results: [{ callId: 'C1:delegate', result: { isError: false, value: { kind: 'activation', name: 'child-1' } } }] };
    } } },
    nativeDefinition: gateNativeDefinition,
    executor: EXECUTOR,
    logger: { info() {} },
  });
  await tool.execute({ prompt: 'x' }, gateExec());
  const ecoExec = gateExec();
  ecoExec.agent.session = rootSession(() => ({ id: 's2', config: { provider: EXECUTOR.provider, model: EXECUTOR.model } }));
  await tool.execute({ prompt: 'x' }, ecoExec);
  assertEqual(sentRoutes[0], { provider: 'fixture-executor', model: 'example-v4-flash', reasoning_effort: 'low' },
    'boss 不点名 → 注入配置执行路由');
  assertEqual([sentRoutes[1].provider, sentRoutes[1].model], [undefined, undefined],
    'economize 不点名 → 继承，不注入路由');
});
await check('createDelegateTool: 省略档位自动采用推荐值；无理由的显式偏离被拒且不调用宿主', async () => {
  const sent = [];
  const groups = {
    executors: [{ provider: 'fixture-executor', model: 'example-v4-flash', note: '', reasoningEffort: 'max' }],
    experts: [{ provider: 'fixture-expert', model: 'example-opus', note: '', reasoningEffort: 'high' }],
  };
  const tool = delegation.createDelegateTool({
    ctx: { tools: { execute: async (input) => {
      sent.push(JSON.parse(input.calls[0].arguments));
      return { results: [{ callId: 'C1:delegate', result: { isError: false, value: { kind: 'activation', name: 'child-1' } } }] };
    } } },
    nativeDefinition: gateNativeDefinition,
    executor: EXECUTOR,
    modelGroups: groups,
    logger: { info() {} },
  });
  await tool.execute({ prompt: 'x' }, gateExec());
  await tool.execute({ prompt: 'x', reasoning_effort: 'default' }, gateExec());
  assertEqual(sent[0].reasoning_effort, 'max', '不点名档位时自动采用推荐 max');
  assertEqual(sent[1].reasoning_effort, 'max', 'default 填空标记回落到推荐 max');
  for (const args of [
    { prompt: 'x', reasoning_effort: 'low' },
    { prompt: 'x', reasoning_effort: 'low', reasoning_effort_reason: '   ' },
    { prompt: 'x', provider: 'fixture-expert', model: 'example-opus', reasoning_effort: 'low' },
    { prompt: 'x', provider: 'fixture-expert', model: 'example-opus', reasoning_effort: 'low', reasoning_effort_reason: 42 },
  ]) {
    let message = '';
    try { await tool.execute(args, gateExec()); } catch (error) { message = error.message; }
    assert(message.includes('reasoning_effort_reason') && message.includes('recommendation'),
      `显式偏离缺理由必须被拒并指向 reasoning_effort_reason；实际: ${message}`);
  }
  assertEqual(sent.length, 2, '被拒绝的调用不得落到宿主');
  await tool.execute({ prompt: 'x', provider: 'fixture-expert', model: 'example-opus', reasoning_effort: 'high' }, gateExec());
  assertEqual([sent[2].provider, sent[2].model, sent[2].reasoning_effort],
    ['fixture-expert', 'example-opus', 'high'], '显式档位与推荐值相同直接放行，不需要理由');
});
await check('createDelegateTool: 显式偏离带明确理由时保留档位，且理由字段不透传', async () => {
  const sent = [];
  const tool = delegation.createDelegateTool({
    ctx: { tools: { execute: async (input) => {
      sent.push(JSON.parse(input.calls[0].arguments));
      return { results: [{ callId: 'C1:delegate', result: { isError: false, value: { kind: 'activation', name: 'child-1' } } }] };
    } } },
    nativeDefinition: gateNativeDefinition,
    executor: EXECUTOR,
    modelGroups: {
      executors: [{ provider: 'fixture-executor', model: 'example-v4-flash', note: '', reasoningEffort: 'max' }],
      experts: [{ provider: 'fixture-expert', model: 'example-opus', note: '', reasoningEffort: 'high' }],
    },
    logger: { info() {} },
  });
  await tool.execute({ prompt: 'x', reasoning_effort: 'low', reasoning_effort_reason: '只读快速检索，低延迟优先' }, gateExec());
  await tool.execute({ prompt: 'x', provider: 'fixture-expert', model: 'example-opus', reasoning_effort: 'low', reasoning_effort_reason: '只做格式整理，无需强推理' }, gateExec());
  await tool.execute({ prompt: 'x', reasoning_effort: 'max', reasoning_effort_reason: '与推荐相同，但额外说明也应剥离' }, gateExec());
  assertEqual(sent.map(x => x.reasoning_effort), ['low', 'low', 'max'], '有理由的显式档位保留（含与推荐相同的档位）');
  assertEqual(sent[1].provider, 'fixture-expert');
  assert(sent.every(x => !Object.hasOwn(x, 'reasoning_effort_reason')), '插件专用理由字段不得传给原生 subagent');
});
await check('createDelegateTool: 无推荐档位的模型自由选择；继承路由同样自动采用推荐值', async () => {
  const sent = [];
  const tool = delegation.createDelegateTool({
    ctx: { tools: { execute: async (input) => {
      sent.push(JSON.parse(input.calls[0].arguments));
      return { results: [{ callId: 'C1:delegate', result: { isError: false, value: { kind: 'activation', name: 'child-1' } } }] };
    } } },
    nativeDefinition: gateNativeDefinition,
    executor: { ...EXECUTOR, reasoningEffort: 'max' },
    modelGroups: {
      executors: [{ provider: 'fixture-executor', model: 'example-v4-flash', note: '', reasoningEffort: 'max' }],
      experts: [{ provider: 'fixture-expert', model: 'example-free', note: '', reasoningEffort: '' }],
    },
    logger: { info() {} },
  });
  await tool.execute({ prompt: 'x', provider: 'fixture-expert', model: 'example-free', reasoning_effort: 'low' }, gateExec());
  assertEqual([sent[0].model, sent[0].reasoning_effort], ['example-free', 'low'], '留空模型可无理由显式指定档位');
  assert(!Object.hasOwn(sent[0], 'reasoning_effort_reason'));
  const eco = () => {
    const exec = gateExec();
    exec.agent.session = rootSession(() => ({ id: 's2', config: { provider: 'fixture-executor', model: 'example-v4-flash' } }));
    return exec;
  };
  await tool.execute({ prompt: 'x' }, eco());
  await tool.execute({ prompt: 'x', reasoning_effort: 'low', reasoning_effort_reason: '快速只读核实' }, eco());
  assertEqual([sent[1].provider, sent[1].model, sent[1].reasoning_effort], [undefined, undefined, 'max'],
    '继承当前路由时省略档位自动采用该路由的推荐 max，且不注入 provider/model');
  assertEqual([sent[2].provider, sent[2].model, sent[2].reasoning_effort], [undefined, undefined, 'low'],
    '继承当前路由时带理由的显式偏离被保留');
  assert(!Object.hasOwn(sent[2], 'reasoning_effort_reason'));
  let message = '';
  try { await tool.execute({ prompt: 'x', reasoning_effort: 'low' }, eco()); } catch (error) { message = error.message; }
  assert(message.includes('inherited route') && message.includes('reasoning_effort_reason'), `继承路由偏离无理由也要被拒；实际: ${message}`);
});
await check('createDelegateTool: 组合留空时才保留调用方档位', async () => {
  let sent = null;
  const tool = delegation.createDelegateTool({
    ctx: { tools: { execute: async (input) => {
      sent = JSON.parse(input.calls[0].arguments);
      return { results: [{ callId: 'C1:delegate', result: { isError: false, value: { kind: 'activation', name: 'child-1' } } }] };
    } } },
    nativeDefinition: gateNativeDefinition,
    executor: { ...EXECUTOR, reasoningEffort: '' },
    logger: { info() {} },
  });
  await tool.execute({ prompt: 'x', reasoning_effort: 'low' }, gateExec());
  assertEqual(sent.reasoning_effort, 'low', '执行模型明确留空时，调用方仍可临时指定档位');
});
await check('cloneNativeParameters: 深拷贝，改副本不影响原定义', () => {
  const native = { parameters: { prompt: { type: 'string' }, provider: { type: 'string' } } };
  const cloned = delegation.cloneNativeParameters(native);
  cloned.prompt.type = 'number';
  assertEqual(native.parameters.prompt.type, 'string', '必须是深拷贝');
  assert(cloned.provider !== undefined && cloned.model === undefined, '保留原有参数集合');
});
await check('cloneNativeParameters: 无参数时明确失败', () => {
  assertThrows(() => delegation.cloneNativeParameters({}), '无 parameters 必须失败');
});
await check('findNativeSubagent: 真实 JSON Schema 形状 → 返回定义', () => {
  const definition = nativeSubagentDefinition();
  const tools = { get: () => definition };
  assert(delegation.findNativeSubagent(tools, 'agent') === definition, '真值在 parameters.properties 下，必须命中');
});
await check('findNativeSubagent: 只有顶层 provider/model（旧误判形状）→ 不合格', () => {
  const tools = { get: () => ({ parameters: { prompt: {}, provider: {}, model: {} }, output: {} }) };
  assert(
    delegation.findNativeSubagent(tools, 'agent') === undefined,
    '顶层 provider/model 不是宿主契约，必须判为无选模能力',
  );
});
await check('findNativeSubagent: 缺 provider/model 参数 → 视为无能力', () => {
  const tools = { get: () => ({ parameters: { type: 'object', properties: { prompt: {} } } }) };
  assert(delegation.findNativeSubagent(tools, 'agent') === undefined, '无 provider/model 参数即不合格');
});
await check('findNativeSubagent: 工具不可见 → undefined', () => {
  const tools = { get: () => undefined };
  assert(delegation.findNativeSubagent(tools, 'agent') === undefined);
});

// ── 7. 插件 Config 与导入无副作用 ───────────────────────────────────────────
await check('index.js Config: 默认值（enabled=true、preset=standard、executor 空、无专家、向导开）', () => {
  const parsed = entry.Config({});
  assert(parsed.enabled === true, '公开版默认开启自动策略（缺前置时用日志 fail-fast，不静默）');
  assert(parsed.preset === 'standard');
  assert(parsed.toolName === 'list_subagent_models');
  assert(parsed.order === 2850);
  assertEqual([parsed.executor.get().provider, parsed.executor.get().model, parsed.executor.get().reasoningEffort], ['', '', 'max']);
  assertEqual(parsed.experts.get(), [], '专家路由默认空，正文不渲染任何具体路由名');
  assertEqual(parsed.texts, { economize: '', boss: '', child: '' });
  assert(parsed.guardNativeSubagent === true);
  assert(parsed.autoConfigure === true, '自动配置向导默认开启');
  assertEqual(parsed.economyRoutes.get(), [], '经济路由默认空 = 保留 flash 后缀兼容');
  assertEqual(parsed.teamFit, { enabled: true }, '团队队形自检默认开启（显式 false 才关闭）');
  assertEqual(entry.Config({ teamFit: {} }).teamFit, { enabled: true }, '只写 teamFit 对象时沿用内层默认 true');
  assertEqual(entry.Config({ teamFit: { enabled: false } }).teamFit, { enabled: false }, '显式关闭必须保留');
  const configured = entry.Config({
    autoConfigure: false,
    economyRoutes: [{ provider: 'eco-provider', model: 'eco-model' }],
  });
  assert(configured.autoConfigure === false);
  assertEqual(configured.economyRoutes.get(), [{ provider: 'eco-provider', model: 'eco-model' }]);
});
await check('index.js 导入无副作用，且导出 apply/name/inject', () => {
  assert(typeof entry.apply === 'function');
  assert(entry.name === 'dsh-submodel');
  assertEqual(entry.inject, ['tools', 'systemPrompt']);
});
await check('policy 常量与 plan 一致', () => {
  assertEqual(policy.ROUTING_SECTION, 'tool:model-routing');
  assertEqual(policy.ROUTING_ORDER, 2850);
  assertEqual(policy.DELEGATE_TOOL_NAME, 'delegate_task');
  assert(policy.CHILD_FORBIDDEN_TOOLS.includes('workflow'));
  assert(policy.CHILD_FORBIDDEN_TOOLS.includes('spawn_teammate'));
  assert(policy.CHILD_FORBIDDEN_TOOLS.includes('subagent_fork'));
});

// ── 8. enabled=false 时保持关闭即无感；guard 用返回值拒绝 ────────────────────────
await check('apply(enabled=false): 只注册一个空段，不注册任何工具/guard', () => {
  const sections = [];
  const guards = [];
  const registered = [];
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools: { get: () => undefined, register: (d) => { registered.push(d.name); return () => {}; }, guard: (g) => { guards.push(g); return () => {}; } },
    systemPrompt: { section: (s) => { sections.push(s); return () => {}; } },
    on: () => () => {},
    get: () => undefined,
  };
  entry.apply(fakeCtx, entry.Config({ enabled: false }));
  assertEqual(sections.length, 1, 'enabled=false 只应注册一个段');
  assertEqual(sections[0].name, 'tool:model-routing');
  assertEqual(registered, [], 'enabled=false 不得注册任何新工具');
  assertEqual(guards, [], 'enabled=false 不得注册 guard');
  assertEqual(sections[0].text({ scope: 's' }), '', 'enabled=false 时正文段为空');
});
await check('apply(enabled=true): 静态段为空串（正文交给 per-agent listener）', () => {
  const sections = [];
  const listened = [];
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools: {
      get: () => undefined,
      register: () => () => {},
      guard: () => () => {},
    },
    systemPrompt: { section: (s) => { sections.push(s); return () => {}; } },
    on: (event) => { listened.push(event); return () => {}; },
    get: () => undefined,
  };
  entry.apply(fakeCtx, entry.Config({ enabled: true }));
  assertEqual(sections.length, 1, '只能有一个同名段，不能重复注册');
  assertEqual(sections[0].text({ scope: 's' }), '', 'enabled=true 时静态段必须为空，避免双份正文');
  for (const expected of ['agent/created', 'agent/disposed', 'tools/change', 'dispose']) {
    assert(listened.includes(expected), `必须监听 ${expected}`);
  }
});
await check('apply(enabled=true): 非 standard composition 不装（composition 判定）', () => {
  const registered = [];
  const listened = [];
  const candidate = {
    id: 'other',
    ctx: {},
    session: rootSession(() => ({ config: { model: 'example-main' } })),
    options: {},
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools: { get: () => ({ parameters: { type: 'object', properties: { provider: {}, model: {} } } }), register: (d) => { registered.push(d.name); return () => {}; }, guard: () => () => {} },
    systemPrompt: { section: () => () => {} },
    on: (event) => { listened.push(event); return () => {}; },
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'ptc' }; // 不是 standard
      return undefined;
    },
  };
  entry.apply(fakeCtx, entry.Config({ enabled: true }));
  assertEqual(registered, [], '非 standard composition 不得安装任何工具');
});
await check('apply(enabled=true): 合格 standard root 只装 delegate_task（控制工具由官方提供）', async () => {
  const registered = [];
  const registeredDefinitions = [];
  const guards = [];
  const sections = [];
  const disposedRegistrations = [];
  const candidate = {
    id: 'std-root',
    ctx: {},
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    options: { model: 'example-main' },
  };
  const tools = {
    get: () => nativeSubagentDefinition(),
    register: (d) => { registered.push(d.name); registeredDefinitions.push(d); return () => {}; },
    guard: (g) => { guards.push(g); return () => {}; },
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: (s) => { sections.push(s); return () => {}; } },
    on: () => () => {},
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  entry.apply(fakeCtx, entry.Config({ enabled: true, executor: { provider: 'fixture-executor', model: 'example-v4-flash', reasoningEffort: 'low' } }));
  // 安装是 async 的（reconcile → installAgent），让微任务跑完。
  await new Promise((r) => setTimeout(r, 50));
  assert(registered.includes('delegate_task'), `顶层必须注册 delegate_task，实际: ${registered.join(',')}`);
  for (const name of ['send_subagent_message', 'interrupt_subagent', 'list_subagents']) {
    assert(!registered.includes(name), `本包不发布控制工具（官方已提供），不得注册 ${name}`);
  }
  assert(guards.length >= 1, '必须注册角色 guard');
  assert(disposedRegistrations.length === 0, '未卸载前不该有任何注册被回收');
  // 宿主 register 会校验 output.schema（非法即抛 JsonSchemaError）；这里按同一套子集守护。
  assertEqual(registeredDefinitions.map(row => row.name), ['delegate_task'],
    'executor 已配置时只注册 delegate_task（0.3.0 会忽略 register 的第二参数）');
  for (const definition of registeredDefinitions) {
    assertSupportedSchema(definition.parameters, `${definition.name}.parameters`);
    assertSupportedSchema(definition.output.schema, `${definition.name}.output.schema`);
  }
});
await check('assembly: section 字段保真 + 新旧步骤句柄渲染 + 换模即时切换正文', async () => {
  const assemblyListeners = [];
  const lookedUpServices = [];
  const disposedRegistrations = [];
  let accepted = { id: 'assembly-root', config: { provider: 'fixture-executor', model: 'example-v4-flash' } };
  const candidate = {
    id: 'assembly-root',
    ctx: {},
    session: rootSession(() => accepted),
    options: { provider: 'stale-provider', model: 'stale-model' },
  };
  const CONTROL_TOOLS = ['list_agents', 'send_message', 'wait_agent', 'interrupt_agent', 'list_subagent_models'];
  const registry = new Map([
    ['subagent', nativeSubagentDefinition()],
    ...CONTROL_TOOLS.map(name => [name, { name }]),
  ]);
  const tools = {
    get: (name, agent, toolSet) => toolSet === undefined
      ? registry.get(name)
      : toolSet.view?.(agent)?.get(name),
    register: () => () => {},
    guard: () => () => {},
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    get: (name) => {
      lookedUpServices.push(name);
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      if (name === 'sessionController') throw new Error('0.2.2 没有 sessionController：不得再查询该死通道');
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({
    get: fakeCtx.get,
    tools,
    on: (event, listener) => {
      if (event === 'system-prompt/assemble') assemblyListeners.push(listener);
      return () => {};
    },
    disposedRegistrations,
  });
  entry.apply(fakeCtx, entry.Config({ enabled: true, executor: EXECUTOR }));
  await new Promise((resolve) => setTimeout(resolve, 30));
  assertEqual(assemblyListeners.length, 1);
  const sentinel = Object.freeze({ marker: 'host-custom-field' });
  const hostSection = Object.freeze({
    name: 'tool:model-routing', text: '', order: 2850, complete: false, replacement: 'host-replacement',
    retire: true, custom: sentinel,
  });
  const unchangedSection = Object.freeze({ name: 'unrelated-section', text: 'unchanged', order: 10 });
  const makeAssembly = (variables) => Object.freeze({
    variables: Object.freeze(variables),
    sections: Object.freeze([hostSection, unchangedSection]),
  });
  const expectedFor = (route, visibleTools = []) => policy.routingTextFor('root', route, {
    executor: EXECUTOR, experts: [], texts: { economize: '', boss: '', child: '' }, visibleTools,
  });
  const makeToolSet = (names) => ({
    view: (scope) => new Map(scope === candidate ? names.map(name => [name, registry.get(name)]) : []),
  });
  const makeToolStep = (names) => ({
    declares(definition) {
      return names.some(name => registry.get(name) === definition);
    },
  });
  const listener = assemblyListeners[0];

  // assembly 变量是"GUI 即将发起的这笔请求"，必须压过 options 里的创建期旧值。
  const bossAssembly = makeAssembly({ provider: 'fixture-main', model: 'example-main' });
  const boss = await listener(bossAssembly, { agent: candidate, scope: candidate }, async () => bossAssembly);
  assertEqual(boss.sections[0].text, expectedFor({ provider: 'fixture-main', model: 'example-main' }), 'assembly 变量必须覆盖 agent.options 的旧路由');
  assert(boss.variables === bossAssembly.variables && boss.sections[1] === unchangedSection, '不能修改变量或无关段');
  assertEqual(boss.sections[0].interpolate, false);
  assertEqual(
    Object.keys(boss.sections[0]).sort(),
    ['complete', 'custom', 'interpolate', 'name', 'order', 'replacement', 'retire', 'text'],
    '替换段必须保留全部宿主字段并只改 text/interpolate',
  );
  assertEqual(
    [boss.sections[0].order, boss.sections[0].complete, boss.sections[0].replacement, boss.sections[0].retire],
    [2850, false, 'host-replacement', true],
    '宿主 section 的 order/complete/replacement/retire 必须原样保留',
  );
  assert(boss.sections[0].custom === sentinel, '宿主自定义字段引用必须保留');
  assertEqual(hostSection.text, '', '输入冻结的 section 不得被原地修改');
  assert(!Object.hasOwn(hostSection, 'interpolate'), '输入冻结的 section 不得被添加 interpolate');
  for (const name of CONTROL_TOOLS) {
    assert(!boss.sections[0].text.includes(name), `无步骤句柄时 visibleTools 为空，不得渲染 ${name}`);
  }

  // 旧宿主：本步准入集合通过 toolSet 传入。
  const oldStep = await listener(bossAssembly, {
    agent: candidate, scope: candidate, toolSet: makeToolSet(CONTROL_TOOLS),
  }, async () => bossAssembly);
  assertEqual(oldStep.sections[0].text, expectedFor({ provider: 'fixture-main', model: 'example-main' }, CONTROL_TOOLS),
    '旧宿主 toolSet 必须还原本步可见的控制工具');
  for (const name of CONTROL_TOOLS) {
    assert(oldStep.sections[0].text.includes(`用 \`${name}`), `旧宿主正文必须包含 ${name} 使用指引`);
  }
  assert(oldStep.sections[0].custom === sentinel && oldStep.sections[1] === unchangedSection,
    '旧宿主路径也必须保留宿主字段与无关段引用');

  // 0.3.0：本步准入集合通过 toolStep.declares(definition) 判断。
  const newStep = await listener(bossAssembly, {
    agent: candidate, scope: candidate, toolStep: makeToolStep(CONTROL_TOOLS),
  }, async () => bossAssembly);
  assertEqual(newStep.sections[0].text, expectedFor({ provider: 'fixture-main', model: 'example-main' }, CONTROL_TOOLS),
    '新宿主 toolStep 必须还原本步可见的控制工具');
  for (const name of CONTROL_TOOLS) {
    assert(newStep.sections[0].text.includes(`用 \`${name}`), `新宿主正文必须包含 ${name} 使用指引`);
  }
  const partialStep = await listener(bossAssembly, {
    agent: candidate, scope: candidate, toolStep: makeToolStep(['list_agents', 'list_subagent_models']),
  }, async () => bossAssembly);
  assert(partialStep.sections[0].text.includes('用 `list_agents'), '已声明的控制工具必须显示');
  assert(!partialStep.sections[0].text.includes('用 `send_message'), '未声明的控制工具不得显示');
  const hiddenStep = await listener(bossAssembly, {
    agent: candidate, scope: candidate, toolStep: makeToolStep(['list_agents']),
  }, async () => bossAssembly);
  assert(hiddenStep.sections[0] === hostSection && hiddenStep.sections[0].text === '',
    'toolStep 未声明 list_subagent_models 时策略段不渲染');

  // 旧宿主 section 没有 order：替换后也不得凭空添加 order 键（避免 order: undefined 崩溃同源形态）。
  const legacySection = Object.freeze({ name: 'tool:model-routing', text: 'legacy' });
  const legacyAssembly = Object.freeze({
    variables: Object.freeze({ provider: 'fixture-main', model: 'example-main' }),
    sections: Object.freeze([legacySection]),
  });
  const legacy = await listener(legacyAssembly, { agent: candidate, scope: candidate }, async () => legacyAssembly);
  assertEqual(legacy.sections[0].text, expectedFor({ provider: 'fixture-main', model: 'example-main' }));
  assert(!Object.hasOwn(legacy.sections[0], 'order'), '旧宿主 section 没有 order 时不得凭空添加');
  assertEqual(legacySection.text, 'legacy', '旧宿主输入 section 不得被原地修改');

  // 同一条 listener：换到经济路由后立刻切 economize 正文（不需要重新安装）。
  accepted = { id: candidate.id, config: { provider: 'fixture-account', model: 'deepseek-flash' } };
  const economizeAssembly = makeAssembly({ provider: 'fixture-account', model: 'deepseek-flash' });
  const economize = await listener(economizeAssembly, {
    agent: candidate, scope: candidate, toolStep: makeToolStep(CONTROL_TOOLS),
  }, async () => economizeAssembly);
  assertEqual(
    economize.sections[0].text,
    expectedFor({ provider: 'fixture-account', model: 'deepseek-flash' }, CONTROL_TOOLS),
    '换到经济路由必须立即切 economize 正文',
  );
  assert(economize.sections[1] === unchangedSection, '换模不能修改无关段');
  assert(economize.sections[0].custom === sentinel, '换模不能丢宿主字段');
  assert(!lookedUpServices.includes('sessionController'), '不得再依赖 0.2.2 不存在的 sessionController 死通道');
});
await check('schema 子集守护：能抓住旧的非法写法（否则该守护形同虚设）', () => {
  // 旧实现正是这三处非法写法，2026-10-05 在真实宿主里让整个安装零注册。
  const requiredOnString = { type: 'object', properties: { messageId: { type: 'string', required: true } } };
  assert(schemaViolations(requiredOnString).length > 0, '必须抓到 required 用在 string 节点上');
  const requiredOnArray = {
    type: 'object',
    properties: { agents: { type: 'array', required: true, items: { type: 'object', properties: {} } } },
  };
  assert(schemaViolations(requiredOnArray).length > 0, '必须抓到 required 用在 array 节点上');
  assert(
    schemaViolations({ type: 'object', properties: { ok: { type: 'string' } }, required: ['nope'] }).length > 0,
    '必须抓到 required 命名了未声明的属性',
  );
  assert(schemaViolations({ type: 'object', properties: { ok: { type: 'string' } }, required: 'ok' }).length > 0, '必须抓到 required 不是数组');
  assert(schemaViolations({ type: 'object', items: { type: 'string' } }).length > 0, '必须抓到 items 用在 object 上');
  assert(schemaViolations({ type: 'object', properties: { ok: { type: 'string' } }, required: ['ok'] }).length === 0, '合法形状不得误报');
});
await check('值层面守护：能抓住 note: undefined 这种坏形状（否则该守护形同虚设）', () => {
  // 缺陷 A 的原始形状：schema 完全合法，坏在**值**上——只有值层面的守护才抓得到。
  assertThrows(
    () => assertLosslessJsonValue({ agents: [{ agentId: 'c1', label: 'job', status: 'running', note: undefined }] }),
    '必须抓到"键存在但值为 undefined"',
  );
  assertThrows(() => assertLosslessJsonValue({ agents: [{ ok: 1, bad: () => {} }] }), '必须抓到函数值');
  assertThrows(() => assertLosslessJsonValue([{ ok: 1, bad: 10n }]), '必须抓到 bigint 值');
  assertLosslessJsonValue({ agents: [{ agentId: 'c1', label: 'job', status: 'running' }] }, 'value'); // 合法形状不得误报
  assertLosslessJsonValue({ agents: [{ agentId: 'c1', label: 'job', status: 'inactive', note: 'x' }] }, 'value');
});
await check('能力暂时缺失不得锁死：后续 tools/change 必须能补装', async () => {
  // 真实宿主里 `agent/created` 那一刻原生 subagent 可能还没注册好（实测 found=false）。
  // 旧实现在判据为假时**早退且泄漏 installing 标记** → 该 agent 被永久判为"正在安装"，
  // 之后所有 reconcile 全部被守卫挡掉、永不补装（实测 104 次 reconcile 全 isInstalling:true）。
  const registered = [];
  const guards = [];
  const listeners = [];
  const disposedRegistrations = [];
  let nativeAvailable = false; // ← 能力先缺失，稍后出现
  const candidate = {
    id: 'std-root',
    ctx: {},
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    options: { model: 'example-main' },
  };
  const tools = {
    get: () => (nativeAvailable ? nativeSubagentDefinition() : undefined),
    register: (d) => { registered.push(d.name); return () => {}; },
    guard: (g) => { guards.push(g); return () => {}; },
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: (event, cb) => { listeners.push([event, cb]); return () => {}; },
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  entry.apply(fakeCtx, entry.Config({ enabled: true, executor: { provider: 'fixture-executor', model: 'example-v4-flash', reasoningEffort: 'low' } }));

  // ① 能力缺失时创建：允许不装，但**不得锁死**
  for (const [event, cb] of listeners) if (event === 'agent/created') await cb({ agent: candidate });
  await new Promise((r) => setTimeout(r, 30));
  assertEqual(registered, [], '能力缺失时不该注册任何工具');

  // ② 能力出现后 reconcile（真实宿主由原生工具注册触发的 tools/change）：必须补装
  nativeAvailable = true;
  for (const [event, cb] of listeners) if (event === 'tools/change') await cb();
  await new Promise((r) => setTimeout(r, 50));
  assert(registered.includes('delegate_task'), `能力出现后必须补装 delegate_task（实际: ${registered.join(',') || '空'}）`);
  assert(guards.length >= 1, '补装时也必须注册角色 guard');
});
await check('能力出现后 agent/pre-step 也必须补装（不依赖 tools/change）', async () => {
  // 实测：`agent/created` 之后**不一定再有 `tools/change`**，只靠它重试会永久漏装；
  // `agent/pre-step` 是每个 agent 每一步都过的 waterfall，必须能兜底，且必须返回 next()。
  const registered = [];
  const listeners = [];
  const disposedRegistrations = [];
  let nativeAvailable = false;
  const candidate = {
    id: 'std-root',
    ctx: {},
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    options: { model: 'example-main' },
  };
  const tools = {
    get: () => (nativeAvailable ? nativeSubagentDefinition() : undefined),
    register: (d) => { registered.push(d.name); return () => {}; },
    guard: () => () => {},
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: (event, cb) => { listeners.push([event, cb]); return () => {}; },
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  entry.apply(fakeCtx, entry.Config({ enabled: true }));

  for (const [event, cb] of listeners) if (event === 'agent/created') await cb({ agent: candidate });
  await new Promise((r) => setTimeout(r, 30));
  assertEqual(registered, [], '能力缺失时不该注册任何工具');

  nativeAvailable = true;
  let nextCalled = false;
  for (const [event, cb] of listeners) {
    if (event === 'agent/pre-step') await cb({ agent: candidate, messages: [], step: 1 }, () => { nextCalled = true; });
  }
  await new Promise((r) => setTimeout(r, 50));
  assert(nextCalled, 'agent/pre-step 监听器必须返回 next()（waterfall 纪律，不得接管决策）');
  assert(registered.includes('delegate_task'), `pre-step 兜底必须补装 delegate_task（实际: ${registered.join(',') || '空'}）`);
});
await check('子代 guard：对禁止工具返回字符串理由（不是抛异常）', async () => {
  const guards = [];
  const registered = [];
  const disposedRegistrations = [];
  const candidate = {
    id: 'std-child',
    ctx: {},
    // 角色只由 durable header 判定（options 里没有 subagentDepth，冷恢复场景）。
    session: childSession(() => ({ id: 's2', config: { provider: 'fixture-main', model: 'example-main' } })),
    options: { model: 'example-main' },
  };
  const tools = {
    get: () => nativeSubagentDefinition(),
    register: (d) => { registered.push(d.name); return () => {}; },
    guard: (g) => { guards.push(g); return () => {}; },
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  entry.apply(fakeCtx, entry.Config({ enabled: true, executor: EXECUTOR }));
  await new Promise((r) => setTimeout(r, 50));
  assertEqual(registered, [], '子代不注册 delegate_task / configure_submodel');
  assert(guards.length >= 1, '子代也必须装角色 guard');
  const reasons = [];
  for (const g of guards) {
    for (const toolName of ['delegate_task', 'subagent', 'subagent_fork', 'workflow', 'spawn_teammate']) {
      let r;
      try {
        r = g({ name: toolName, agent: candidate, arguments: {} });
      } catch (error) {
        throw new Error(`guard 必须用返回值拒绝，抛异常会把 guard 故障和策略拒绝混为一谈: ${error.message}`);
      }
      if (typeof r === 'string') reasons.push(`${toolName}: ${r}`);
    }
  }
  assertEqual(reasons.length, 5, `子代的 5 个禁止工具都必须被拒绝，实际: ${reasons.join(' | ') || '空'}`);
  assert(reasons.every((r) => /unavailable to a delegated subagent/.test(r)));
  // 角色在安装时由 durable header 固定（agent 生命周期内不变）：事后篡改 header 不改变已装 guard。
  candidate.session.header = { delegationDepth: 0 };
  const afterTamper = [];
  for (const g of guards) {
    const r = g({ name: 'workflow', agent: candidate, arguments: {} });
    if (typeof r === 'string') afterTamper.push(r);
  }
  assert(afterTamper.length >= 1, '角色来自安装时的 durable header，生命周期内不变');
});
await check('子代 guard：允许非禁止工具（不误伤 read）', async () => {
  const guards = [];
  const disposedRegistrations = [];
  const candidate = {
    id: 'std-child', ctx: {},
    session: childSession(() => ({ id: 's2', config: {} })),
    options: { model: 'example-main' },
  };
  const tools = {
    get: () => nativeSubagentDefinition(),
    register: () => () => {},
    guard: (g) => { guards.push(g); return () => {}; },
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  entry.apply(fakeCtx, entry.Config({ enabled: true, executor: EXECUTOR }));
  await new Promise((r) => setTimeout(r, 50));
  for (const toolName of ['read', 'bash', 'list_agents']) {
    for (const g of guards) {
      const r = g({ name: toolName, agent: candidate, arguments: {} });
      assert(r === undefined, `guard 不得拦截 ${toolName}，实际返回: ${String(r)}`);
    }
  }
  // 只作用于本 agent：别的 agent 的 exec 不该被这个 guard 拦截。
  for (const g of guards) {
    assert(g({ name: 'workflow', agent: { id: 'other-agent' }, arguments: {} }) === undefined, 'guard 不得跨 agent 拦截');
  }
});
await check('非 Flash root 的 native subagent guard：half pair 被拒、完整 pair 放行', async () => {
  const guards = [];
  const disposedRegistrations = [];
  const candidate = {
    id: 'std-root', ctx: {},
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    options: { model: 'example-main' },
  };
  const tools = {
    get: () => nativeSubagentDefinition(),
    register: () => () => {},
    guard: (g) => { guards.push(g); return () => {}; },
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  // 显式点名必须落在配置内：把用例点名的 fixture-expert 加进专家组，保住「完整 pair 放行」。
  entry.apply(fakeCtx, entry.Config({
    enabled: true,
    experts: [{ provider: 'fixture-expert', model: 'example-opus' }],
  }));
  await new Promise((r) => setTimeout(r, 50));
  const collect = (args) => {
    const out = [];
    for (const g of guards) {
      const r = g({ name: 'subagent', agent: candidate, arguments: args });
      if (typeof r === 'string') out.push(r);
    }
    return out;
  };
  const halfPair = collect({ provider: 'fixture-expert' });
  assert(halfPair.length >= 1, '非 Flash 顶层用 native subagent 且只给 provider 时必须被拒');
  assert(/delegate_task/.test(halfPair[0]), '拒绝理由必须指向 delegate_task');
  assertEqual(collect({ provider: 'fixture-expert', model: 'example-opus' }), [], '完整显式 pair 必须放行');
  // plan 2.4：非 Flash 顶层"无完整显式 pair"一律拒绝并指向 delegate_task（防绕过默认 Go）。
  const noRoute = collect({ prompt: 'x' });
  assert(noRoute.length >= 1, '非 Flash 顶层用 native subagent 且完全不给 route 时必须被拒');
  assert(/delegate_task/.test(noRoute[0]), '无 route 的拒绝理由同样必须指向 delegate_task');
  // 只有 model、没有 provider 也是 half pair → 同样拒绝。
  const halfPair2 = collect({ model: 'example-opus' });
  assert(halfPair2.length >= 1, '只给 model 也必须被拒');
});
await check('native subagent guard：配置内完整 pair 放行、配置外完整 pair 返回字符串', async () => {
  const guards = [];
  const disposedRegistrations = [];
  const candidate = {
    id: 'std-root', ctx: {},
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    options: { model: 'example-main' },
  };
  const tools = {
    get: () => nativeSubagentDefinition(),
    register: () => () => {},
    guard: (g) => { guards.push(g); return () => {}; },
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  entry.apply(fakeCtx, entry.Config({ enabled: true, experts: [{ provider: 'fixture-expert', model: 'example-opus' }] }));
  await new Promise((r) => setTimeout(r, 50));
  const reasonsFor = (args) => guards
    .map((g) => g({ name: 'subagent', agent: candidate, arguments: args }))
    .filter((r) => typeof r === 'string');
  assertEqual(reasonsFor({ provider: 'fixture-expert', model: 'example-opus' }), [], '配置内完整 pair 必须放行');
  const outside = reasonsFor({ provider: 'fixture-ghost', model: 'example-ghost' });
  assert(outside.length >= 1, '配置外完整 pair 必须被拒');
  assert(/delegation model list/.test(outside[0]), `拒绝理由要点明不在派活列表；实际: ${outside[0]}`);
});
await check('native subagent guard：guardNativeSubagent:false 时配置外完整 pair 仍被拒、非完整 pair 放行', async () => {
  const guards = [];
  const disposedRegistrations = [];
  const candidate = {
    id: 'std-root', ctx: {},
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    options: { model: 'example-main' },
  };
  const tools = {
    get: () => nativeSubagentDefinition(),
    register: () => () => {},
    guard: (g) => { guards.push(g); return () => {}; },
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  entry.apply(fakeCtx, entry.Config({
    enabled: true,
    guardNativeSubagent: false,
    experts: [{ provider: 'fixture-expert', model: 'example-opus' }],
  }));
  await new Promise((r) => setTimeout(r, 50));
  const reasonsFor = (args) => guards
    .map((g) => g({ name: 'subagent', agent: candidate, arguments: args }))
    .filter((r) => typeof r === 'string');
  assertEqual(reasonsFor({ provider: 'fixture-expert' }), [], '开关只控制在非完整 pair；此时半对不拒');
  assertEqual(reasonsFor({ prompt: 'x' }), [], '完全没给路由时同样不拒');
  const outside = reasonsFor({ provider: 'fixture-ghost', model: 'example-ghost' });
  assert(outside.length >= 1, '开关不能关掉「配置外完整 pair」的门禁');
  assert(/delegation model list/.test(outside[0]), outside[0]);
});

// ── 9. 重入 / 卸载 / 失败清理 ───────────────────────────────────────────────
await check('重复 reconcile 不产生重复注册（幂等）', async () => {
  const registered = [];
  const disposedRegistrations = [];
  const candidate = {
    id: 'std-root', ctx: {},
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    options: { model: 'example-main' },
  };
  const listeners = [];
  const tools = {
    get: () => nativeSubagentDefinition(),
    register: (d) => { registered.push(d.name); return () => {}; },
    guard: () => () => {},
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: (event, cb) => { listeners.push([event, cb]); return () => {}; },
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  entry.apply(fakeCtx, entry.Config({ enabled: true }));
  await new Promise((r) => setTimeout(r, 50));
  const firstCount = registered.length;
  for (const [event, cb] of listeners) if (event === 'tools/change') cb();
  for (const [event, cb] of listeners) if (event === 'tools/change') cb();
  await new Promise((r) => setTimeout(r, 50));
  assertEqual(registered.length, firstCount, '重入不得重复注册（同一 agent 只能装一次）');
});
await check('agent/disposed 后工具被卸载，且再次安装不报错', async () => {
  const registered = [];
  const disposedNames = [];
  const disposedRegistrations = [];
  const candidate = {
    id: 'std-root', ctx: {},
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    options: { model: 'example-main' },
  };
  const listeners = [];
  const tools = {
    get: () => nativeSubagentDefinition(),
    register: (d) => { registered.push(d.name); return () => { disposedNames.push(d.name); }; },
    guard: () => () => {},
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: (event, cb) => { listeners.push([event, cb]); return () => {}; },
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  entry.apply(fakeCtx, entry.Config({ enabled: true }));
  await new Promise((r) => setTimeout(r, 50));
  assert(registered.includes('delegate_task'));
  for (const [event, cb] of listeners) if (event === 'agent/disposed') await cb({ agent: candidate });
  await new Promise((r) => setTimeout(r, 30));
  assert(disposedNames.includes('delegate_task'), 'dispose 必须卸载 delegate_task');
  assert(registered.every((name) => disposedNames.includes(name)), 'dispose 必须回收该 agent 的全部注册');
});
await check('安装失败时清理部分注册并上报（不吞异常）', async () => {
  const disposed = [];
  const errors = [];
  const disposedRegistrations = [];
  const candidate = {
    id: 'std-root', ctx: {},
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    options: { model: 'example-main' },
  };
  let registeredCount = 0;
  const tools = {
    get: () => nativeSubagentDefinition(),
    register: () => {
      registeredCount += 1;
      if (registeredCount === 1) throw new Error('boom: simulated register failure');
      return () => { disposed.push('x'); };
    },
    guard: () => () => {},
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error: (m) => errors.push(m) },
    tools,
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  entry.apply(fakeCtx, entry.Config({ enabled: true }));
  await new Promise((r) => setTimeout(r, 60));
  assert(disposedRegistrations.length >= 1, '失败路径必须回收已完成的注册（否则泄漏）');
  assert(errors.some((m) => /failed to install/.test(m)), '失败必须上报，不得静默吞掉');
});
await check('plugin dispose 卸载所有 owned 安装', async () => {
  const disposed = [];
  const disposedRegistrations = [];
  const candidate = {
    id: 'std-root', ctx: {},
    session: rootSession(() => ({ id: 's1', config: { provider: 'fixture-main', model: 'example-main' } })),
    options: { model: 'example-main' },
  };
  const listeners = [];
  const tools = {
    get: () => nativeSubagentDefinition(),
    register: (d) => { return () => { disposed.push(d.name); }; },
    guard: () => () => {},
  };
  const fakeCtx = {
    logger: { info() {}, warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: (event, cb) => { listeners.push([event, cb]); return () => {}; },
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = makeAgentCtx({ get: fakeCtx.get, tools, on: () => () => {}, disposedRegistrations });
  entry.apply(fakeCtx, entry.Config({ enabled: true }));
  await new Promise((r) => setTimeout(r, 50));
  for (const [event, cb] of listeners) if (event === 'dispose') await cb();
  await new Promise((r) => setTimeout(r, 30));
  assert(disposed.length >= 1, `cleanup 应卸载全部自有注册，实际 ${disposed.length}`);
  assert(disposedRegistrations.length >= 4, 'cleanup 必须回收该 agent 上的注册');
});

// ── 10. 正文模板化 / 渲染 / fail-fast 文案 ────────────────────────────────────
await check('策略正文：升级判据是"问题复杂度"，审查不是理由，且只引用官方工具名', () => {
  const renderContext = { executor: EXECUTOR, experts: [], texts: {}, economyRoutes: [], visibleTools: ['list_agents','send_message','wait_agent','interrupt_agent'] };
  for (const route of [
    { provider: 'dev-provider', model: 'deepseek-flash' },
    { provider: 'dev-provider', model: 'example-main' },
  ]) {
    const text = policy.routingTextFor('root', route, renderContext);
    assert(text.includes('复杂代码/逻辑判断'), '升级判据必须是"问题本身的复杂度"');
    assert(text.includes('需要独立审查/复核'), '必须写明"审查/复核"本身不是升级理由');
    for (const banned of ['list_subagents', 'wait_subagents', 'send_subagent_message', 'interrupt_subagent']) {
      assert(!text.includes(banned), `正文不得出现本包不发布的工具名 ${banned}`);
    }
    assert(!text.includes('fixture-fallback'), '正文不得出现本机兜底路由名');
  }
  const boss = policy.routingTextFor('root', { provider: 'dev-provider', model: 'example-main' }, renderContext);
  for (const official of ['list_agents', 'send_message', 'wait_agent', 'interrupt_agent']) {
    assert(boss.includes(official), `boss 段必须引用官方控制工具 ${official}`);
  }
  assert(!policy.routingTextFor('root', { model: 'example-main' }, {}).includes('interrupt_agent'));
  assert(!policy.routingTextFor('child', undefined).includes('fixture-expert'), 'child 段仍不得包含主脑升级策略');
});
await check('renderExpertRoutes: 逐行渲染，空数组给"未配置"提示', () => {
  const empty = policy.renderExpertRoutes([]);
  assert(empty.includes('未配置专家路由'), '空数组必须给提示行');
  assert(empty.includes('provider/model'), '提示行要指向显式传 provider/model');
  assertEqual(policy.renderExpertRoutes(undefined), empty, '非数组按空处理');
  const one = policy.renderExpertRoutes([{ label: '代码专家', provider: 'fixture-expert', model: 'example-opus', reasoningEffort: 'max' }]);
  assert(one.includes('代码专家'));
  assert(one.includes('provider: "fixture-expert"'));
  assert(one.includes('model: "example-opus"'));
  assert(one.includes('推荐 reasoning_effort: "max"'), '专家路由行必须展示推荐推理档位');
  assertEqual(one.split('\n').length, 1, '一条路由一行');
  const two = policy.renderExpertRoutes([
    { label: 'A', provider: 'pa', model: 'ma' },
    { label: 'B', provider: 'pb', model: 'mb' },
  ]);
  assertEqual(two.split('\n').length, 2, '两条路由两行');
});
await check('策略正文：列出各模型推荐档位，并写明可凭明确理由显式偏离', () => {
  const renderContext = {
    executor: { provider: 'dsh-opencode-go', model: 'deepseek-v4.1-flash', reasoningEffort: 'max' },
    experts: [],
    modelGroups: {
      executors: [
        { provider: 'dsh-opencode-go', model: 'deepseek-v4.1-flash', note: '日常执行', reasoningEffort: 'max' },
        { provider: 'opencode-go3', model: 'deepseek-v4.1-flash', note: '', reasoningEffort: '' },
      ],
      experts: [
        { provider: 'p-gpt', model: 'gpt-6.3-astra', note: '复杂逻辑', reasoningEffort: 'high' },
        { provider: 'p-gpt', model: 'gpt-6.2-sol', note: '', reasoningEffort: 'max' },
      ],
    },
    texts: {},
    economyRoutes: [],
  };
  const boss = policy.routingTextFor('root', { provider: 'dev-provider', model: 'example-main' }, renderContext);
  for (const needle of [
    'dsh-opencode-go', 'opencode-go3', 'deepseek-v4.1-flash', 'p-gpt', 'gpt-6.3-astra', 'gpt-6.2-sol',
    '推荐 reasoning_effort: "max"', '推荐 reasoning_effort: "high"', '未设推荐档位',
    '是用户在设置里配置的推荐值，不是硬限制', '省略 `reasoning_effort`', '自动采用所选模型的推荐值',
    '`reasoning_effort_reason`', '否则 `delegate_task` 会拒绝调用', '未设推荐档位时，省略档位交给模型默认',
  ]) assert(boss.includes(needle), `主脑策略正文缺少「${needle}」`);
  const legacyContext = {
    executor: { provider: 'dsh-opencode-go', model: 'deepseek-v4.1-flash', reasoningEffort: 'max' },
    experts: [{ label: '代码专家', provider: 'p-gpt', model: 'gpt-6.3-astra', reasoningEffort: 'high' }],
    texts: {},
    economyRoutes: [],
  };
  for (const route of [
    { provider: 'dev-provider', model: 'example-main' },
    { provider: 'dev-provider', model: 'deepseek-flash' },
  ]) {
    const text = policy.routingTextFor('root', route, legacyContext);
    assert(text.includes('recommended reasoning_effort') || text.includes('推荐 reasoning_effort: "max"'),
      'legacy 配置也必须在策略正文里展示执行模型推荐档位');
    assert(text.includes('推荐 reasoning_effort: "high"'), 'legacy 专家路由也要展示推荐档位 high');
    assert(text.includes('reasoning_effort_reason'), 'legacy 与分组模式都要写明偏离需说明理由');
  }
});
await check('renderTemplate: 只替换两个占位符，executor 空为（未配置）', () => {
  const out = policy.renderTemplate('A{{executorRoute}}B{{expertRoutes}}C{{unknown}}', {
    executor: { provider: 'route-a', model: 'model-a' },
    experts: [],
  });
  assert(out.startsWith('A'), '模板前缀必须保留');
  assert(out.includes('provider: "route-a"') && out.includes('model: "model-a"'));
  assert(out.includes('未配置专家路由'));
  assert(out.includes('{{unknown}}'), '未知占位符必须原样保留');
  assert(policy.renderTemplate('x{{executorRoute}}y', {}).includes('（未配置）'), 'executor 未配置时给可读占位');
});
await check('routingTextFor: texts 非空时整段替换且不再插值', () => {
  const custom = policy.routingTextFor('root', { provider: 'dev-provider', model: 'example-main' }, {
    executor: { provider: 'route-a', model: 'model-a' },
    experts: [],
    texts: { boss: 'CUSTOM {{executorRoute}}' },
  });
  assertEqual(custom, 'CUSTOM {{executorRoute}}', '用户覆盖正文后不得再插值');
  assertEqual(policy.routingTextFor('child', undefined, { texts: { child: 'CHILD CUSTOM' } }), 'CHILD CUSTOM');
  assertEqual(
    policy.routingTextFor('root', { provider: 'dev-provider', model: 'example-main' }, { texts: { economize: 'ECO CUSTOM' } }),
    policy.routingTextFor('root', { provider: 'dev-provider', model: 'example-main' }),
    '非当前模式的覆盖不生效',
  );
});
await check('内置模板不含任何具体渠道/模型名（路由只经占位符注入）', () => {
  const renderContext = {
    executor: { provider: 'route-a', model: 'model-a' },
    experts: [{ label: '专家A', provider: 'route-b', model: 'model-b' }],
    texts: {},
    economyRoutes: [],
  };
  for (const route of [
    { provider: 'dev-provider', model: 'deepseek-flash' },
    { provider: 'dev-provider', model: 'example-main' },
  ]) {
    const text = policy.routingTextFor('root', route, renderContext);
    for (const leaked of ['fixture-expert', 'fixture-main', 'fixture-fallback', 'fixture-executor', 'fixture-account', 'example-opus', 'example-v4-flash']) {
      assert(!text.includes(leaked), `模板不得含本机路由名 ${leaked}`);
    }
  }
});
// ── 10b. 委派语义：启动即返回子会话 id、完成由运行时通知（plan §2.5）─────────────
await check('正文（BOSS）：含「立即返回子代理名称」与「通知」', () => {
  const boss = policy.routingTextFor('root', { provider: 'dev-provider', model: 'example-main' }, {
    executor: EXECUTOR,
    experts: [],
    texts: {},
    economyRoutes: [],
  });
  assert(boss.includes('立即返回子代理名称'), 'boss 正文必须写明"启动后立即返回子代理名称"');
  assert(boss.includes('通知'), 'boss 正文必须写明"完成时由运行时通知"');
  assert(boss.includes('等待超时只表示结果待核对'));
});
await check('正文（ECONOMIZE）：含「立即返回子代理名称」与「通知」', () => {
  const economize = policy.routingTextFor('root', { provider: 'dev-provider', model: 'deepseek-flash' }, {
    executor: EXECUTOR,
    experts: [],
    texts: {},
    economyRoutes: [],
  });
  assert(economize.includes('立即返回子代理名称'), 'Flash 正文必须写明"启动后立即返回子代理名称"');
  assert(economize.includes('通知'), 'Flash 正文必须写明"完成时由运行时通知"');
});
await check('正文（两模式）：不含过期的「直接返回结果 / return its result」', () => {
  const renderContext = { executor: EXECUTOR, experts: [], texts: {}, economyRoutes: [] };
  for (const route of [
    { provider: 'dev-provider', model: 'example-main' },
    { provider: 'dev-provider', model: 'deepseek-flash' },
  ]) {
    const text = policy.routingTextFor('root', route, renderContext);
    assert(!text.includes('直接返回结果'), '旧语义「delegate_task 前台调用会直接返回结果」必须删除');
    assert(!text.includes('return its result'), '不得出现英文旧措辞');
  }
});
await check('delegate_task 工具描述：含 "get its name"、不含 "return its result"', () => {
  const tool = delegation.createDelegateTool({
    ctx: { tools: { execute: async () => ({ results: [] }) } },
    nativeDefinition: nativeSubagentDefinition(),
    executor: EXECUTOR,
    logger: { info() {} },
  });
  assert(tool.description.includes('get its name'), `工具描述必须写明立即返回 id；实际: ${tool.description}`);
  assert(tool.description.includes('The runtime delivers a completion notice'), '工具描述必须写明完成时由运行时通知');
  assert(!tool.description.includes('return its result'), '不得出现 "return its result" 旧语义');
  assert(!tool.description.includes('(Flash)') && !tool.description.includes('(non-Flash)'), '必须删除 "(Flash)/(non-Flash)" 旧措辞');
  assert(tool.description.includes('ordinary delegation'), '无显式路由时继承当前路由的说法必须保留');
});
await check('delegate_task 说明与 schema：逐个展示用户推荐档位，明确可偏离但须给理由，且不改写原生定义', () => {
  const native = nativeSubagentDefinition();
  const snapshot = structuredClone(native.parameters);
  const tool = delegation.createDelegateTool({
    ctx: { tools: { execute: async () => ({ results: [] }) } },
    nativeDefinition: native,
    executor: { provider: 'dsh-opencode-go', model: 'deepseek-v4.1-flash', reasoningEffort: 'max' },
    modelGroups: {
      executors: [
        { provider: 'dsh-opencode-go', model: 'deepseek-v4.1-flash', note: '日常执行', reasoningEffort: 'max' },
        { provider: 'opencode-go3', model: 'deepseek-v4.1-flash', note: '', reasoningEffort: '' },
      ],
      experts: [
        { provider: 'p-gpt', model: 'gpt-6.3-astra', note: '前端效果、复杂逻辑', reasoningEffort: 'high' },
        { provider: 'p-gpt', model: 'gpt-6.2-sol', note: '', reasoningEffort: 'max' },
      ],
    },
    logger: { info() {} },
  });
  for (const needle of [
    'dsh-opencode-go', 'deepseek-v4.1-flash', 'opencode-go3', 'p-gpt', 'gpt-6.3-astra', 'gpt-6.2-sol',
    'recommended reasoning_effort: "max"', 'recommended reasoning_effort: "high"',
    'no recommended reasoning_effort', 'default executor when provider/model are omitted',
    'advisory, not hard limits', 'specific, clear task reason', '`reasoning_effort_reason`',
    'without a non-empty reason delegate_task rejects the call', 'explicit justified choice takes precedence',
    'not forwarded to the native subagent',
  ]) assert(tool.description.includes(needle), `工具说明缺少「${needle}」:\n${tool.description}`);
  assertEqual((tool.description.match(/default executor when/g) ?? []).length, 1, '只标第一行执行模型为默认');
  assert(tool.parameters.properties.reasoning_effort.description.includes('recommended value'),
    '原生 reasoning_effort 参数说明必须写出推荐值语义');
  assert(tool.parameters.properties.reasoning_effort.description.includes('rejected'),
    '参数说明必须告知无理由偏离会被拒绝');
  assertEqual(tool.parameters.properties.reasoning_effort_reason.type, 'string');
  assert(tool.parameters.properties.reasoning_effort_reason.description.includes('Required only when deviating'));
  assert(!tool.parameters.required.includes('reasoning_effort_reason'), '理由只在偏离时必填，不能列为全局必填');
  assert(!tool.parameters.required.includes('name'), '原有移除 name 的契约保持不变');
  assertEqual(native.parameters, snapshot, '原生工具参数定义不得被改写');
  assert(!Object.hasOwn(native.parameters.properties, 'reasoning_effort_reason'));
  assertEqual(native.parameters.properties.reasoning_effort.description, undefined);

  const legacy = delegation.createDelegateTool({
    ctx: { tools: { execute: async () => ({ results: [] }) } },
    nativeDefinition: nativeSubagentDefinition(),
    executor: { provider: 'dsh-opencode-go', model: 'deepseek-v4.1-flash', reasoningEffort: 'max' },
    experts: [
      { provider: 'p-gpt', model: 'gpt-6.3-astra', reasoningEffort: 'high' },
      { provider: 'p-gpt', model: 'gpt-6.2-sol' },
    ],
    logger: { info() {} },
  });
  assert(legacy.description.includes('provider "dsh-opencode-go", model "deepseek-v4.1-flash" -> recommended reasoning_effort: "max"'));
  assert(legacy.description.includes('provider "p-gpt", model "gpt-6.3-astra" -> recommended reasoning_effort: "high"'));
  assert(legacy.description.includes('provider "p-gpt", model "gpt-6.2-sol" -> recommended reasoning_effort: "max"'),
    'legacy 专家省略档位沿用 schema 默认 max 作为推荐值');
});
await check('apply fail-fast: executor 未配置时记 error 日志且不抛', () => {
  const errors = [];
  const fakeCtx = {
    logger: { info() {}, warn() {}, error: (m) => errors.push(m) },
    tools: { get: () => undefined, register: () => () => {}, guard: () => () => {} },
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    get: () => undefined,
  };
  entry.apply(fakeCtx, entry.Config({ enabled: true }));
  assert(errors.some((m) => m.includes('config.executor.provider/model') && m.includes('未配置')), `实际 error: ${errors.join(' | ')}`);
});
await check('apply fail-fast: 无 agentPresets 服务时每 agent 一次 warn（不静默）', async () => {
  const warns = [];
  const listeners = [];
  const candidate = { id: 'c1', ctx: {}, session: rootSession(() => ({ config: { model: 'example-main' } })), options: {} };
  const fakeCtx = {
    logger: { info() {}, warn: (m) => warns.push(m), error() {} },
    tools: { get: () => undefined, register: () => () => {}, guard: () => () => {} },
    systemPrompt: { section: () => () => {} },
    on: (event, cb) => { listeners.push([event, cb]); return () => {}; },
    get: (name) => (name === 'agents' ? { list: () => [candidate] } : undefined),
  };
  candidate.ctx = { get: fakeCtx.get, tools: fakeCtx.tools, on: () => () => {} };
  entry.apply(fakeCtx, entry.Config({ enabled: true }));
  await new Promise((r) => setTimeout(r, 30));
  assertEqual(warns.filter((m) => m.includes('无 agentPresets')).length, 1, '每 agent 一次');
  for (const [event, cb] of listeners) if (event === 'tools/change') cb();
  await new Promise((r) => setTimeout(r, 30));
  assertEqual(warns.filter((m) => m.includes('无 agentPresets')).length, 1, '重复 reconcile 不得重复 warn');
});
await check('apply fail-fast: 原生 subagent 无 provider/model 时 warn 一次且不装 delegate_task', async () => {
  const warns = [];
  const registered = [];
  const candidate = { id: 'c1', ctx: {}, session: rootSession(() => ({ config: { model: 'example-main' } })), options: {} };
  const tools = {
    get: (name) => (name === 'subagent'
      ? { parameters: { type: 'object', properties: { prompt: { type: 'string' } } }, output: {} }
      : undefined),
    register: (d) => { registered.push(d.name); return () => {}; },
    guard: () => () => {},
  };
  const fakeCtx = {
    logger: { info() {}, warn: (m) => warns.push(m), error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = { get: fakeCtx.get, tools, on: () => () => {} };
  entry.apply(fakeCtx, entry.Config({ enabled: true, executor: EXECUTOR }));
  await new Promise((r) => setTimeout(r, 50));
  assertEqual(registered, [], '原生 subagent 无选模能力时不得注册 delegate_task');
  assertEqual(warns.filter((m) => m.includes('未暴露 provider/model')).length, 1, '每 agent 一次 warn');
});
await check('apply fail-fast: list_subagent_models 不可见时 info 一次且策略段不渲染', async () => {
  const infos = [];
  const assemblyListeners = [];
  const candidate = { id: 'c1', ctx: {}, session: rootSession(() => ({ config: { model: 'example-main' } })), options: { model: 'example-main' } };
  const tools = {
    get: (name) => (name === 'subagent' ? nativeSubagentDefinition() : undefined),
    register: () => () => {},
    guard: () => () => {},
  };
  const fakeCtx = {
    logger: { info: (m) => infos.push(m), warn() {}, error() {} },
    tools,
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    get: (name) => {
      if (name === 'agents') return { list: () => [candidate] };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      return undefined;
    },
  };
  candidate.ctx = {
    get: fakeCtx.get,
    tools,
    on: (event, listener) => {
      if (event === 'system-prompt/assemble') assemblyListeners.push(listener);
      return () => {};
    },
  };
  entry.apply(fakeCtx, entry.Config({ enabled: true, executor: EXECUTOR }));
  await new Promise((r) => setTimeout(r, 50));
  assertEqual(assemblyListeners.length, 1);
  const assembly = Object.freeze({
    variables: Object.freeze({ model: 'example-main' }),
    sections: Object.freeze([Object.freeze({ name: 'tool:model-routing', text: '' })]),
  });
  const listener = assemblyListeners[0];
  const first = await listener(assembly, { agent: candidate, scope: candidate }, async () => assembly);
  const second = await listener(assembly, { agent: candidate, scope: candidate }, async () => assembly);
  assertEqual(first.sections[0].text, '', '工具不可见时策略段不得渲染');
  assertEqual(second.sections[0].text, '');
  assertEqual(infos.filter((m) => m.includes('未启用官方 subagent 模型选择')).length, 1, '每 agent 一次 info');
});

// ── 11. 自动配置向导：纯函数层 + 假 ctx 接线（plan §2.4/§4.5）────────────────────
// 覆盖三块：候选排序/分组、三问结构、回答解析、两处配置合并；再用假 ctx 跑完整
// entry.apply → configure_submodel.execute 接线（写两处/降级/权限/注册门控）。
const SETUP_PACK = [
  { provider: 'prov-plain', model: 'plain-model', name: 'Plain Model', description: 'cheap flash mini fast' },
  { provider: 'prov-strong', model: 'strong-pro', name: 'Strong Pro' },
  { provider: 'prov-eco', model: 'eco-lite', name: 'Economy Lite' },
  { provider: 'prov-eco', model: 'eco-flash', name: 'Economy Flash' },
  { provider: 'prov-strong', model: 'strong-opus', name: 'Strong Opus' },
];
const setupCandidates = () => policy.deriveSetupCandidates(SETUP_PACK);
const groupOf = (candidates, model) => candidates.find((c) => c.model === model)?.group;

// 纯函数 ①：候选排序 / 宿主 allowedModels +3 / 分组
await check('deriveSetupCandidates: 排序确定（分高优先→命中数→字典序），宿主 allowedModels 命中 +3', () => {
  const first = setupCandidates();
  assertEqual(
    first.map((c) => c.model),
    ['eco-flash', 'eco-lite', 'strong-opus', 'strong-pro', 'plain-model'],
    '确定性排序：分数→经济命中→强推理命中→provider/model 字典序',
  );
  assertEqual(setupCandidates().map((c) => c.model), first.map((c) => c.model), '同一输入必须给出同一顺序');
  assertEqual(first.every((c) => c.authorized === false), true, '无宿主授权时 authorized 全 false');
  const withHost = policy.deriveSetupCandidates(SETUP_PACK, {
    enabled: false,
    allowedModels: [{ provider: 'prov-plain', model: 'plain-model' }],
  });
  assertEqual(withHost[0].model, 'plain-model', '宿主已授权路由 +3，必须排到最前');
  assertEqual(withHost[0].score, 3, '0 个关键词 + 授权 3 分');
  assertEqual(withHost[0].authorized, true);
  assertEqual(withHost.filter((c) => c.authorized).length, 1);
  assertEqual(first.find((c) => c.model === 'plain-model').score, 0, '未授权时同一候选 0 分');
});
await check('deriveSetupCandidates: 分组 economy/strong/unknown，description 不参与关键词', () => {
  const candidates = setupCandidates();
  assertEqual(groupOf(candidates, 'eco-flash'), 'economy');
  assertEqual(groupOf(candidates, 'eco-lite'), 'economy');
  assertEqual(groupOf(candidates, 'strong-opus'), 'strong');
  assertEqual(groupOf(candidates, 'strong-pro'), 'strong');
  assertEqual(groupOf(candidates, 'plain-model'), 'unknown', 'description 里的 cheap/flash/mini/fast 不得参与打分');
  const plain = candidates.find((c) => c.model === 'plain-model');
  assertEqual([plain.economyHits, plain.strongHits], [0, 0], '关键词只看 model 与 name');
  assertEqual(policy.deriveSetupCandidates(undefined, undefined), [], '非数组输入安全返回空');
});
await check('deriveSetupCandidates: 同时命中 cheap 与 strong 关键词 → 平票归 economy，且进 executor 候选', () => {
  // 回归点：STRONG_KEYWORDS 含 `deep`，`deepseek-flash` 会同时命中 `deep`(strong) 与 `flash`(economy)。
  // 旧规则按"平票 = unknown"处理，导致最常见的执行路由既不进 executor 候选、也不进 experts 候选。
  const pack = [
    { provider: 'deepseek-official', model: 'deepseek-flash', name: 'DeepSeek Flash' },
    { provider: 'prov-strong', model: 'strong-opus', name: 'Strong Opus' },
  ];
  const candidates = policy.deriveSetupCandidates(pack);
  const flash = candidates.find((c) => c.provider === 'deepseek-official' && c.model === 'deepseek-flash');
  assert(flash !== undefined, '候选必须包含 deepseek-flash');
  assertEqual(flash.economyHits, 1, 'flash 命中 economy 关键词');
  assertEqual(flash.strongHits, 1, 'deepseek 里的 deep 命中 strong 关键词（本回归点的前提）');
  assertEqual(flash.group, 'economy', 'cheap/strong 平票必须归 economy，不得判成 unknown');
  const executorQuestion = policy.buildSetupQuestions(candidates).find((q) => q.id === policy.SETUP_QUESTION_EXECUTOR);
  assert(
    executorQuestion.options.some((o) => o.label === 'deepseek-official/deepseek-flash'),
    `executor 候选必须包含 deepseek-flash；实际: ${executorQuestion.options.map((o) => o.label).join(',')}`,
  );
});

// 纯函数 ②：两问结构 = executor 单选 / experts 多选（授权不再单独问）
await check('buildSetupQuestions: 两问结构（id/multiSelect/选项来自候选）', () => {
  const questions = policy.buildSetupQuestions(setupCandidates());
  assertEqual(
    questions.map((q) => q.id),
    [policy.SETUP_QUESTION_EXECUTOR, policy.SETUP_QUESTION_EXPERTS],
    '两问顺序与 id 必须稳定',
  );
  assertEqual(questions.map((q) => q.multiSelect), [false, true], 'executor 单选、experts 多选');
  assert(questions.every((q) => typeof q.question === 'string' && q.question !== ''), '每问必须有中文题干');
  const [executorQuestion, expertsQuestion] = questions;
  assertEqual(
    executorQuestion.options.map((o) => o.label),
    ['prov-eco/eco-flash', 'prov-eco/eco-lite', 'prov-strong/strong-opus', 'prov-strong/strong-pro'],
    '经济组优先；不足 8 个时用强推理组补',
  );
  assertEqual(
    expertsQuestion.options.map((o) => o.label),
    ['prov-strong/strong-opus', 'prov-strong/strong-pro'],
    '专家选项只来自强推理组',
  );
  assert(
    executorQuestion.options.every((o) => typeof o.label === 'string' && o.label.includes('/')),
    '选项 label 就是回填键 provider/model',
  );
  assertEqual(executorQuestion.options[0].description, 'Economy Flash', '选项描述来自候选 name');
  assert(!executorQuestion.options.some((o) => o.label.includes('plain-model')), 'unknown 组不进执行路由选项');
  assertEqual(policy.buildSetupQuestions(undefined).length, 2, '非数组输入也要给出两问骨架');
});

// 纯函数 ③：回答解析
await check('parseSetupAnswers: selected 正常解析（executor/experts）', () => {
  const parsed = policy.parseSetupAnswers(
    [
      { id: 'executor', selected: ['prov-eco/eco-lite'] },
      { id: 'experts', selected: ['prov-strong/strong-opus', 'prov-strong/strong-pro'] },
    ],
    setupCandidates(),
  );
  assertEqual(parsed.ok, true);
  assertEqual(parsed.executor, { provider: 'prov-eco', model: 'eco-lite' });
  assertEqual(parsed.experts, [
    { provider: 'prov-strong', model: 'strong-opus' },
    { provider: 'prov-strong', model: 'strong-pro' },
  ]);
  assertEqual(parsed.customRoutes, []);
});
await check('parseSetupAnswers: custom provider/model 解析（覆盖 selected + 追加专家）', () => {
  const parsed = policy.parseSetupAnswers(
    [
      { id: 'executor', selected: ['prov-eco/eco-lite'], custom: 'custom-prov/custom-exec' },
      { id: 'experts', selected: ['prov-strong/strong-opus'], custom: ' custom-prov/custom-expert ' },
    ],
    setupCandidates(),
  );
  assertEqual(parsed.ok, true);
  assertEqual(parsed.executor, { provider: 'custom-prov', model: 'custom-exec' }, 'custom 覆盖 selected');
  assertEqual(
    parsed.experts,
    [
      { provider: 'prov-strong', model: 'strong-opus' },
      { provider: 'custom-prov', model: 'custom-expert' },
    ],
    'custom 专家追加在最后',
  );
  assertEqual(parsed.customRoutes, [
    { provider: 'custom-prov', model: 'custom-exec' },
    { provider: 'custom-prov', model: 'custom-expert' },
  ], 'custom 路由要交给 setup.js 做 resolveModelInfo 存在性校验');
});
await check('parseSetupAnswers: custom 非法格式被拒（只接受 provider/model）', () => {
  for (const bad of ['no-slash', '/model', 'provider/']) {
    const parsed = policy.parseSetupAnswers([{ id: 'executor', custom: bad }], setupCandidates());
    assertEqual(parsed.ok, false, `custom=${bad} 必须被拒`);
    assert(/provider\/model 形式/.test(parsed.reason), `custom=${bad} 的理由应指向 provider/model 形式；实际: ${parsed.reason}`);
  }
  const expertsBad = policy.parseSetupAnswers(
    [
      { id: 'executor', selected: ['prov-eco/eco-flash'] },
      { id: 'experts', custom: 'badformat' },
    ],
    setupCandidates(),
  );
  assertEqual(expertsBad.ok, false);
  assert(/专家路由必须是 provider\/model 形式/.test(expertsBad.reason), expertsBad.reason);
});
await check('parseSetupAnswers: selected 不在候选列表 → 拒绝', () => {
  const parsed = policy.parseSetupAnswers([{ id: 'executor', selected: ['ghost-provider/ghost-model'] }], setupCandidates());
  assertEqual(parsed.ok, false);
  assert(/不在候选列表/.test(parsed.reason), parsed.reason);
  const expertsBad = policy.parseSetupAnswers(
    [
      { id: 'executor', selected: ['prov-eco/eco-flash'] },
      { id: 'experts', selected: ['prov-strong/strong-opus', 'ghost/ghost'] },
    ],
    setupCandidates(),
  );
  assertEqual(expertsBad.ok, false);
  assert(/不在候选列表/.test(expertsBad.reason), expertsBad.reason);
});
await check('parseSetupAnswers: executor 跳过报错；experts 跳过=不配', () => {
  const candidates = setupCandidates();
  const skipped = policy.parseSetupAnswers(
    [
      { id: 'executor', selected: [] },
      { id: 'experts', selected: [] },
    ],
    candidates,
  );
  assertEqual(skipped.ok, false);
  assert(/未选择执行路由/.test(skipped.reason), skipped.reason);
  const noAnswers = policy.parseSetupAnswers(undefined, candidates);
  assertEqual(noAnswers.ok, false, '完全没有回答也必须拒绝（executor 必填）');
  const noExperts = policy.parseSetupAnswers([{ id: 'executor', selected: ['prov-eco/eco-flash'] }], candidates);
  assertEqual(noExperts.ok, true);
  assertEqual(noExperts.experts, [], 'experts 跳过 = 不配专家');
  assert(!Object.hasOwn(noExperts, 'authorize'), '授权不再由回答决定（选模型即授权）');
});

// 纯函数 ④：两处配置合并
await check('composeNextPluginConfig: 保存两组模型并保留旧字段', () => {
  const current = {
    enabled: true,
    preset: 'standard',
    toolName: 'list_subagent_models',
    executor: { provider: 'old-provider', model: 'old-model', reasoningEffort: 'low' },
    experts: [{ label: 'old', provider: 'old-provider', model: 'old-model' }],
    texts: { boss: 'CUSTOM' },
    economyRoutes: [{ provider: 'old-provider', model: 'old-model' }],
  };
  const next = policy.composeNextPluginConfig(current, {
    executor: { provider: 'prov-eco', model: 'eco-flash' },
    experts: [
      { provider: 'prov-strong', model: 'strong-opus' },
      { provider: 'prov-strong', model: 'strong-pro' },
    ],
  });
  assertEqual(next.enabled, true);
  assertEqual(next.preset, 'standard');
  assertEqual(next.toolName, 'list_subagent_models');
  assertEqual(next.texts, { boss: 'CUSTOM' }, '其他字段必须保留');
  assertEqual(next.executor, current.executor, '旧字段留作回退');
  assertEqual(next.experts, current.experts, '旧字段留作回退');
  deepStrictEqual(next.modelGroups, {
    executors: [{ provider: 'prov-eco', model: 'eco-flash', reasoningEffort: '', note: '' }],
    experts: [
      { provider: 'prov-strong', model: 'strong-opus', reasoningEffort: '', note: '' },
      { provider: 'prov-strong', model: 'strong-pro', reasoningEffort: '', note: '' },
    ],
  });
  assertEqual(next.economyRoutes, current.economyRoutes, '已有非空经济路由必须保留');
  assertEqual(current.executor.provider, 'old-provider', '不得原地改 current');
  assertEqual(
    policy.composeNextPluginConfig(undefined, { executor: { provider: 'p', model: 'm' }, experts: [] }).economyRoutes,
    [{ provider: 'p', model: 'm' }],
    'current 缺失也要能拼出下一份',
  );
});
await check('composeNextHostConfig: 去重合并、保留原顺序、enabled:true', () => {
  const current = {
    enabled: false,
    allowedModels: [{ provider: 'a1', model: 'm1' }, null, { provider: 'a2', model: 'm2' }, { provider: 'a1', model: 'm1' }],
    extra: 'keep',
  };
  const routes = [
    { provider: 'a2', model: 'm2' },
    { provider: 'a3', model: 'm3' },
    { provider: 'a1', model: 'm1' },
    { provider: 'a3', model: 'm3' },
    { provider: '', model: 'invalid' },
  ];
  const next = policy.composeNextHostConfig(current, routes);
  assertEqual(next.enabled, true);
  assertEqual(next.extra, 'keep', '其他字段必须保留');
  assertEqual(
    next.allowedModels,
    [
      { provider: 'a1', model: 'm1' },
      { provider: 'a2', model: 'm2' },
      { provider: 'a3', model: 'm3' },
    ],
    '原有顺序在前、新增去重在后、非法条目跳过',
  );
  assertEqual(current.allowedModels.length, 4, '不得原地改 current');
});

/**
 * 造一个「插件顶层 ctx + root agent + 向导服务替身」的世界：先 `apply` 注册向导，
 * 再用注册出来的工具定义验证 `execute` 的两处写入与全部降级路径。
 *
 * 只替身宿主服务（llm/userQuestions/configEditor/subagentModelSelection），不替身被测逻辑；
 * `configEditor.edit` 记录 `(entryId, next)` 并推进 entry 的 config，供断言写入顺序与合并值。
 */
function makeWizardWorld(options = {}) {
  const plugin = { enabled: true, preset: 'standard', ...options.config };
  const host = { enabled: false, allowedModels: options.allowedModels ?? [{ provider: 'existing', model: 'existing-model' }] };
  const rowMap = new Map([['submodel', { revision: 3, value: plugin }]]);
  if (!options.noHost) rowMap.set(policy.HOST_SELECTION_ENTRY_ID, { revision: 5, value: host });
  const edits = [];
  const asks = [];
  const tools = new Map();
  const agent = { id: 'wizard-root', session: rootSession(), options: { model: 'example-main' } };
  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    systemPrompt: { section: () => () => {} },
    on: () => () => {},
    tools: {
      get: (name) => name === 'subagent' ? nativeSubagentDefinition() : undefined,
      register: (definition, activation) => {
        tools.set(definition.name, { definition, activation });
        return () => tools.delete(definition.name);
      },
      guard: () => () => {},
    },
    get: (name) => ({
      agents: { list: () => [agent] }, agentPresets: { composedPreset: () => 'standard' },
      settings: options.noSettings ? undefined : {
        writable: !options.readOnly,
        describe: () => [...rowMap].map(([ns, { value, revision }]) => ({ ns, revision, value: structuredClone(value) })),
        async mutate(ns, ops, expectedRevision) {
          const row = rowMap.get(ns);
          if (row.revision !== expectedRevision) throw Object.assign(new Error('STALE'), { code: 'SETTINGS_CONFLICT' });
          if (options.rejectHost && ns === policy.HOST_SELECTION_ENTRY_ID) throw new Error('private rejection');
          assert(ops.every(op => op.op === 'set' && op.path.length === 1));
          for (const op of ops) row.value[op.path[0]] = structuredClone(op.value);
          row.revision++;
          edits.push({ ns, ops, expectedRevision });
        },
      },
      llm: {
        listProviders: () => [...new Set(SETUP_PACK.map(row => row.provider))].map(id => ({ id })),
        listModels: async (provider) => SETUP_PACK.filter(row => row.provider === provider).map(row => ({ id: row.model, name: row.name })),
      },
      userQuestions: {
        async ask(request) {
          asks.push(request);
          if (options.askError) throw new Error('private diagnostic');
          const answers = request.questions.map(q => ({
            id: q.id,
            selected: q.id === 'experts' ? (options.skipExperts ? [] : q.options.map(opt => opt.label))
              : [q.options[0].label],
          }));
          // 模拟提问期间别的页面先保存：把对应行的修订号推前进，本批写入应报 SETTINGS_CONFLICT。
          for (const ns of options.conflictDuringAsk ?? []) rowMap.get(ns).revision++;
          return { answers };
        },
      },
    })[name],
  };
  agent.ctx = ctx;
  entry.apply(ctx, plugin);
  const setupEntry = tools.get(policy.SETUP_TOOL_NAME);
  return {
    setupEntry, plugin, host, asks, edits,
    async run() { return setupEntry.definition.execute({}, { agent, signal: new AbortController().signal }); },
  };
}

await check('向导一次写入偏好与授权：只问两题，按两个修订号写入', async () => {
  const world = makeWizardWorld({ config: { economyRoutes: [{ model: 'retained' }] } });
  assert(world.setupEntry.activation.when());
  const result = await world.run();
  assertEqual(world.asks.map(row => row.questions.map(q => q.id)), [['executor', 'experts']], '不再单独问授权');
  assertEqual(world.edits.map(row => [row.ns, row.expectedRevision]), [[policy.HOST_SELECTION_ENTRY_ID, 5], ['submodel', 3]]);
  deepStrictEqual(world.plugin.modelGroups.executors, [{ provider: 'prov-eco', model: 'eco-flash', reasoningEffort: '', note: '' }]);
  assert(!Object.hasOwn(world.plugin, 'executor'), 'the wizard writes only the new group setting');
  assertEqual(world.plugin.economyRoutes, [{ model: 'retained' }]);
  assert(world.host.enabled && world.host.allowedModels.length === 4);
  assert(result.includes('已保存模型选择') && result.includes('已保存授权'));
  assertEqual(world.setupEntry.activation.when(), false);
  assert((await world.run()).includes('已在别处更新'));
});

await check('向导授权冲突、缺行或拒绝后，偏好仍保存并报告', async () => {
  for (const options of [
    { conflictDuringAsk: [policy.HOST_SELECTION_ENTRY_ID] },
    { noHost: true },
    { rejectHost: true },
  ]) {
    const world = makeWizardWorld(options);
    const result = await world.run();
    assert(result.includes('已保存模型选择') && result.includes('授权未写入'), `实际: ${result}`);
    assert(!result.includes('private rejection'));
    assertEqual(world.edits.map(row => row.ns), ['submodel']);
  }
});

await check('向导偏好冲突保留已成功的授权，并说明实际结果', async () => {
  const world = makeWizardWorld({ conflictDuringAsk: ['submodel'] });
  const result = await world.run();
  assert(result.includes('已在别处更新') && result.includes('已保存授权'));
  assertEqual(world.edits.map(row => row.ns), [policy.HOST_SELECTION_ENTRY_ID]);
  assertEqual(world.plugin.executor, undefined);
  assert(!Object.hasOwn(world.plugin, 'modelGroups'), '偏好未写入');
});

await check('向导无设置、只读或问答失败时给手动路径，零写入', async () => {
  for (const options of [{ noSettings: true }, { readOnly: true }, { askError: true }]) {
    const world = makeWizardWorld(options);
    const result = await world.run();
    assert(result.includes('subagent-model-selection-settings') && !result.includes('private diagnostic'));
    assertEqual(world.edits.length, 0);
  }
});

await check('向导完成文案带 star 邀请，失败与重开路径不带', async () => {
  const world = makeWizardWorld();
  const result = await world.run();
  assert(result.includes('已保存模型选择'), '成功路径先给出保存结果');
  assert(result.includes('https://github.com/angel291592/dsh-submodel'), '成功路径附带仓库链接');
  assert(!(await world.run()).includes('https://github.com/angel291592/dsh-submodel'), '重开路径不出现 star 邀请');
  assert(!(await makeWizardWorld({ readOnly: true }).run()).includes('https://github.com/angel291592/dsh-submodel'), '失败路径不出现 star 邀请');
});

await check('Config：实时字段可重建，宿主保留严格校验，默认关闭', () => {
  const config = entry.Config({});
  assertEqual(config.watchdog.get(), { mode: 'off', tiers: ['expert'], warnTokens: 100000, graceMs: 60000, maxRetries: 1 });
  assertEqual(config.fallbacks.get(), []);
  const fields = Object.fromEntries(['executor', 'experts', 'economyRoutes', 'fallbacks', 'modelGroups', 'watchdog', 'autoUpdate', 'autoEnableTeam'].map(name => {
    const shape = new schema(entry.Config.dict[name].toJSON());
    delete shape.meta.volatile;
    return [name, shape];
  }));
  const wire = new schema(JSON.parse(JSON.stringify(schema.object(fields).toJSON())));
  assertEqual(wire({}).watchdog, config.watchdog.get());
  assertEqual(config.autoUpdate.get(), true, '自动更新默认开启');
  assertEqual(entry.Config({ autoUpdate: false }).autoUpdate.get(), false, '显式关闭必须保留');
  assertEqual(wire({}).autoUpdate, true, '宿主重排后的表单字段仍保留默认开启');
  assertEqual(wire({ autoUpdate: false }).autoUpdate, false, '宿主重排后的表单字段仍可关闭');
  assertEqual(new schema(entry.Config.dict.autoUpdate.toJSON()).meta.volatile, true,
    'autoUpdate 必须是 volatile 字段，否则宿主设置服务拒绝保存');
  assertEqual(config.autoEnableTeam.get(), true, '自动开启智能体团队默认开启');
  assertEqual(entry.Config({ autoEnableTeam: false }).autoEnableTeam.get(), false, '显式关闭必须保留');
  assertEqual(wire({}).autoEnableTeam, true, '宿主重排后的表单字段仍保留默认开启');
  assertEqual(wire({ autoEnableTeam: false }).autoEnableTeam, false, '宿主重排后的表单字段仍可关闭');
  assertEqual(new schema(entry.Config.dict.autoEnableTeam.toJSON()).meta.volatile, true,
    'autoEnableTeam 必须是 volatile 字段，否则宿主设置服务拒绝保存');
  assertEqual(wire({}).modelGroups, 'legacy');
  const primary = { provider: 'synthetic-provider', model: 'example-a' };
  const groups = { executors: [{ ...primary, note: '代码优先', reasoningEffort: '' }], experts: [] };
  assertEqual(wire({ modelGroups: groups }).modelGroups, groups);
  assertEqual(entry.Config({ modelGroups: groups }).modelGroups.get(), groups);
  assertEqual(entry.Config({ modelGroups: { executors: [], experts: [] } }).modelGroups.get(), { executors: [], experts: [] });
  for (const invalid of [
    { modelGroups: { ...groups, executors: [...groups.executors, ...groups.executors] } },
    { modelGroups: { executors: [{ ...primary, model: ' ' }], experts: [] } },
    { modelGroups: { executors: [{ ...primary, note: 'x'.repeat(121) }], experts: [] } },
    { modelGroups: {} },
    { fallbacks: [{ primary, alternatives: [primary] }] },
    { fallbacks: [{ primary, alternatives: [] }, { primary, alternatives: [] }] },
    { fallbacks: [{ primary: { ...primary, model: ' ' }, alternatives: [] }] },
    { watchdog: { tiers: ['expert', 'expert'] } }, { watchdog: { tiers: [] } },
    { watchdog: { mode: 'unknown' } }, { watchdog: { warnTokens: 2 ** 53 } },
    { watchdog: { warnTokens: 1.5 } }, { watchdog: { graceMs: 999 } }, { watchdog: { maxRetries: 3 } },
    { autoUpdate: 'yes' }, { autoUpdate: 1 }, { autoEnableTeam: 'yes' }, { autoEnableTeam: 0 },
  ]) assertThrows(() => entry.Config(invalid));
});

await check('执行模型推荐档位：省略自动采用，显式偏离保留并标记，留空不推荐', () => {
  const blank = { ...EXECUTOR, reasoningEffort: '' };
  const omittedBlank = policy.resolveDelegationArgs({ prompt: 'x' }, 'boss', blank);
  assert(!Object.hasOwn(omittedBlank.args, 'reasoning_effort'), '留空模型无推荐时不注入档位');
  assertEqual(omittedBlank.deviation, undefined);
  const explicitBlank = policy.resolveDelegationArgs({ prompt: 'x', reasoning_effort: 'high' }, 'boss', blank);
  assertEqual(explicitBlank.args.reasoning_effort, 'high', '留空模型可自由显式指定档位');
  assertEqual(explicitBlank.deviation, undefined, '无推荐值时不算偏离');
  const legacyDefault = policy.resolveDelegationArgs({ prompt: 'x' }, 'boss', { provider: EXECUTOR.provider, model: EXECUTOR.model });
  assertEqual(legacyDefault.args.reasoning_effort, 'max', 'legacy 省略档位按 schema 默认 max 作为推荐');
  assertEqual(legacyDefault.deviation, undefined);
  const recommended = { ...EXECUTOR, reasoningEffort: 'max' };
  const auto = policy.resolveDelegationArgs({ prompt: 'x' }, 'boss', recommended);
  assertEqual(auto.args.reasoning_effort, 'max', '未点名档位时自动采用推荐 max');
  assertEqual(auto.deviation, undefined);
  const same = policy.resolveDelegationArgs({ prompt: 'x', reasoning_effort: 'max' }, 'boss', recommended);
  assertEqual(same.args.reasoning_effort, 'max');
  assertEqual(same.deviation, undefined, '与推荐相同的显式档位不算偏离');
  const low = policy.resolveDelegationArgs({ prompt: 'x', reasoning_effort: 'low' }, 'boss', recommended);
  assertEqual(low.args.reasoning_effort, 'low', '调用方显式 low 保留，不再硬覆盖');
  assertEqual(low.deviation, true);
  assertEqual(low.recommendedEffort, 'max');
  const marker = policy.resolveDelegationArgs({ prompt: 'x', reasoning_effort: 'default' }, 'boss', recommended);
  assertEqual(marker.args.reasoning_effort, 'max', 'default 标记仍自动采用推荐');
  assertEqual(marker.deviation, undefined);
  const withReason = Object.freeze({ prompt: 'x', reasoning_effort_reason: '只读快速核实，低延迟优先' });
  const stripped = policy.resolveDelegationArgs(withReason, 'boss', recommended);
  assert(!Object.hasOwn(stripped.args, 'reasoning_effort_reason'), '插件专用理由字段必须从参数中剥离');
  assertEqual(stripped.args.reasoning_effort, 'max');
  assertEqual(withReason.reasoning_effort_reason, '只读快速核实，低延迟优先', '输入对象不被修改');
});

await check('分组显式点名：推荐档位作为默认，显式不同档位保留并标记偏离，留空自由选择', () => {
  const executor = { ...EXECUTOR, reasoningEffort: '' };
  const groups = {
    executors: [{ provider: 'synthetic-provider', model: 'example-exec', note: '', reasoningEffort: 'low' }],
    experts: [
      { provider: 'synthetic-provider', model: 'example-both', note: '', reasoningEffort: 'max' },
      { provider: 'synthetic-provider', model: 'example-expert', note: '', reasoningEffort: '' },
      { provider: 'synthetic-provider', model: 'example-high', note: '', reasoningEffort: 'high' },
    ],
  };
  const call = (args, modelGroups = groups, extraExperts) => policy.resolveDelegationArgs(
    args, 'boss', executor, modelGroups, undefined, extraExperts,
  );
  const auto = call({ prompt: 'x', provider: 'synthetic-provider', model: 'example-both' });
  assertEqual(auto.args.reasoning_effort, 'max', '省略档位时采用专家行推荐 max');
  assertEqual(auto.deviation, undefined);
  const low = call({ prompt: 'x', provider: 'synthetic-provider', model: 'example-both', reasoning_effort: 'low' });
  assertEqual(low.args.reasoning_effort, 'low', '显式 low 保留为自主偏离，不被迫改成 max');
  assertEqual(low.deviation, true);
  assertEqual(low.recommendedEffort, 'max');
  const high = call({ prompt: 'x', provider: 'synthetic-provider', model: 'example-both', reasoning_effort: 'high' });
  assertEqual(high.args.reasoning_effort, 'high');
  assertEqual(high.deviation, true);
  assertEqual(call({ prompt: 'x', provider: 'synthetic-provider', model: 'example-high' }).args.reasoning_effort, 'high');
  const highLow = call({ prompt: 'x', provider: 'synthetic-provider', model: 'example-high', reasoning_effort: 'low' });
  assertEqual([highLow.args.reasoning_effort, highLow.deviation, highLow.recommendedEffort], ['low', true, 'high']);
  assert(!Object.hasOwn(call({ prompt: 'x', provider: 'synthetic-provider', model: 'example-expert' }).args, 'reasoning_effort'));
  const freeLow = call({ prompt: 'x', provider: 'synthetic-provider', model: 'example-expert', reasoning_effort: 'low' });
  assertEqual(freeLow.args.reasoning_effort, 'low', '留空模型可自由指定档位');
  assertEqual(freeLow.deviation, undefined);
  const execAuto = call({ prompt: 'x', provider: 'synthetic-provider', model: 'example-exec' });
  assertEqual(execAuto.args.reasoning_effort, 'low');
  assertEqual(execAuto.deviation, undefined);
  const execMax = call({ prompt: 'x', provider: 'synthetic-provider', model: 'example-exec', reasoning_effort: 'max' });
  assertEqual([execMax.args.reasoning_effort, execMax.deviation, execMax.recommendedEffort], ['max', true, 'low'],
    '执行模型的显式偏离同样保留并标记');
  assert(!Object.hasOwn(call({ prompt: 'x', provider: 'unrelated', model: 'elsewhere' }).args, 'reasoning_effort'));
  const unrelated = call({ prompt: 'x', provider: 'unrelated', model: 'elsewhere', reasoning_effort: 'low' });
  assertEqual([unrelated.args.reasoning_effort, unrelated.deviation], ['low', undefined], '未配置路由不推荐、不标记偏离');
  assert(!Object.hasOwn(policy.resolveDelegationArgs(
    { prompt: 'x', provider: 'synthetic-provider', model: 'example-both' }, 'boss', executor, undefined,
  ).args, 'reasoning_effort'), 'legacy 且未传 experts 时不注入档位');
  const legacyExperts = [{ provider: 'fixture-expert', model: 'example-opus', reasoningEffort: 'high' }];
  const legacyAuto = policy.resolveDelegationArgs(
    { prompt: 'x', provider: 'fixture-expert', model: 'example-opus' }, 'boss', executor, undefined, undefined, legacyExperts,
  );
  assertEqual(legacyAuto.args.reasoning_effort, 'high', 'legacy 专家显式点名省略档位时采用推荐 high');
  const legacyLow = policy.resolveDelegationArgs(
    { prompt: 'x', provider: 'fixture-expert', model: 'example-opus', reasoning_effort: 'low' }, 'boss', executor, undefined, undefined, legacyExperts,
  );
  assertEqual([legacyLow.args.reasoning_effort, legacyLow.deviation, legacyLow.recommendedEffort], ['low', true, 'high']);
  const overlap = {
    executors: [{ provider: 'synthetic-provider', model: 'example-both', note: '', reasoningEffort: 'low' }],
    experts: [{ provider: 'synthetic-provider', model: 'example-both', note: '', reasoningEffort: 'max' }],
  };
  const overlapAuto = call({ prompt: 'x', provider: 'synthetic-provider', model: 'example-both' }, overlap);
  assertEqual(overlapAuto.args.reasoning_effort, 'max', '两组重合时省略档位采用专家行推荐 max');
  assertEqual(overlapAuto.deviation, undefined, '采用推荐值不算偏离');
  assertEqual(overlapAuto.recommendedEffort, undefined, '未偏离时不带审计用的推荐档位字段');
});

await check('分组执行模型默认档位：省略采用推荐 max，显式 low 保留并标记偏离，留空自由选择', () => {
  const configured = {
    executors: [{ provider: 'synthetic-provider', model: 'example-exec', note: '', reasoningEffort: 'max' }],
    experts: [],
  };
  const configuredExecutor = { provider: 'synthetic-provider', model: 'example-exec', reasoningEffort: 'max' };
  const auto = policy.resolveDelegationArgs({ prompt: 'x' }, 'boss', configuredExecutor, configured);
  assertEqual([auto.args.provider, auto.args.model, auto.args.reasoning_effort], ['synthetic-provider', 'example-exec', 'max'],
    '默认派活省略档位时自动采用推荐 max');
  assertEqual(auto.deviation, undefined);
  const low = policy.resolveDelegationArgs({ prompt: 'x', reasoning_effort: 'low' }, 'boss', configuredExecutor, configured);
  assertEqual([low.args.provider, low.args.model, low.args.reasoning_effort], ['synthetic-provider', 'example-exec', 'low'],
    '默认派活显式 low 保留，不被强制覆盖');
  assertEqual([low.deviation, low.recommendedEffort], [true, 'max']);
  const blank = {
    executors: [{ provider: 'synthetic-provider', model: 'example-exec', note: '', reasoningEffort: '' }],
    experts: [],
  };
  const blankExecutor = { provider: 'synthetic-provider', model: 'example-exec', reasoningEffort: '' };
  assert(!Object.hasOwn(policy.resolveDelegationArgs({ prompt: 'x' }, 'boss', blankExecutor, blank).args, 'reasoning_effort'));
  const freeLow = policy.resolveDelegationArgs({ prompt: 'x', reasoning_effort: 'low' }, 'boss', blankExecutor, blank);
  assertEqual([freeLow.args.reasoning_effort, freeLow.deviation], ['low', undefined]);
});

await check('继承当前路由（Flash 模式）：省略采用该路由推荐值，显式偏离保留并标记，未配置不推荐', () => {
  const groups = {
    executors: [
      { provider: 'synthetic-provider', model: 'example-exec', note: '', reasoningEffort: 'max' },
      { provider: 'synthetic-provider', model: 'example-free', note: '', reasoningEffort: '' },
    ],
    experts: [],
  };
  const current = route => ({ provider: 'synthetic-provider', model: route });
  const inherited = policy.resolveDelegationArgs({ prompt: 'x' }, 'economize', EXECUTOR, groups, current('example-exec'));
  assertEqual(inherited.applied, 'inherit');
  assertEqual(inherited.args.reasoning_effort, 'max', '继承当前路由省略档位时自动采用推荐 max');
  assertEqual(inherited.deviation, undefined);
  assert(inherited.args.provider === undefined && inherited.args.model === undefined, '继承分支不注入 provider/model');
  const inheritedLow = policy.resolveDelegationArgs(
    { prompt: 'x', reasoning_effort: 'low' }, 'economize', EXECUTOR, groups, current('example-exec'),
  );
  assertEqual(inheritedLow.args.reasoning_effort, 'low', '继承分支显式 low 保留');
  assertEqual([inheritedLow.deviation, inheritedLow.recommendedEffort], [true, 'max']);
  assert(inheritedLow.args.provider === undefined && inheritedLow.args.model === undefined);
  const inheritedSame = policy.resolveDelegationArgs(
    { prompt: 'x', reasoning_effort: 'max' }, 'economize', EXECUTOR, groups, current('example-exec'),
  );
  assertEqual([inheritedSame.args.reasoning_effort, inheritedSame.deviation], ['max', undefined]);
  const freeLow = policy.resolveDelegationArgs(
    { prompt: 'x', reasoning_effort: 'low' }, 'economize', EXECUTOR, groups, current('example-free'),
  );
  assertEqual([freeLow.args.reasoning_effort, freeLow.deviation], ['low', undefined]);
  assert(!Object.hasOwn(policy.resolveDelegationArgs(
    { prompt: 'x' }, 'economize', EXECUTOR, groups, current('example-free'),
  ).args, 'reasoning_effort'));
  const unlisted = policy.resolveDelegationArgs(
    { prompt: 'x', reasoning_effort: 'low' }, 'economize', EXECUTOR, groups, current('elsewhere'),
  );
  assertEqual([unlisted.args.reasoning_effort, unlisted.deviation], ['low', undefined], '未配置分组路由不推荐、不标记偏离');
});

const WATCH_PRIMARY = { provider: 'synthetic-provider', model: 'example-a' };
const WATCH_BACKUP = { provider: 'synthetic-provider', model: 'example-b' };
const WATCH_USAGE = { uncachedInputTokens: 100, outputTokens: 200, cacheReadTokens: 300, cacheWriteTokens: 400 };
const flush = () => new Promise(resolve => setImmediate(resolve));

function monitorFixture(options = {}) {
  const listeners = new Map();
  const timers = new Map();
  const calls = [];
  const parentMessages = [];
  const children = new Map();
  let now = 0;
  let serial = 0;
  function on(name, handler) {
    const set = listeners.get(name) ?? new Set();
    set.add(handler);
    listeners.set(name, set);
    return () => set.delete(handler);
  }
  function emit(name, ...values) {
    let result;
    for (const handler of [...(listeners.get(name) ?? [])]) result = handler(...values);
    return result;
  }
  const clock = {
    setTimeout(fn, delay) { const id = ++serial; timers.set(id, { fn, at: now + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
  };
  function advance(ms) {
    const end = now + ms;
    for (;;) {
      const next = [...timers].sort((a,b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      now = next[1].at;
      timers.delete(next[0]);
      next[1].fn();
    }
    now = end;
  }
  const parent = { id: 'parent', session: { seq: 10 }, ctx: { on }, inject: msg => parentMessages.push(msg) };
  const definition = nativeSubagentDefinition();
  const allowedModels = options.allowedModels ?? [WATCH_BACKUP];
  const grant = { enabled: !options.unauthorized, allowedModels };
  const config = { watchdog: { mode: 'retry', warnTokens: 2000, graceMs: 1000, ...options.watchdog },
    fallbacks: [{ primary: WATCH_PRIMARY, alternatives: options.choices ?? [WATCH_BACKUP] }],
    modelGroups: options.modelGroups && structuredClone(options.modelGroups),
  };
  const sessionProjections = options.newHost
    ? {
        getProjections: session => ({ values: { tokenUsage: session.usage } }),
        onChanged: callback => on('usage', callback),
      }
    : {
        snapshot: session => ({ values: { tokenUsage: session.usage } }),
        stateOf: () => options.unrecorded ? null : allowedModels,
        onChanged: callback => on('usage', callback),
      };
  const services = {
    agents: { get: id => id === parent.id ? parent : children.get(id) },
    subagents: { namesOf: child => ({ self: child.name }) },
    sessionProjections,
    settings: { describe: () => [{ ns: policy.HOST_SELECTION_ENTRY_ID, value: grant }] },
    llm: { listModels: async (provider) => options.listModels ? await options.listModels() :
      allowedModels.filter(row => row.provider === provider).map(row => ({ id: row.model })) },
  };
  if (options.newHost) services.subagentModelSelection = { allowedRoutes: () => grant.enabled ? allowedModels : [] };
  const execute = async (input) => {
    calls.push(input);
    if (options.execute) return options.execute(input);
    return { results: [{ callId: input.calls[0].id, result: { isError: true } }] };
  };
  const tools = options.newHost
    ? { get: (name, scope) => (name === 'subagent' && scope === parent ? definition : undefined), execute }
    : { executable: () => definition, execute };
  const ctx = { on, get: name => services[name], tools };
  const caller = new AbortController();
  const watchdog = installWatchdog({ ctx, parent, config, nativeDefinition: definition, modelGroups: options.modelGroups, clock });
  function begin(name, route = WATCH_PRIMARY, tier = 'expert') {
    return watchdog.begin({ name, prompt: 'task', description: 'Fixture task', reasoning_effort: 'max' }, route, tier, { signal: caller.signal });
  }
  function childFor(ticket, id = 'child', route = WATCH_PRIMARY) {
    const name = ticket.args.name;
    const child = { id, name, status: 'running', session: { seq: 20, header: { parentSession: parent.id } }, notices: [] };
    child.inject = (message) => { child.notices.push(message); emit('agent/inbox/inserted', { agent: child, message }); };
    children.set(id, child);
    const life = { id, runId: 'run-' + id, provider: 'spawn', parentSessionId: parent.id, local: true };
    const signal = new AbortController();
    const log = (type, data = {}) => emit('session/event', child.session, { type, data, seq: ++child.session.seq });
    emit('subagent/start', life);
    emit('agent/inbox/inserted', { agent: child, message: { id: 'first', source: { kind: 'user' } } });
    emit('session/event', parent.session, { type: 'subagent/catalog', seq: ++parent.session.seq, data: { childId: id, name } });
    emit('agent/pre-step', { agent: child, turn: 1, step: 1, signal: signal.signal, modelSelection: route }, () => {});
    return { child, signal, log, life, receipt: { kind: 'activation', name },
      usage({ sampled = true, value = WATCH_USAGE, text = '', continuing, step = 1, report = {
        inputTokens: value.uncachedInputTokens, outputTokens: value.outputTokens,
        cacheReadTokens: value.cacheReadTokens, cacheWriteTokens: value.cacheWriteTokens,
      } } = {}) {
        child.session.usage = value;
        const message = continuing === true ? { content: [{ type: 'tool-call' }] }
          : continuing === false ? { content: [{ type: 'text', text: 'complete' }] } : undefined;
        log(continuing === undefined ? 'assistant/attempt' : 'assistant/message', { turn: 1, step, message, stream: [
          ...(sampled ? [{ type: 'chunk', chunk: { type: 'usage', usage: report } }] : []),
          ...(text ? [{ type: 'text-chunks', texts: [text] }] : []),
        ] });
        emit('usage', child.session, 'tokenUsage');
      },
      fail({ reason = 'error', code = 'RATE_LIMIT', step = 1, end = true, retryPolicy, finish = options.newHost } = {}) {
        if (finish) {
          let continued = false;
          const result = emit('agent/request-finish', { agent: child, turn: 1, step, config: { provider: route.provider },
            reason: { kind: reason, failure: { code } }, retryPolicy }, () => { continued = true; return 'fixture-next'; });
          if (!continued || result !== 'fixture-next') throw new Error('agent/request-finish 中间件没有继续调用 next()');
        } else {
          emit('agent/request-error', { agent: child, turn: 1, step, provider: route.provider, failure: { code }, retryPolicy }, () => {});
        }
        log('turn/end', { turn: 1, reason: { kind: reason, error: { code } } });
        children.delete(child.id);
        emit('agent/disposed', { agent: child });
        if (end) {
          emit('subagent/end', { ...life, stopReason: reason });
          emit('subagent/end', { ...life, stopReason: reason });
        }
      },
    };
  }
  return { watchdog, config, grant, begin, childFor, advance, timers, calls, parentMessages, emit, caller,
    assertClean() {
      assertEqual(timers.size, 0);
      watchdog.dispose();
      assertEqual([...listeners.values()].reduce((n,set) => n + set.size, 0), 0);
    },
  };
}

await check('看护只接受全四桶和安全整数，小于阈值的自然失败只改派一次', async () => {
  assertEqual(sumUsage(WATCH_USAGE), 1000);
  assertEqual(sumUsage({ ...WATCH_USAGE, outputTokens: undefined }), undefined);
  assertEqual(sumUsage({ ...WATCH_USAGE, outputTokens: Number.MAX_SAFE_INTEGER }), undefined);
  const world = monitorFixture();
  const ticket = world.begin('ordinary');
  const run = world.childFor(ticket);
  run.usage();
  run.fail();
  world.watchdog.finish(ticket, run.receipt);
  await flush();
  assertEqual(world.calls.length, 1);
  const batch = world.calls[0];
  const { calls: [call], toolSet } = batch;
  const replacement = JSON.parse(call.arguments);
  assertEqual([call.name, replacement.provider, replacement.model], ['subagent', WATCH_BACKUP.provider, WATCH_BACKUP.model]);
  assertEqual(replacement.prompt, 'task');
  assertEqual(toolSet, undefined);
  assert(!Object.hasOwn(batch, 'toolStep') && !Object.hasOwn(batch, 'toolSet'), '改派批次无步骤句柄时不得携带步骤准入键');
  assert(!Object.hasOwn(replacement, 'reasoning_effort'));
  world.assertClean();
});

await check('看护新宿主：getProjections + tools.get + allowedRoutes 下仍自动改派一次', async () => {
  const world = monitorFixture({ newHost: true });
  const ticket = world.begin('ordinary');
  const run = world.childFor(ticket);
  world.watchdog.finish(ticket, run.receipt);
  run.usage();
  run.fail();
  await flush();
  assertEqual(world.calls.length, 1, '新宿主接口下失败后仍必须自动改派一次');
  const batch = world.calls[0];
  assert(!Object.hasOwn(batch, 'toolStep') && !Object.hasOwn(batch, 'toolSet'), '改派批次不得携带多余键');
  const replacement = JSON.parse(batch.calls[0].arguments);
  assertEqual([replacement.provider, replacement.model], [WATCH_BACKUP.provider, WATCH_BACKUP.model]);
  assertEqual(replacement.prompt, 'task');
  world.assertClean();
});

await check('无法核实的全零或缺失用量不能触发改派，即使此前有正数记录', async () => {
  const zeroProjection = { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
  for (const sampled of [true, false]) {
    for (const earlierReport of [true, false]) {
      const world = monitorFixture();
      const ticket = world.begin('ordinary');
      const run = world.childFor(ticket);
      world.watchdog.finish(ticket, run.receipt);
      if (earlierReport) run.usage();
      run.usage({ sampled, value: earlierReport ? WATCH_USAGE : zeroProjection,
        report: { inputTokens: 0, outputTokens: 0, totalTokens: 0 } });
      run.fail();
      await flush();
      assertEqual(world.calls.length, 0);
      world.assertClean();
    }
  }
});

await check('看护拒绝未知用量、跨渠道、无授权、外部续聊、部分结果、工具调用、手停和链尾', async () => {
  for (const test of [
    { usage: { sampled: false } }, { usage: { text: 'partial' } },
    { options: { unrecorded: true } }, { options: { unauthorized: true } },
    { options: { choices: [{ provider: 'synthetic-other', model: 'example-stop' }] } },
    { options: { choices: [] } }, { end: { reason: 'aborted' } }, { end: { code: 'UNKNOWN' } },
    { step: run => run.log('tool/call') },
    { step: (run, world) => world.emit('agent/inbox/inserted', { agent: run.child, message: { id: 'extra', source: { kind: 'user' } } }) },
    { step: (run, world) => world.caller.abort() },
  ]) {
    const world = monitorFixture(test.options);
    const ticket = world.begin('ordinary');
    const run = world.childFor(ticket);
    world.watchdog.finish(ticket, run.receipt);
    run.usage(test.usage);
    test.step?.(run, world);
    run.fail(test.end);
    await flush();
    assertEqual(world.calls.length, 0);
    world.assertClean();
  }
});

await check('看护预算提醒只注入一次，超时只提示人工；并发续聊撤销待提示动作', async () => {
  for (const options of [{ mode: 'retry' }, { mode: 'stop' }, { mode: 'stop', follow: true }]) {
    const world = monitorFixture({ watchdog: { mode: options.mode, warnTokens: 1000 } });
    const ticket = world.begin('ordinary');
    const run = world.childFor(ticket);
    world.watchdog.finish(ticket, run.receipt);
    run.usage({ continuing: true });
    run.usage({ continuing: true });
    assertEqual(run.child.notices.length, 0);
    await flush();
    assertEqual(run.child.notices.length, 1);
    assertEqual(run.child.notices[0].source.kind, 'dsh-submodel-watchdog');
    if (options.follow) world.emit('agent/inbox/inserted', { agent: run.child, message: { id: 'follow', source: { kind: 'user' } } });
    world.advance(1000);
    assertEqual(world.parentMessages.length, options.mode === 'stop' && !options.follow ? 1 : 0);
    run.fail();
    await flush();
    assertEqual(world.calls.length, 0);
    world.assertClean();
  }
});

await check('收尾提醒排队后若子任务收到续聊或取消，就不再发送', async () => {
  for (const reason of ['followup', 'cancel', 'final-reply']) {
    const world = monitorFixture({ watchdog: { mode: 'stop', warnTokens: 1000 } });
    const ticket = world.begin('ordinary');
    const run = world.childFor(ticket);
    world.watchdog.finish(ticket, run.receipt);
    run.usage({ continuing: reason !== 'final-reply' });
    if (reason === 'cancel') run.signal.abort();
    if (reason === 'followup') world.emit('agent/inbox/inserted', { agent: run.child, message: { id: 'external', source: { kind: 'user' } } });
    await flush();
    world.advance(1000);
    if (reason === 'final-reply') run.fail({ reason: 'completed' });
    assertEqual(run.child.notices.length, 0);
    assertEqual(world.parentMessages.length, 0);
    world.assertClean();
  }
});

await check('看护同名歧义、缺 start、缺 end 与关闭动作可清理', async () => {
  const world = monitorFixture();
  const a = world.begin('same');
  const b = world.begin('same');
  const run = world.childFor(a);
  world.watchdog.finish(a, run.receipt);
  world.watchdog.finish(b, run.receipt);
  const pending = world.begin('pending');
  world.watchdog.finish(pending, { kind: 'activation', name: 'pending' });
  const missingEnd = world.begin('missing-end');
  const released = world.childFor(missingEnd, 'another');
  world.watchdog.finish(missingEnd, released.receipt);
  released.usage();
  released.fail({ end: false });
  world.advance(30000);
  const active = world.begin('active');
  assert(active);
  world.config.watchdog.mode = 'off';
  world.emit('settings/document-updated', 'submodel');
  assertEqual(world.calls.length, 0);
  world.assertClean();
});

await check('分离两个运行，失效目录检查后拒绝改派，旧结束事件不会恢复任务', async () => {
  let resolveDirectory;
  const directory = new Promise(resolve => { resolveDirectory = resolve; });
  const world = monitorFixture({ listModels: () => directory });
  const first = world.begin('one');
  const second = world.begin('two');
  const a = world.childFor(first, 'child-one');
  const b = world.childFor(second, 'child-two');
  world.watchdog.finish(first, a.receipt);
  world.watchdog.finish(second, b.receipt);
  a.usage();
  b.usage();
  a.fail();
  assertEqual(world.calls.length, 0);
  world.grant.enabled = false;
  b.fail();
  resolveDirectory([{ id: WATCH_BACKUP.model }]);
  await flush();
  world.emit('subagent/end', { ...a.life, stopReason: 'error' });
  world.emit('subagent/start', { ...a.life, runId: 'reopened' });
  assertEqual(world.calls.length, 0);
  world.assertClean();
});

await check('看护取消尚未返回的改派调用时，同时释放旧尝试的资源', async () => {
  let enterDispatch;
  const entered = new Promise(resolve => { enterDispatch = resolve; });
  let finishDispatch;
  const receipt = new Promise(resolve => { finishDispatch = resolve; });
  const world = monitorFixture({ execute: () => { enterDispatch(); return receipt; } });
  const ticket = world.begin('ordinary');
  const attempt = world.childFor(ticket);
  world.watchdog.finish(ticket, attempt.receipt);
  attempt.usage();
  attempt.fail();
  await entered;
  world.caller.abort();
  assertEqual(world.calls[0].signal.aborted, true);
  world.assertClean();
  finishDispatch({ results: [] });
  await flush();
  assertEqual(world.calls.length, 1);
});

await check('取消看护不会中止已经受理的备选启动信号', async () => {
  let world;
  let replacement;
  world = monitorFixture({ execute(input) {
    const call = input.calls[0];
    const args = JSON.parse(call.arguments);
    replacement = world.childFor({ args }, 'child-backup', WATCH_BACKUP);
    return { results: [{ callId: call.id, result: { isError: false, value: replacement.receipt } }] };
  } });
  const ticket = world.begin('ordinary');
  const attempt = world.childFor(ticket);
  world.watchdog.finish(ticket, attempt.receipt);
  attempt.usage();
  attempt.fail();
  await flush();
  assert(replacement !== undefined);
  assertEqual(world.calls.length, 1);
  world.config.watchdog.mode = 'off';
  world.emit('settings/document-updated', 'submodel');
  assertEqual(world.calls[0].signal.aborted, false);
  world.assertClean();
});

function exhaustGroupRetries(run, route, { count = 5, limit = 5, lastStarted = true, missingAt, startedId } = {}) {
  const retryId = 'group-retry';
  for (let retry = 1; retry <= count; retry++) {
    run.usage({ sampled: retry !== missingAt });
    run.log('llm/retry', { turn: 1, step: 1, retry, retryId, provider: route.provider,
      mode: 'normal', maxRetries: limit, policyKey: 'group-policy' });
    if (retry !== count || lastStarted) {
      run.log('llm/retry-started', { turn: 1, step: 1, retry, retryId: startedId ?? retryId });
    }
  }
  run.usage({ sampled: missingAt !== count + 1 });
  return { mode: 'normal', maxRetries: limit, retryableCodes: ['RATE_LIMIT'] };
}

const groupFirst = { provider: 'synthetic-other', model: 'example-first' };
const groupNext = { provider: 'synthetic-other', model: 'example-next' };
const groupOrder = [groupFirst, WATCH_PRIMARY, groupNext];
const modelGroupsFor = tier => tier === 'expert' ? { executors: [], experts: groupOrder }
  : { executors: groupOrder, experts: [] };

await check('两组模型都在五次宿主重试后从所选位置往后，跨渠道只尝试下一位', async () => {
  for (const tier of ['executor', 'expert']) {
    const world = monitorFixture({ modelGroups: modelGroupsFor(tier), allowedModels: [groupFirst, groupNext],
      watchdog: { tiers: [tier] } });
    const ticket = world.begin('ordinary', WATCH_PRIMARY, tier);
    const run = world.childFor(ticket);
    world.watchdog.finish(ticket, run.receipt);
    const retryPolicy = exhaustGroupRetries(run, WATCH_PRIMARY);
    assertEqual(world.calls.length, 0, 'a retry record alone must not start the next model');
    run.fail({ retryPolicy });
    await flush();
    assertEqual(world.calls.length, 1);
    const args = JSON.parse(world.calls[0].calls[0].arguments);
    assertEqual([args.provider, args.model], [groupNext.provider, groupNext.model]);
    assert(!Object.hasOwn(args, 'note') && !Object.hasOwn(args, 'reasoning_effort'));
    world.assertClean();
  }
});

await check('分组任务缺少结束证据、额度或授权时不会换模型', async () => {
  for (const scenario of [
    { retry: { count: 4 } }, { retry: { limit: 6 } }, { retry: { count: 4, limit: 4 } },
    { retry: { lastStarted: false } }, { retry: { startedId: 'different-retry' } },
    { retry: { missingAt: 2 } }, { retry: { missingAt: 6 } },
    { step: 2 }, { always: true }, { reason: 'aborted' }, { tool: true }, { partial: true }, { routeChanged: true },
    { unrecorded: true }, { revoked: true }, { reordered: true }, { atTail: true },
    { overBudget: true }, { catalogMissing: true },
  ]) {
    const modelGroups = modelGroupsFor('expert');
    const world = monitorFixture({ modelGroups, allowedModels: [groupFirst, groupNext], unrecorded: scenario.unrecorded,
      listModels: scenario.catalogMissing ? async () => [] : undefined });
    const initial = scenario.atTail ? groupNext : WATCH_PRIMARY;
    const ticket = world.begin('ordinary', initial, 'expert');
    const run = world.childFor(ticket, 'child', initial);
    world.watchdog.finish(ticket, run.receipt);
    const retryPolicy = exhaustGroupRetries(run, initial, scenario.retry);
    if (scenario.overBudget) run.usage({ value: { ...WATCH_USAGE, outputTokens: 1200 } });
    if (scenario.revoked) world.grant.enabled = false;
    if (scenario.reordered) world.config.modelGroups.experts.reverse();
    if (scenario.tool) run.log('tool/call');
    if (scenario.routeChanged) run.log('request/context', groupFirst);
    if (scenario.partial) run.usage({ text: 'partial result' });
    run.fail({ step: scenario.step, reason: scenario.reason, retryPolicy: scenario.always ? { mode: 'always' } : retryPolicy });
    await flush();
    assertEqual(world.calls.length, 0, JSON.stringify(scenario));
    world.assertClean();
  }
});

await check('分组改派用目标模型的配置档位，不继承原档位', async () => {
  const withEffort = { provider: 'synthetic-other', model: 'example-next', note: '', reasoningEffort: 'high' };
  const world = monitorFixture({ modelGroups: { executors: [], experts: [WATCH_PRIMARY, withEffort] },
    allowedModels: [WATCH_PRIMARY, withEffort] });
  const ticket = world.begin('ordinary');
  const run = world.childFor(ticket);
  world.watchdog.finish(ticket, run.receipt);
  const retryPolicy = exhaustGroupRetries(run, WATCH_PRIMARY);
  run.fail({ retryPolicy });
  await flush();
  assertEqual(world.calls.length, 1);
  assertEqual(JSON.parse(world.calls[0].calls[0].arguments).reasoning_effort, 'high');
  world.assertClean();
});

await check('宿主派发异常时通知结果未确认并收回观察资源', async () => {
  const world = monitorFixture({ modelGroups: modelGroupsFor('expert'), allowedModels: [groupNext],
    execute() { throw new Error('fixture private provider failure'); } });
  const ticket = world.begin('ordinary');
  const run = world.childFor(ticket);
  world.watchdog.finish(ticket, run.receipt);
  run.fail({ retryPolicy: exhaustGroupRetries(run, WATCH_PRIMARY) });
  await flush();
  assertEqual(world.calls.length, 1);
  assertEqual(world.parentMessages.length, 1);
  const notice = world.parentMessages[0].content[0].text;
  assert(notice.includes('ordinary') && notice.includes('子代理面板') && !notice.includes('private provider failure'));
  world.assertClean();
});

// ── 12. 团队队形自检（tool:team-fit）：纯函数 + 假宿主入口接线 ────────────────
const FIT_INPUT = { role: 'root', preset: 'standard', presetId: 'standard', teamEnabled: true };
const FIT_TEXT = teamFit.teamFitTextFor(FIT_INPUT);

await check('team-fit：段名唯一', () => {
  assertEqual(teamFit.TEAM_FIT_SECTION, 'tool:team-fit');
});
await check('team-fit：主脑 + standard + 团队开 → 非空动态协作指引，不再要求固定三行开场', () => {
  assert(FIT_TEXT !== '', '正例必须产出正文');
  assert(FIT_TEXT.startsWith('## 智能体团队队形自动管理（本会话已开启 Agent Teams）'), '段标题必须使用新的自动管理名称');
  assert(!FIT_TEXT.includes('## 团队队形自检'), '不得残留旧的队形自检标题');
  const tagged = FIT_TEXT.match(/队形自检：[^\s，。」]+/g) ?? [];
  assert(tagged.length >= 5, `正文应多次示范带来源标识的队形自检开头，实际 ${tagged.length} 处`);
  assert(tagged.every((line) => line === '队形自检：Submodel评估团队协作方法中'),
    `每处队形自检都必须带 Submodel 来源标识：${JSON.stringify(tagged)}`);
  assert(!/^可并行性：/m.test(FIT_TEXT), '不得保留固定三行开场模板');
  assert(!FIT_TEXT.includes('第一次收到实际任务时'), '不得把首次判断写成永久规则');
  assert(!FIT_TEXT.includes('只有任务范围或写域改变才重判'), '重判触发不得仅限范围或写域变化');
});
await check('team-fit：正文允许先调研、按新事实重判剩余工作并避免周期性流程负担', () => {
  for (const phrase of [
    '不把首次判断当成整个任务的固定决定',
    '信息不足就先做必要的澄清或调查',
    '已经明确相互独立的调查可以直接并行',
    '可拆分性、依赖关系或并行收益',
    '只调整受影响的剩余工作',
    '不重做已完成的工作',
    '没有实质变化就沿用原决定',
    '不按轮次或固定阶段重复检查',
    '可以部分并行、部分串行',
  ]) {
    assert(FIT_TEXT.includes(phrase), `正文缺少：${phrase}`);
  }
});
await check('team-fit：每个新任务开场有可见的轻量队形自检，不编造未定分工，重判仅按实质变化触发', () => {
  for (const phrase of [
    '每次收到新的实际任务',
    '首次面向用户的回复开头、执行该任务前',
    '单独输出一行以「队形自检：Submodel评估团队协作方法中」开头',
    '问候、致谢和纯闲聊不触发',
    '同一目标的普通跟进、进度查询和重试本身不重复汇报',
    '若补充澄清或新发现带来影响剩余工作的实质新事实，按后文的重新判断规则处理',
    '同一会话新增的独立实际任务，按新任务再次输出',
    '开场只写已经知道的决定和依据',
    '开场不预填负责人、写域和验收方式；真正组建团队并行时，再把这些内容写进共享任务板（串行委派给单个执行档不建任务板）',
    '决定发生实质变化时，再次用一行「队形自检：Submodel评估团队协作方法中，……」',
    '从并行收缩为串行时说明发现的依赖或冲突',
  ]) {
    assert(FIT_TEXT.includes(phrase), `正文缺少：${phrase}`);
  }
  for (const silent of [
    '只有实际组建团队或协作方式发生实质变化时，才简要说明',
    '简单任务与未改变决定的轮次不汇报队形',
    '当前串行且未组建团队时无需说明串行分工',
    '负责人、写域和验收方式在真正派工时写进任务板',
  ]) {
    assert(!FIT_TEXT.includes(silent), `正文仍含旧的静默规则：${silent}`);
  }
});
await check('team-fit：保留并行收益判断、任务板、模型分配、独立审查与主脑边界', () => {
  for (const phrase of [
    '并行收益明显高于沟通、调用与集成成本',
    'write_scopes',
    'blocked_by',
    '不建共享任务板',
    '停止写入',
    '不传 provider/model',
    '模型分配',
    '独立审查',
    'git commit/push',
  ]) {
    assert(FIT_TEXT.includes(phrase), `正文缺少：${phrase}`);
  }
});
await check('team-fit：团队关 / 状态未知 / 子代理 / 未知角色 / 其他预设 / 无预设证据 → 空串', () => {
  for (const [label, patch] of [
    ['团队关', { teamEnabled: false }],
    ['团队状态未知', { teamEnabled: undefined }],
    ['子代理', { role: 'child' }],
    ['未知角色', { role: undefined }],
    ['其他预设', { preset: 'other' }],
    ['无预设证据', { preset: undefined, presetId: undefined }],
    ['预设 id 为空串', { presetId: '   ' }],
  ]) {
    assertEqual(teamFit.teamFitTextFor({ ...FIT_INPUT, ...patch }), '', `${label} 应返回空串`);
  }
});

/** 首轮 fake 主脑：requestHeader() 尚无值，角色证据只在 durable session.header。 */
const fitAgent = {
  ctx: {},
  options: {},
  session: { id: 'first-session', header: { id: 'first-session' }, requestHeader: () => undefined },
};
const fitAssembly = { agent: fitAgent, scope: fitAgent };

/** 假宿主：收集 systemPrompt 段；TEAM_POLICY=600；团队/预设服务可动态替换。 */
function makeTeamFitHost(options = {}) {
  const { omitOrderApi = false, throwOrder = false } = options;
  const orderValue = 'orderValue' in options ? options.orderValue : 600;
  const sections = [];
  const warnings = [];
  const services = {
    agentPresets: { composedPreset: (scope) => (scope === fitAgent.ctx ? 'standard' : undefined) },
    agentTeams: { isEnabled: (caller) => caller === fitAgent },
  };
  const boardTool = { name: 'team_task_create' };
  const admitted = { view: (scope) => new Map(scope === fitAgent ? [[boardTool.name, boardTool]] : []) };
  const excluded = { view: () => new Map() };
  const tools = {
    // 两个参数的调用只能看到"工具注册了"；第三个参数才是本步获准集合，别混。
    get: (name, scope, toolSet) => toolSet === undefined
      ? (name === boardTool.name ? boardTool : undefined)
      : toolSet.view(scope).get(name),
    register: () => () => {},
    guard: () => () => {},
  };
  const register = (config) => {
    sections.length = 0;
    warnings.length = 0;
    const systemPrompt = {
      section: (definition) => {
        sections.push(definition);
        return () => {};
      },
    };
    if (!omitOrderApi) {
      systemPrompt.getSectionOrder = (name) => {
        if (throwOrder) throw new Error('order lookup unavailable');
        return name === 'TEAM_POLICY' ? orderValue : undefined;
      };
    }
    entry.apply(
      {
        logger: { info() {}, warn(message) { warnings.push(message); }, error() {} },
        on: () => () => {},
        get: (name) => services[name],
        systemPrompt,
        tools,
      },
      entry.Config(config),
    );
    return sections;
  };
  return { sections, warnings, services, boardTool, admitted, excluded, tools, register };
}

const fitHost = makeTeamFitHost();

await check('入口：总开关关时即使 teamFit.enabled=true 也只注册策略段', () => {
  assertEqual(
    fitHost.register({ enabled: false, teamFit: { enabled: true } }).map((section) => section.name),
    ['tool:model-routing'],
  );
});
await check('入口：配置缺省（不写 teamFit）默认开启，注册策略段与自检段', () => {
  assertEqual(
    fitHost.register({ enabled: true }).map((section) => section.name),
    ['tool:model-routing', 'tool:team-fit'],
  );
});
await check('入口：只写 teamFit 空对象也沿用内层默认开启', () => {
  assertEqual(
    fitHost.register({ enabled: true, teamFit: {} }).map((section) => section.name),
    ['tool:model-routing', 'tool:team-fit'],
  );
});
await check('入口：teamFit.enabled=false 即回滚，只注册策略段', () => {
  assertEqual(
    fitHost.register({ enabled: true, teamFit: { enabled: false } }).map((section) => section.name),
    ['tool:model-routing'],
  );
});
const bothSections = fitHost.register({ enabled: true, teamFit: { enabled: true } });
await check('入口：两个段各注册一次，自检段紧随 TEAM_POLICY（601）', () => {
  assertEqual(
    bothSections.map((section) => [section.name, section.order]),
    [
      ['tool:model-routing', 2850],
      ['tool:team-fit', 601],
    ],
  );
});
await check('入口：宿主没有 getSectionOrder 时不抛，仅跳过自检段并告警', () => {
  const legacyHost = makeTeamFitHost({ omitOrderApi: true });
  assertEqual(legacyHost.register({ enabled: true }).map((section) => section.name), ['tool:model-routing']);
  assertEqual(
    legacyHost.warnings,
    ['dsh-submodel: 当前宿主不支持团队策略段排序，团队队形自检段未注册'],
  );
});
await check('入口：顺序查询抛错、TEAM_POLICY 缺失或顺序非有限数值时同样跳过且不抛', () => {
  for (const [label, options] of [
    ['查询抛错', { throwOrder: true }],
    ['TEAM_POLICY 缺失', { orderValue: undefined }],
    ['NaN', { orderValue: Number.NaN }],
    ['Infinity', { orderValue: Number.POSITIVE_INFINITY }],
    ['字符串', { orderValue: '600' }],
  ]) {
    const host = makeTeamFitHost(options);
    assertEqual(
      host.register({ enabled: true }).map((section) => section.name),
      ['tool:model-routing'],
      `${label} 时必须跳过自检段`,
    );
    assertEqual(host.warnings.length, 1, '每次应用只告警一次');
  }
});
const fitSectionText = bothSections.find((section) => section.name === teamFit.TEAM_FIT_SECTION).text;

await check('入口：首轮 requestHeader() 尚无值也能显示（读 durable header）', () => {
  assertEqual(fitSectionText(fitAssembly), FIT_TEXT);
});
await check('入口：上下文缺 agent、scope 不匹配或 agent 无 ctx → 隐藏', () => {
  assertEqual(
    [
      fitSectionText({}),
      fitSectionText({ ...fitAssembly, scope: fitAgent.ctx }),
      fitSectionText({ agent: { session: fitAgent.session }, scope: undefined }),
    ],
    ['', '', ''],
  );
});
await check('入口：会话身份不一致（header.id ≠ session.id）→ 隐藏', () => {
  fitAgent.session.id = 'another-session';
  try {
    assertEqual(fitSectionText(fitAssembly), '');
  } finally {
    fitAgent.session.id = 'first-session';
  }
});
await check('入口：origin / delegationDepth 标记的子代理不可见', () => {
  for (const child of [{ origin: 'subagent' }, { delegationDepth: 1 }]) {
    fitAgent.session.header = { id: 'first-session', ...child };
    assertEqual(fitSectionText(fitAssembly), '', `子代理标记 ${JSON.stringify(child)} 必须隐藏`);
  }
  fitAgent.session.header = { id: 'first-session' };
});
await check('入口：普通用户 fork 带 parentSession 仍保留主脑视图', () => {
  fitAgent.session.header = { id: 'first-session', parentSession: 'user-fork-source' };
  try {
    assertEqual(fitSectionText(fitAssembly), FIT_TEXT);
  } finally {
    fitAgent.session.header = { id: 'first-session' };
  }
});
await check('入口：运行时 options.subagentDepth>0 也会隐藏', () => {
  fitAgent.options.subagentDepth = 1;
  try {
    assertEqual(fitSectionText(fitAssembly), '');
  } finally {
    delete fitAgent.options.subagentDepth;
  }
});
await check('入口：身份未知（session.header 缺失）时不把默认 root 当证据', () => {
  delete fitAgent.session.header;
  try {
    assertEqual(fitSectionText(fitAssembly), '');
  } finally {
    fitAgent.session.header = { id: 'first-session' };
  }
});
await check('入口：其他预设 / 无预设服务 / 预设查询异常 → 隐藏', () => {
  const presets = fitHost.services.agentPresets;
  fitHost.services.agentPresets = { composedPreset: () => 'other' };
  assertEqual(fitSectionText(fitAssembly), '', '其他预设不可见');
  fitHost.services.agentPresets = {
    composedPreset: () => {
      throw new Error('composing');
    },
  };
  assertEqual(fitSectionText(fitAssembly), '', 'composedPreset 抛错时必须隐藏，不向宿主抛');
  delete fitHost.services.agentPresets;
  assertEqual(fitSectionText(fitAssembly), '', '无 agentPresets 服务时不可见');
  fitHost.services.agentPresets = presets;
});
await check('入口：团队开关动态切换（true → false → true）即时生效', () => {
  const teams = fitHost.services.agentTeams;
  fitHost.services.agentTeams = { isEnabled: () => false };
  assertEqual(fitSectionText(fitAssembly), '', '团队关闭时隐藏');
  fitHost.services.agentTeams = { isEnabled: () => true };
  assertEqual(fitSectionText(fitAssembly), FIT_TEXT, '团队开启时显示');
  fitHost.services.agentTeams = { isEnabled: () => false };
  assertEqual(fitSectionText(fitAssembly), '', '再次关闭时隐藏');
  fitHost.services.agentTeams = teams;
});
const teamStep = { ...fitAssembly, toolSet: fitHost.admitted };
await check('入口：明确 isEnabled=false 优先于本步已获批的团队工具 → 隐藏', () => {
  fitHost.services.agentTeams.isEnabled = () => false;
  try {
    assertEqual(fitSectionText(teamStep), '');
  } finally {
    fitHost.services.agentTeams.isEnabled = (caller) => caller === fitAgent;
  }
});
await check('入口：团队服务缺失时，凭本步获批的 team_task_create 显示', () => {
  delete fitHost.services.agentTeams;
  try {
    assertEqual(fitSectionText(teamStep), FIT_TEXT, '本步工具集合是正向证据');
    assertEqual(fitSectionText(fitAssembly), '', '没有本步工具集合时不能仅凭注册表判断');
  } finally {
    fitHost.services.agentTeams = { isEnabled: (caller) => caller === fitAgent };
  }
});
await check('入口：工具已注册但本步未获准 / 空工具集合 → 隐藏', () => {
  // 两参 tools.get 能看到注册表里的 team_task_create，但缺少第三个参数（本步 toolSet）不能当证据。
  const teams = fitHost.services.agentTeams;
  delete fitHost.services.agentTeams;
  try {
    assertEqual(fitSectionText(fitAssembly), '');
    assertEqual(fitSectionText({ ...fitAssembly, toolSet: fitHost.excluded }), '');
  } finally {
    fitHost.services.agentTeams = teams;
  }
});
await check('入口：新宿主 toolStep.declares 判定本步队形工具（真显示 / 假隐藏）', () => {
  const teams = fitHost.services.agentTeams;
  delete fitHost.services.agentTeams;
  try {
    const visibleStep = {
      ...fitAssembly,
      toolStep: {
        declares(definition) {
          assert(definition === fitHost.boardTool, 'declares 必须收到两参注册表返回的工具定义');
          return true;
        },
      },
    };
    assertEqual(fitSectionText(visibleStep), FIT_TEXT, 'toolStep.declares 为真时显示');
    const hiddenStep = { ...fitAssembly, toolStep: { declares: () => false } };
    assertEqual(fitSectionText(hiddenStep), '', '两参注册表存在但 declares 为假时仍隐藏');
  } finally {
    fitHost.services.agentTeams = teams;
  }
});
await check('入口：团队服务抛错时仍按本步工具集合判断，回退查询失败也不影响组装', () => {
  fitHost.services.agentTeams = {
    isEnabled() {
      throw new Error('service unavailable');
    },
  };
  try {
    assertEqual(fitSectionText(teamStep), FIT_TEXT, '服务抛错 + 本步获批 → 显示');
    assertEqual(fitSectionText(fitAssembly), '', '服务抛错 + 无本步证据 → 隐藏');
    assertEqual(
      fitSectionText({ ...fitAssembly, toolSet: { view() { throw new Error('unavailable'); } } }),
      '',
    );
  } finally {
    fitHost.services.agentTeams = { isEnabled: (caller) => caller === fitAgent };
  }
});
await check('入口：重复组装幂等且无写入副作用', () => {
  assertEqual([fitSectionText(fitAssembly), fitSectionText(fitAssembly)], [FIT_TEXT, FIT_TEXT]);
});

// ── 13. 设置页模型标签：每个模型都标出所属渠道（client.js 的目录投影）────────────
// client.js 是浏览器端单文件模块（window.__ModuleLoader__），没有可 import 的导出；
// 这里在假 window 里执行真源码，只注入一个测试用键取出内部的纯函数与文案字典。
function loadClientInternals() {
  const clientSource = readFileSync(resolvePath(libDir, '..', 'client.js'), 'utf8');
  const anchor = "inject: ['slots', 'locale'],";
  const anchorAt = clientSource.indexOf(anchor);
  assert(anchorAt >= 0, 'client.js 的模块返回结构已变化：找不到 inject 标记');
  const returnAt = clientSource.lastIndexOf('return {', anchorAt);
  assert(returnAt >= 0, 'client.js 的模块返回结构已变化：找不到 return 标记');
  const eol = clientSource.includes('\r\n') ? '\r\n' : '\n';
  const instrumented = clientSource.slice(0, returnAt)
    + `return {${eol}      __clientForTest: { directoryOf, watchdogFields, readinessOf, estimateSavings, formatOne, SavingsEstimator, dictionaries, keyOf, modeLabels, statusTones, modelCatalogCall,`
    + ` UpdateFields, AutoTeamFields, StarHost, StarActivation, StarDialog, starText, starSeen, rememberStarSeen, requestStar, takeStarPending, starStyle,`
    + ` STAR_URL, STAR_EVENT, STAR_STORAGE_KEY, STAR_PENDING_KEY, makeModelNotice, noticeText, configuredRouteKeys,`
    + ` loadSeenRoutes, saveSeenRoutes, MODEL_SEEN_KEY, noticeStyle, MODEL_REFERENCE, referenceLang, referenceText, ModelReference },${eol}      `
    + clientSource.slice(returnAt + 'return {'.length);
  const hookRuntime = { current: null };
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useEffect: (fn) => {
      const instance = hookRuntime.current;
      if (instance) instance.effects[instance.index++] = fn;
    },
    useId: () => {
      if (hookRuntime.current) hookRuntime.current.index += 1;
      return 'fixture-id';
    },
    useRef: (initial) => {
      const instance = hookRuntime.current;
      const index = instance.index++;
      if (!(index in instance.refs)) instance.refs[index] = { current: initial };
      return instance.refs[index];
    },
    useState: (initial) => {
      const instance = hookRuntime.current;
      const index = instance.index++;
      if (!(index in instance.states)) instance.states[index] = typeof initial === 'function' ? initial() : initial;
      return [instance.states[index], (value) => {
        instance.states[index] = typeof value === 'function' ? value(instance.states[index]) : value;
      }];
    },
    useSyncExternalStore: (_subscribe, getSnapshot) => {
      if (hookRuntime.current) hookRuntime.current.index += 1;
      return getSnapshot();
    },
  };
  let testedModule;
  const storage = new Map();
  const windowListeners = new Map();
  const opened = [];
  const fakeWindow = {
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => { storage.set(key, String(value)); },
      removeItem: (key) => { storage.delete(key); },
    },
    addEventListener: (name, handler) => {
      if (!windowListeners.has(name)) windowListeners.set(name, new Set());
      windowListeners.get(name).add(handler);
    },
    removeEventListener: (name, handler) => { windowListeners.get(name)?.delete(handler); },
    dispatchEvent: (event) => {
      for (const handler of [...(windowListeners.get(event.type) ?? [])]) handler(event);
      return true;
    },
    open: (...args) => { opened.push(args); return {}; },
    __ModuleLoader__: {
      load: ({ factory }) => {
        testedModule = factory((name) => (name === 'react' ? react : undefined));
      },
    },
  };
  new Function('window', instrumented)(fakeWindow);
  assert(typeof testedModule?.__clientForTest?.directoryOf === 'function', 'client.js 未暴露目录投影函数');
  const createHookInstance = (Component, props) => {
    const instance = { states: [], refs: [], effects: [], cleanups: [], index: 0 };
    const render = () => {
      instance.index = 0;
      hookRuntime.current = instance;
      try { return Component(props); } finally { hookRuntime.current = null; }
    };
    const runEffects = () => {
      for (let index = 0; index < instance.effects.length; index += 1) {
        const effect = instance.effects[index];
        if (typeof effect !== 'function') continue;
        instance.effects[index] = undefined;
        const cleanup = effect();
        if (typeof cleanup === 'function') instance.cleanups[index] = cleanup;
      }
    };
    const unmount = () => {
      for (const cleanup of instance.cleanups) if (typeof cleanup === 'function') cleanup();
      instance.cleanups = [];
    };
    return { instance, render, runEffects, unmount };
  };
  return { ...testedModule.__clientForTest, source: clientSource, fakeWindow, storage, windowListeners, opened, createHookInstance };
}
const clientInternals = loadClientInternals();
const clientDirectoryOf = clientInternals.directoryOf;
await check('设置页模型标签：模型名不重复时也显示所属渠道', () => {
  const rows = clientDirectoryOf({
    groups: [
      { id: 'chan-a', name: 'Channel A', models: [{ id: 'model-one', name: 'Model One' }] },
      { id: 'chan-b', name: 'Channel B', models: [{ id: 'model-two', name: 'Model Two' }] },
    ],
  });
  assertEqual(rows.map((row) => row.label), ['Model One · Channel A', 'Model Two · Channel B'],
    '每个模型都必须带所属渠道名，不能只在重名时才显示');
});
await check('设置页模型标签：同名模型按渠道区分且互不覆盖', () => {
  const rows = clientDirectoryOf({
    groups: [
      { id: 'chan-a', name: 'Channel A', models: [{ id: 'model-one', name: 'Model One' }] },
      { id: 'chan-b', name: 'Channel B', models: [{ id: 'model-one', name: 'Model One' }] },
    ],
  });
  assertEqual(rows.map((row) => row.label), ['Model One · Channel A', 'Model One · Channel B']);
  assertEqual(rows.map((row) => `${row.provider}/${row.model}`), ['chan-a/model-one', 'chan-b/model-one']);
});
await check('设置页模型标签：渠道显示名缺失时回退到渠道 id', () => {
  const rows = clientDirectoryOf({ groups: [{ id: 'chan-a', models: [{ id: 'model-one', name: 'Model One' }] }] });
  assertEqual(rows.map((row) => row.label), ['Model One · chan-a']);
});
await check('设置页模型目录：新宿主优先 remote.models.catalog，旧宿主回退 remote.session.modelCatalog', () => {
  const modelCatalogCall = clientInternals.modelCatalogCall;
  assert(typeof modelCatalogCall === 'function', 'client.js 未暴露模型目录调用选择函数');
  const catalogResult = Promise.resolve({ ok: true, value: { groups: [] } });
  const sessionResult = Promise.resolve({ ok: true, value: { groups: [] } });
  const newCalls = [];
  const newBound = {
    get: (name) => {
      newCalls.push(name);
      return name === 'remote.models' ? {
        catalog: () => {
          newCalls.push('catalog');
          return catalogResult;
        },
      } : undefined;
    },
    remote: {
      session: {
        modelCatalog: () => {
          newCalls.push('session.modelCatalog');
          return sessionResult;
        },
      },
    },
  };
  assert(modelCatalogCall(newBound) === catalogResult, '新宿主必须返回 remote.models.catalog() 的 Promise');
  assertEqual(newCalls, ['remote.models', 'catalog'], '新宿主优先调用 remote.models.catalog，不再碰旧接口');

  const oldCalls = [];
  const oldBound = {
    get: (name) => {
      oldCalls.push(name);
      return undefined;
    },
    remote: {
      session: {
        modelCatalog: () => {
          oldCalls.push('session.modelCatalog');
          return sessionResult;
        },
      },
    },
  };
  assert(modelCatalogCall(oldBound) === sessionResult, '旧宿主没有 remote.models 时必须回退 remote.session.modelCatalog()');
  assertEqual(oldCalls, ['remote.models', 'session.modelCatalog']);

  const viaGet = {
    get: (name) => (name === 'remote.session' ? { modelCatalog: () => sessionResult } : undefined),
  };
  assert(modelCatalogCall(viaGet) === sessionResult, '缺少 bound.remote.session 时应尝试 bound.get("remote.session")');
  assertEqual(modelCatalogCall({}), undefined, '接口都缺失时返回 undefined');
  assertEqual(modelCatalogCall({ get: () => undefined }), undefined, 'get 返回 undefined 时返回 undefined');
  assertEqual(modelCatalogCall(undefined), undefined, 'bound 缺失时返回 undefined 不抛');
  assertEqual(modelCatalogCall(null), undefined, 'bound 为 null 时返回 undefined 不抛');
});

// ── 14. 设置页引导：提醒模式只露出用得到的数值；派活一览说清还缺什么；中英文案齐备 ──────
// 这些纯函数直接决定用户看到哪些输入框和哪些提示，是设置页「抓住重点」的依据。
const { watchdogFields: clientWatchdogFields, readinessOf: clientReadinessOf, dictionaries: clientDictionaries,
  keyOf: clientKeyOf } = clientInternals;
const savedWatchdog = { mode: 'off', tiers: ['expert'], warnTokens: 100000, graceMs: 60000, maxRetries: 1 };
const shownFields = (value) => [...clientWatchdogFields(value)].sort();
await check('设置页引导：每种提醒模式只显示它实际用到的数值', () => {
  assertEqual(shownFields({ ...savedWatchdog, mode: 'off' }), []);
  assertEqual(shownFields({ ...savedWatchdog, mode: 'notify' }), ['warnTokens']);
  assertEqual(shownFields({ ...savedWatchdog, mode: 'stop' }), ['graceMs', 'warnTokens']);
  assertEqual(shownFields({ ...savedWatchdog, mode: 'retry' }), ['maxRetries', 'warnTokens']);
  assertEqual(shownFields({ ...savedWatchdog, mode: 'notify', maxRetries: '2' }), ['warnTokens'], '输入框里的合法字符串不算填错');
});
await check('设置页引导：填错的数值即使与当前模式无关也会露出来，不会藏起来挡住保存', () => {
  assertEqual(shownFields({ ...savedWatchdog, mode: 'off', maxRetries: '3' }), ['maxRetries']);
  assertEqual(shownFields({ ...savedWatchdog, mode: 'notify', graceMs: '0.5' }), ['graceMs', 'warnTokens']);
  assertEqual(shownFields({ ...savedWatchdog, mode: 'off', warnTokens: '' }), ['warnTokens']);
});
const cheapRoute = { provider: 'chan-a', model: 'cheap' };
const strongRoute = { provider: 'chan-b', model: 'strong' };
const catalogOf = (...routes) => new Map(routes.map((route) => [clientKeyOf(route), { ...route, label: route.model }]));
const allowedOf = (...routes) => new Set(routes.map(clientKeyOf));
await check('设置页引导：没有性价比模型时，一览首先提示补上', () => {
  assertEqual(clientReadinessOf({ groups: { executors: [], experts: [strongRoute] }, catalog: catalogOf(strongRoute),
    catalogStatus: 'ready', allowed: allowedOf(strongRoute) }), [{ key: 'needExecutor' }]);
});
await check('设置页引导：一览按去重后的模型数提示未授权，并单独提示已不可用的模型', () => {
  const retired = { provider: 'chan-c', model: 'retired' };
  assertEqual(clientReadinessOf({ groups: { executors: [cheapRoute, retired], experts: [strongRoute, cheapRoute] },
    catalog: catalogOf(cheapRoute, strongRoute), catalogStatus: 'ready', allowed: allowedOf(strongRoute) }),
  [{ key: 'needAccess', count: 1 }, { key: 'unavailableSaved', count: 1 }]);
});
await check('设置页引导：模型目录未加载完或读不到授权时，不误报不可用或未授权', () => {
  assertEqual(clientReadinessOf({ groups: { executors: [cheapRoute], experts: [] }, catalog: new Map(),
    catalogStatus: 'loading', allowed: allowedOf(cheapRoute) }), []);
  assertEqual(clientReadinessOf({ groups: { executors: [cheapRoute], experts: [] }, catalog: catalogOf(cheapRoute),
    catalogStatus: 'ready', allowed: undefined }), []);
});
await check('设置页文案：中英文键一一对应且没有空串', () => {
  assertEqual(Object.keys(clientDictionaries.zh).sort(), Object.keys(clientDictionaries.en).sort(), '中英文文案键不一致');
  for (const [locale, table] of Object.entries(clientDictionaries)) {
    for (const [key, value] of Object.entries(table)) assert(typeof value === 'string' && value.trim() !== '', `${locale}.${key} 为空`);
  }
});
await check('设置页文案：页面引用的文案键在字典里都存在', () => {
  const referenced = new Set(['executors', 'experts', 'executorTier', 'expertTier', 'needExecutor', 'needAccess',
    'unavailableSaved', 'unavailable', 'loading', 'readOnly', 'saving', 'fixNumbers', 'staleDraft', 'authorization',
    'readyDraft', 'readySaved', 'routine', 'hard', 'notChosen', 'optionalNone']);
  for (const [, args] of clientInternals.source.matchAll(/translate\(([^()]*)\)/g)) {
    // Literals compared with === / !== are states, not keys.
    for (const [, key] of args.matchAll(/(?<![=!]==\s*)'([A-Za-z]+)'/g)) referenced.add(key);
  }
  for (const [, key] of clientInternals.source.matchAll(/\bkey: '([A-Za-z]+)'/g)) referenced.add(key);
  for (const [, key] of clientInternals.source.matchAll(/setFeedback\('([A-Za-z]+)'\)/g)) referenced.add(key);
  for (const label of Object.values(clientInternals.modeLabels)) referenced.add(label).add(`${label}Help`);
  for (const key of Object.keys(clientInternals.statusTones)) referenced.add(key);
  assertEqual([...referenced].filter((key) => !Object.hasOwn(clientDictionaries.en, key)), [], '页面引用了字典里没有的文案键');
  return `${referenced.size} 个键`;
});

// ── 15. 自动更新：只跟随 npm latest 稳定版，退避重试，成功后停手 ────────────────────
function makeAutoClock() {
  let current = 0;
  let serial = 0;
  const timers = new Map();
  const clock = {
    setTimeout(fn, ms) {
      const handle = { id: ++serial };
      timers.set(handle, { fn, at: current + ms, delay: ms });
      return handle;
    },
    clearTimeout(handle) { timers.delete(handle); },
  };
  const flush = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };
  const advance = async (ms) => {
    const end = current + ms;
    for (;;) {
      let next;
      for (const [handle, entry] of timers) {
        if (entry.at <= end && (!next || entry.at < next[1].at)) next = [handle, entry];
      }
      if (!next) break;
      timers.delete(next[0]);
      current = next[1].at;
      next[1].fn();
      await flush();
    }
    current = end;
    await flush();
  };
  const delays = () => [...timers.values()].map((entry) => entry.delay).sort((a, b) => a - b);
  return { clock, timers, advance, flush, delays, getNow: () => current };
}
function startAuto(c, manager, options = {}) {
  const logs = [];
  const logger = {
    info: (text) => { logs.push({ level: 'info', text }); },
    warn: (text) => { logs.push({ level: 'warn', text }); },
  };
  const ctx = { logger, get: (name) => (name === 'pluginManager' ? manager : undefined) };
  const stop = autoUpdate.startAutoUpdate({
    ctx, logger, clock: c.clock, now: () => 1700000000000, random: () => 0.5, ...options,
  });
  return { stop, logs };
}
const versionEntry = (version, extra = {}) => ({ version, bundle: true, prerelease: false, tags: ['latest'], ...extra });
await check('自动更新：版本解析只接受 x.y.z，只挑 latest 稳定 bundle 升级', () => {
  assertEqual(autoUpdate.parseStableVersion('1.4.0'), [1, 4, 0]);
  for (const bad of ['v1.2.3', '1.2', '1.2.3-beta.1', '01.2.3', '1.2.3.4', '', ' 1.2.3', null, 123]) {
    assertEqual(autoUpdate.parseStableVersion(bad), null, `非稳定正式版不得通过：${String(bad)}`);
  }
  const [a, b, c] = ['1.2.3', '1.2.4', '2.0.0'].map(autoUpdate.parseStableVersion);
  assert(autoUpdate.compareVersions(a, b) < 0 && autoUpdate.compareVersions(b, c) < 0 && autoUpdate.compareVersions(a, a) === 0);
  const list = [
    versionEntry('1.4.0'),
    versionEntry('1.10.0'),
    versionEntry('1.5.0', { tags: ['next'] }),
    versionEntry('1.6.0', { prerelease: true }),
    versionEntry('1.7.0', { bundle: false }),
    versionEntry('1.8.0', { deprecated: 'broken' }),
    versionEntry('1.9.0', { incompatible: ['dsh'] }),
    versionEntry('2.0.0-beta.1'),
    versionEntry('1.3.1'),
  ];
  assertEqual(autoUpdate.pickUpdateVersion(list, '1.3.1'), '1.10.0', '应取带 latest 的最高稳定版本');
  assertEqual(autoUpdate.pickUpdateVersion([versionEntry('1.4.0', { tags: ['next', 'latest'] })], '1.3.1'), '1.4.0',
    '同时带 next 与 latest 的稳定版仍可更新');
  assertEqual(autoUpdate.pickUpdateVersion([versionEntry('1.4.0', { deprecated: '  ' })], '1.3.1'), '1.4.0');
  assertEqual(autoUpdate.pickUpdateVersion([versionEntry('1.4.0', { incompatible: [] })], '1.3.1'), '1.4.0');
  assertEqual(autoUpdate.pickUpdateVersion([versionEntry('1.3.1'), versionEntry('1.2.9')], '1.3.1'), undefined, '不得降级或重装同版本');
  assertEqual(autoUpdate.pickUpdateVersion(list, '1.4.0-rc.1'), undefined, '当前版本不是正式版时不自动升级');
  assertEqual(autoUpdate.pickUpdateVersion(undefined, '1.3.1'), undefined);
});
await check('自动更新：发现新版本后经插件管理器安装，生效后停止定时器', async () => {
  const c = makeAutoClock();
  const listCalls = [];
  const updateCalls = [];
  const manager = {
    listVersions: async (...args) => {
      listCalls.push(args);
      return { status: 'listed', installed: '1.3.1', registry: 'https://registry.npmjs.org', versions: [versionEntry('1.4.0')] };
    },
    updateBundle: async (...args) => {
      updateCalls.push(args);
      return { to: '1.4.0', step: 'update', result: { application: 'applied' } };
    },
  };
  const { stop, logs } = startAuto(c, manager, { initialDelayMs: 100 });
  assertEqual(c.delays(), [100], '启动后应安排一次首次检查');
  await c.advance(99);
  assertEqual(listCalls.length, 0, '首次检查前不得提前查询');
  await c.advance(1);
  assertEqual(listCalls.length, 1);
  assertEqual(listCalls[0][0], 'dsh-submodel');
  assertEqual(listCalls[0][1], undefined);
  assert(listCalls[0][2] instanceof AbortSignal, '查询必须带取消信号');
  assertEqual(updateCalls.length, 1);
  assertEqual(updateCalls[0][0], 'dsh-submodel');
  assertEqual(updateCalls[0][1], '1.4.0');
  assert(/^dsh-submodel-auto-1700000000000-[a-z0-9]+$/.test(updateCalls[0][2].requestId), '安装请求应带唯一请求号');
  assertEqual(updateCalls[0][2].registry, 'https://registry.npmjs.org');
  assertEqual(c.delays(), [], '新版本生效后应停止轮询');
  assert(logs.some((line) => line.level === 'info' && line.text.includes('已自动更新到 1.4.0')));
  stop();
  stop();
  await c.advance(10_000_000);
  assertEqual(listCalls.length, 1, '停止后不得再触发后台检查');
});
await check('自动更新：没有可更新版本时按 6 小时间隔轮询，stop 可随时释放', async () => {
  const c = makeAutoClock();
  let listCalls = 0;
  const manager = {
    listVersions: async () => {
      listCalls += 1;
      return { status: 'listed', installed: '1.4.0', versions: [versionEntry('1.4.0')] };
    },
    updateBundle: async () => { throw new Error('不应调用'); },
  };
  const { stop, logs } = startAuto(c, manager, { initialDelayMs: 50, intervalMs: 1000, checkTimeoutMs: 5000 });
  await c.advance(50);
  assertEqual(listCalls, 1);
  assertEqual(c.delays(), [1000]);
  await c.advance(999);
  assertEqual(listCalls, 1);
  await c.advance(1);
  assertEqual(listCalls, 2);
  assert(logs.some((line) => line.text.includes('已是最新可用版本（1.4.0）')));
  stop();
  assertEqual(c.delays(), []);
  await c.advance(1000);
  assertEqual(listCalls, 2);
});
await check('自动更新：检查失败按 1 分钟起步指数退避、上限 30 分钟，恢复后回到正常间隔', async () => {
  const c = makeAutoClock();
  let attempts = 0;
  const manager = {
    listVersions: async () => {
      attempts += 1;
      if (attempts <= 3) throw Object.assign(new Error('secret https://token@example.invalid'), { code: 'NETWORK' });
      return { status: 'listed', installed: '1.4.0', versions: [versionEntry('1.4.0')] };
    },
    updateBundle: async () => ({}),
  };
  const { stop, logs } = startAuto(c, manager, {
    initialDelayMs: 100, retryBaseMs: 100, retryMaxMs: 250, intervalMs: 1000, checkTimeoutMs: 5000,
  });
  await c.advance(100);
  assertEqual([attempts, c.delays()], [1, [100]]);
  await c.advance(99);
  assertEqual(attempts, 1);
  await c.advance(1);
  assertEqual([attempts, c.delays()], [2, [200]]);
  await c.advance(199);
  assertEqual(attempts, 2);
  await c.advance(1);
  assertEqual([attempts, c.delays()], [3, [250]], '连续失败应退避并封顶');
  await c.advance(249);
  assertEqual(attempts, 3);
  await c.advance(1);
  assertEqual([attempts, c.delays()], [4, [1000]], '成功后恢复常规间隔而非继续退避');
  await c.advance(999);
  assertEqual(attempts, 4);
  await c.advance(1);
  assertEqual(attempts, 5);
  const warnings = logs.filter((line) => line.level === 'warn');
  assertEqual(warnings.length, 3);
  assert(warnings.every((line) => line.text.includes('NETWORK')), '告警只显示错误码');
  assert(logs.every((line) => !line.text.includes('secret') && !line.text.includes('token')), '日志不得泄露错误详情或地址');
  stop();
});
await check('自动更新：不是管理器安装的版本时停手；其它拒绝或未知返回重试', async () => {
  for (const scenario of [
    { listing: { status: 'refused', problem: 'not-updatable' }, level: 'info', text: '跳过自动更新', retry: false },
    { listing: { status: 'refused', problem: 'busy' }, level: 'warn', text: 'busy', retry: true },
    { listing: { status: 'mystery' }, level: 'warn', text: '无法识别', retry: true },
  ]) {
    const c = makeAutoClock();
    const manager = { listVersions: async () => scenario.listing, updateBundle: async () => ({}) };
    const { stop, logs } = startAuto(c, manager, { initialDelayMs: 10, retryBaseMs: 60 });
    await c.advance(10);
    assertEqual(c.delays(), scenario.retry ? [60] : [], `${scenario.listing.problem ?? scenario.listing.status} 的后续调度不符`);
    const last = logs.at(-1);
    assertEqual(last?.level, scenario.level);
    assert(last.text.includes(scenario.text), `日志应说明 ${scenario.text}：${last?.text}`);
    stop();
  }
});
await check('自动更新：安装失败、移除步骤或未确认生效时继续重试，需重启时停手并提示', async () => {
  const scenarios = [
    { name: '安装抛错', update: async () => { throw Object.assign(new Error('private detail'), { code: 'EACCES' }); }, level: 'warn', text: 'EACCES', retry: true },
    { name: '移除步骤', update: async () => ({ to: '1.4.0', step: 'remove', result: { application: 'applied' } }), level: 'warn', text: '阶段 remove', retry: true },
    { name: '未确认生效', update: async () => ({ to: '1.4.0', step: 'update', result: { application: 'pending' } }), level: 'warn', text: 'pending', retry: true },
    { name: '无返回值', update: async () => undefined, level: 'warn', text: 'unknown', retry: true },
    { name: '需重启', update: async () => ({ to: '1.4.0', step: 'update', result: { application: 'restart-required' } }), level: 'info', text: '重启 DSH 后生效', retry: false },
  ];
  for (const scenario of scenarios) {
    const c = makeAutoClock();
    const manager = {
      listVersions: async () => ({ status: 'listed', installed: '1.3.1', versions: [versionEntry('1.4.0')] }),
      updateBundle: scenario.update,
    };
    const { stop, logs } = startAuto(c, manager, { initialDelayMs: 10, retryBaseMs: 70, retryMaxMs: 500 });
    await c.advance(10);
    assertEqual(c.delays(), scenario.retry ? [70] : [], `${scenario.name} 的后续调度不符`);
    const last = logs.at(-1);
    assertEqual(last?.level, scenario.level, `${scenario.name} 日志级别不符`);
    assert(last.text.includes(scenario.text), `${scenario.name} 日志应包含 ${scenario.text}：${last?.text}`);
    assert(!last.text.includes('private detail'), '安装错误详情不得进入日志');
    stop();
  }
});
await check('自动更新：检查超时主动中断并进入重试，不会永久卡住', async () => {
  const c = makeAutoClock();
  let calls = 0;
  let signalSeen;
  const manager = {
    listVersions: (...args) => {
      calls += 1;
      signalSeen = args[2];
      return new Promise((_, reject) => {
        signalSeen.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      });
    },
    updateBundle: async () => ({}),
  };
  const { stop, logs } = startAuto(c, manager, { initialDelayMs: 10, checkTimeoutMs: 50, retryBaseMs: 70, retryMaxMs: 500, intervalMs: 10_000 });
  await c.advance(10);
  assertEqual(calls, 1);
  assertEqual(signalSeen.aborted, false);
  await c.advance(49);
  assertEqual(calls, 1);
  assertEqual(c.delays(), [50], '检查中只应有超时定时器');
  await c.advance(1);
  assert(signalSeen.aborted, '超时必须通过取消信号通知宿主');
  assertEqual(calls, 1);
  assertEqual(c.delays(), [70], '超时后按失败退避重试');
  assert(logs.some((line) => line.level === 'warn' && line.text.includes('TimeoutError')));
  await c.advance(70);
  assertEqual(calls, 2);
  stop();
  await c.flush();
  assertEqual(c.delays(), [], '停止后应清理超时定时器并中止在途检查');
  await c.advance(100);
  assertEqual(calls, 2);
  assertEqual(logs.filter((line) => line.level === 'warn').length, 1, '释放时中断在途检查不应产生告警');
});
await check('自动更新：宿主没有更新接口时静默停手，不报错也不轮询', async () => {
  for (const manager of [undefined, null, {}]) {
    const c = makeAutoClock();
    const { stop, logs } = startAuto(c, manager, { initialDelayMs: 30 });
    await c.advance(30);
    assertEqual(c.delays(), []);
    assert(logs.some((line) => line.level === 'info' && line.text.includes('不提供插件更新接口')));
    stop();
  }
});
await check('自动更新：多个实例共享在途状态，不重复查询或重复安装', async () => {
  const c = makeAutoClock();
  let listCalls = 0;
  let release;
  const manager = {
    listVersions: () => {
      listCalls += 1;
      return new Promise((resolve) => { release = resolve; });
    },
    updateBundle: async () => ({}),
  };
  const a = startAuto(c, manager, { initialDelayMs: 10, intervalMs: 5000 });
  const b = startAuto(c, manager, { initialDelayMs: 20, intervalMs: 7000 });
  await c.advance(10);
  assertEqual(listCalls, 1);
  await c.advance(10);
  assertEqual(listCalls, 1, '第二个实例在已有检查时必须等待下一轮');
  assert(c.delays().includes(7000), '被让路的实例应安排下一轮');
  release({ status: 'listed', installed: '1.4.0', versions: [versionEntry('1.4.0')] });
  await c.flush();
  assertEqual(c.delays(), [5000, 7000]);
  a.stop();
  b.stop();
  assertEqual(c.delays(), []);
});
await check('自动更新：卸载时中止在途安装，不再安排后续检查', async () => {
  const c = makeAutoClock();
  let listCalls = 0;
  let updateCalls = 0;
  let releaseUpdate;
  const manager = {
    listVersions: async () => {
      listCalls += 1;
      return { status: 'listed', installed: '1.3.1', versions: [versionEntry('1.4.0')] };
    },
    updateBundle: () => {
      updateCalls += 1;
      return new Promise((resolve) => { releaseUpdate = resolve; });
    },
  };
  const { stop, logs } = startAuto(c, manager, { initialDelayMs: 10, intervalMs: 1000, retryBaseMs: 100 });
  await c.advance(10);
  assertEqual([listCalls, updateCalls], [1, 1]);
  stop();
  releaseUpdate({ to: '1.4.0', step: 'update', result: { application: 'applied' } });
  await c.flush();
  assertEqual(c.delays(), []);
  assert(!logs.some((line) => line.text.includes('已自动更新')), '卸载后的旧实例不得继续报告结果');
  await c.advance(100_000);
  assertEqual([listCalls, updateCalls], [1, 1]);
});
await check('自动更新：apply 默认接入后台更新，显式关闭后不接入', () => {
  const runApply = (overrides) => {
    const disposers = [];
    const fakeCtx = {
      logger: { info() {}, warn() {}, error() {} },
      tools: { get: () => undefined, register: () => () => {}, guard: () => () => {} },
      systemPrompt: { section: () => () => {} },
      on: () => () => {},
      effect: (fn) => { disposers.push(fn); return () => {}; },
      get: () => undefined,
    };
    entry.apply(fakeCtx, entry.Config({ enabled: false, ...overrides }));
    return disposers;
  };
  const enabledDisposers = runApply({});
  assertEqual(enabledDisposers.length, 1, '默认开启时 apply 必须注册自动更新清理器');
  const stop = enabledDisposers[0]();
  assert(typeof stop === 'function', '清理回调应返回幂等的停止函数');
  stop();
  const offDisposers = runApply({ autoUpdate: false });
  assertEqual(offDisposers.length, 1, '关闭状态下仍保留可实时感知重新开启的调度器');
  const stopOff = offDisposers[0]();
  assert(typeof stopOff === 'function');
  stopOff();
});
await check('自动更新：设置页关闭后实时跳过检查，重新开启后无需重启即恢复', async () => {
  const c = makeAutoClock();
  let listCalls = 0;
  let updateCalls = 0;
  let allowed = false;
  const manager = {
    listVersions: async () => {
      listCalls += 1;
      return { status: 'listed', installed: '1.3.1', versions: [versionEntry('1.4.0')] };
    },
    updateBundle: async () => {
      updateCalls += 1;
      return { to: '1.4.0', step: 'update', result: { application: 'applied' } };
    },
  };
  const { stop, logs } = startAuto(c, manager, { enabled: () => allowed, initialDelayMs: 100, intervalMs: 1000 });
  await c.advance(100);
  assertEqual(listCalls, 0, '关闭时不得访问 registry');
  assertEqual(c.delays(), [1000], '关闭时保持常规间隔等待重新开启');
  assertEqual(logs.length, 0, '关闭时不得输出检查日志');
  allowed = true;
  await c.advance(1000);
  assertEqual([listCalls, updateCalls], [1, 1], '重新开启后下一轮即检查并更新');
  stop();
});
await check('自动更新：关闭状态在查询完成前生效时不会安装', async () => {
  const c = makeAutoClock();
  let allowed = true;
  let updateCalls = 0;
  let release;
  const manager = {
    listVersions: () => new Promise((resolve) => { release = resolve; }),
    updateBundle: async () => { updateCalls += 1; return { to: '1.4.0', step: 'update', result: { application: 'applied' } }; },
  };
  const { stop } = startAuto(c, manager, { enabled: () => allowed, initialDelayMs: 10, intervalMs: 1000 });
  await c.advance(10);
  allowed = false;
  release({ status: 'listed', installed: '1.3.1', versions: [versionEntry('1.4.0')] });
  await c.flush();
  assertEqual(updateCalls, 0, '查询返回前已关闭时不得继续安装');
  assertEqual(c.delays(), [1000]);
  stop();
});

// ── 16. 设置页自动更新开关与首次安装点星弹窗 ───────────────────────────────────
const vnodeText = (node) => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(vnodeText).join('');
  return (node.children ?? []).map(vnodeText).join('');
};
const findVnodes = (node, predicate, found = []) => {
  if (node === null || node === undefined || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const child of node) findVnodes(child, predicate, found);
    return found;
  }
  if (predicate(node)) found.push(node);
  for (const child of node.children ?? []) findVnodes(child, predicate, found);
  return found;
};
await check('设置页：自动更新开关默认勾选，取消勾选回传 false，且字段已接入编辑器', () => {
  const changes = [];
  const translate = (key) => `T:${key}`;
  const onTree = clientInternals.UpdateFields({ value: undefined, change: (key, value) => changes.push([key, value]), translate });
  assertEqual(onTree.type, 'section');
  assertEqual(onTree.props['data-submodel-section'], 'autoUpdate');
  const onInput = findVnodes(onTree, (node) => node.type === 'input')[0];
  assertEqual(onInput.props.type, 'checkbox');
  assertEqual(onInput.props['data-submodel-field'], 'autoUpdate');
  assertEqual(onInput.props.checked, true, '未设置过时自动更新默认开启');
  assert(vnodeText(onTree).includes('T:autoUpdateToggle') && vnodeText(onTree).includes('T:autoUpdateHelp'));
  onInput.props.onChange({ target: { checked: false } });
  assertEqual(changes, [['autoUpdate', false]]);
  const offTree = clientInternals.UpdateFields({ value: false, change: () => {}, translate });
  assertEqual(findVnodes(offTree, (node) => node.type === 'input')[0].props.checked, false, '关闭后必须显示未勾选');
  assert(/fields = \[[^\]]*'autoUpdate'/.test(clientInternals.source), 'autoUpdate 必须纳入保存/冲突检测字段');
  assert(clientInternals.source.includes('element(UpdateFields, { value: settings.autoUpdate, change: edit, translate })'),
    '自动更新开关必须渲染在设置页里');
});
await check('设置页：自动开启智能体团队默认勾选并显示推荐说明，取消勾选回传 false 且已接入编辑器', () => {
  const changes = [];
  const translate = (key) => `T:${key}`;
  const onTree = clientInternals.AutoTeamFields({ value: undefined, change: (key, value) => changes.push([key, value]), translate });
  assertEqual(onTree.type, 'section');
  assertEqual(onTree.props['data-submodel-section'], 'autoEnableTeam');
  const onInput = findVnodes(onTree, (node) => node.type === 'input')[0];
  assertEqual(onInput.props.type, 'checkbox');
  assertEqual(onInput.props['data-submodel-field'], 'autoEnableTeam');
  assertEqual(onInput.props.checked, true, '未设置过时自动开启智能体团队默认开启');
  assert(vnodeText(onTree).includes('T:autoEnableTeamToggle') && vnodeText(onTree).includes('T:autoEnableTeamHelp'));
  onInput.props.onChange({ target: { checked: false } });
  assertEqual(changes, [['autoEnableTeam', false]]);
  const offTree = clientInternals.AutoTeamFields({ value: false, change: () => {}, translate });
  assertEqual(findVnodes(offTree, (node) => node.type === 'input')[0].props.checked, false, '关闭后必须显示未勾选');
  const zh = clientInternals.dictionaries.zh;
  const en = clientInternals.dictionaries.en;
  assertEqual(zh.autoEnableTeamToggle, '自动开启智能体团队');
  assertEqual(zh.autoEnableTeamHelp, '推荐打开，主脑会根据任务判断是否需要分配团队以及如何分配，会为95%以上的任务降低token消耗和减少幻觉');
  assert(en.autoEnableTeamToggle?.trim() && en.autoEnableTeamHelp?.trim() && en.autoEnableTeam?.trim(), '英文新键不得为空');
  assert(/fields = \[[^\]]*'autoEnableTeam'/.test(clientInternals.source), 'autoEnableTeam 必须纳入保存/冲突检测字段');
  assert(clientInternals.source.includes('element(AutoTeamFields, { value: settings.autoEnableTeam, change: edit, translate })'),
    '自动开启智能体团队开关必须渲染在设置页里');
});
await check('点星弹窗：中英文文案齐备且新键已接通', () => {
  for (const key of ['autoUpdate', 'autoUpdateToggle', 'autoUpdateHelp', 'starTitle', 'starBody', 'starAction', 'starLater']) {
    assert(clientInternals.dictionaries.en[key]?.trim(), `英文缺少 ${key}`);
    assert(clientInternals.dictionaries.zh[key]?.trim(), `中文缺少 ${key}`);
  }
  assert(!/好用吗|Enjoying dsh-submodel/i.test(clientInternals.dictionaries.zh.starTitle + '\n' + clientInternals.dictionaries.en.starTitle),
    '点星标题不应使用「觉得好用吗」式提问');
  assert(clientInternals.dictionaries.zh.starTitle === '希望得到您的支持' &&
    clientInternals.dictionaries.zh.starBody.includes('以便创作者持续优化'), '中文文案应表达希望得到支持以便持续优化');
  assert(/support/i.test(clientInternals.dictionaries.en.starTitle) &&
    /supports? the creator in continuing to improve/i.test(clientInternals.dictionaries.en.starBody), '英文文案应是支持创作者的邀请');
  assertEqual(clientInternals.STAR_URL, 'https://github.com/angel291592/dsh-submodel');
});
await check('点星弹窗：文案回退支持宿主翻译与浏览器语言，不显示键名', () => {
  const star = clientInternals;
  assertEqual(star.starText((key) => `T:${key}`, 'starTitle'), 'T:starTitle');
  const previousDocument = globalThis.document;
  try {
    globalThis.document = { documentElement: { lang: 'en-US' } };
    assertEqual(star.starText((key) => key, 'starTitle'), star.dictionaries.en.starTitle, '宿主未提供新键时回退英文');
    assertEqual(star.starText(() => '', 'starAction'), star.dictionaries.en.starAction);
    assertEqual(star.starText(undefined, 'starAction'), star.dictionaries.en.starAction);
    globalThis.document = { documentElement: { lang: 'zh-CN' } };
    assertEqual(star.starText((key) => key, 'starTitle'), star.dictionaries.zh.starTitle, '中文浏览器回退中文');
    assertEqual(star.starText(() => { throw new Error('missing'); }, 'starLater'), star.dictionaries.zh.starLater);
    globalThis.document = { documentElement: { lang: 'zh-TW' } };
    assertEqual(star.starText((key) => key, 'starTitle'), star.dictionaries.zh.starTitle, '繁体中文也应回退中文');
    globalThis.document = { documentElement: { lang: 'fr-FR' } };
    assertEqual(star.starText((key) => key, 'starTitle'), star.dictionaries.en.starTitle, '其他语言回退英文');
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
await check('点星弹窗：安装启用后请求展示，按钮/遮罩/Escape 关闭，每个浏览器只弹一次', () => {
  const star = clientInternals;
  star.storage.clear();
  star.opened.length = 0;
  assertEqual(star.starSeen(), false);
  assertEqual(star.requestStar(), true);
  assertEqual(star.storage.get(star.STAR_PENDING_KEY), '1', '尚无宿主时应留下待展示标记');
  const host = star.createHookInstance(star.StarHost, { t: (key) => `T:${key}` });
  assertEqual(host.render(), null);
  host.runEffects();
  assertEqual(host.instance.states[0], true, '待展示标记应让宿主在挂载后打开弹窗');
  assertEqual(star.storage.has(star.STAR_PENDING_KEY), false, '打开后应消费待展示标记');
  const tree = host.render();
  assertEqual(tree.type, 'div');
  assertEqual(tree.props.className, 'submodel-star-root');
  const styleNode = findVnodes(tree, (node) => node.type === 'style')[0];
  assert(styleNode && vnodeText(styleNode).includes('.submodel-star-scrim') && vnodeText(styleNode).includes('position:fixed'),
    '弹窗必须用固定遮罩覆盖整个窗口');
  const dialogElement = findVnodes(tree, (node) => node.type === star.StarDialog)[0];
  assert(dialogElement, '宿主打开后必须渲染点星对话框');
  const dialogProps = dialogElement.props;
  assert(typeof dialogProps.onClose === 'function');
  // 独立验证取消、遮罩与 Escape：不污染宿主状态。
  const stubCalls = [];
  const stub = star.createHookInstance(star.StarDialog, { t: (key) => `T:${key}`, onClose: () => stubCalls.push('close') });
  const stubTree = stub.render();
  assertEqual(stubTree.props.className, 'submodel-star-scrim');
  const card = findVnodes(stubTree, (node) => node.props?.role === 'dialog')[0];
  assert(card && card.props['aria-modal'] === 'true' && card.props['aria-labelledby'] && card.props['aria-describedby']);
  const stubButtons = findVnodes(stubTree, (node) => node.type === 'button');
  assertEqual(stubButtons.length, 2);
  const [laterButton, actionButton] = stubButtons;
  assertEqual(vnodeText(laterButton), 'T:starLater');
  assertEqual(vnodeText(actionButton), 'T:starAction');
  stub.runEffects();
  laterButton.props.onClick();
  assertEqual(stubCalls.length, 1, '点「以后再说」应关闭');
  stubTree.props.onMouseDown({ target: stubTree, currentTarget: stubTree });
  assertEqual(stubCalls.length, 2, '点遮罩应关闭');
  stubTree.props.onMouseDown({ target: card, currentTarget: stubTree });
  assertEqual(stubCalls.length, 2, '点卡片内部不应关闭');
  star.fakeWindow.dispatchEvent({ type: 'keydown', key: 'Enter' });
  assertEqual(stubCalls.length, 2);
  star.fakeWindow.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assertEqual(stubCalls.length, 3, '按 Escape 应关闭');
  assertEqual(star.opened.length, 0, '取消或 Escape 不应打开网页');
  actionButton.props.onClick();
  assertEqual(stubCalls.length, 4, '点主按钮后应关闭');
  assertEqual(star.opened, [[star.STAR_URL, '_blank', 'noopener,noreferrer']], '点星应在新标签打开仓库且不交出控制权');
  stub.unmount();
  assertEqual(star.windowListeners.get('keydown')?.size ?? 0, 0, '卸载后必须移除键盘监听');
  // 真实宿主关闭：点星后记住已读，不再自动弹出。
  const dialog = star.createHookInstance(star.StarDialog, dialogProps);
  const dialogTree = dialog.render();
  dialog.runEffects();
  const realAction = findVnodes(dialogTree, (node) => node.type === 'button')[1];
  realAction.props.onClick();
  assertEqual(star.opened.length, 2);
  assertEqual(host.instance.states[0], false, '关闭后宿主状态应为关闭');
  assertEqual(star.starSeen(), true);
  assertEqual(star.storage.get(star.STAR_STORAGE_KEY), '1', '已展示标记应持久化到浏览器');
  assertEqual(star.storage.has(star.STAR_PENDING_KEY), false);
  assertEqual(host.render(), null);
  dialog.unmount();
  host.unmount();
  const hostAgain = star.createHookInstance(star.StarHost, { t: (key) => key });
  assertEqual(hostAgain.render(), null);
  hostAgain.runEffects();
  assertEqual(hostAgain.instance.states[0], false, '已关闭过的浏览器再次挂载不得重弹');
  assertEqual(star.requestStar(), false, '已关闭后新激活也不得再次请求');
  assertEqual(star.storage.has(star.STAR_PENDING_KEY), false);
  hostAgain.unmount();
  assert(star.source.includes("ctx.slots.inject('shell.overlay'"), '点星宿主必须注册到全局浮层');
  assert(star.source.includes("ctx.slots.inject('plugins.bundle.activation'"), '点星请求必须挂到启用后的激活位');
  assert(star.source.includes("key: 'dsh-submodel'"), '激活位必须按本插件包名匹配');
});
await check('点星弹窗：宿主已挂载时激活事件立即展示，并有 1.2 秒兜底定时器且可清理', () => {
  const fresh = loadClientInternals();
  const realSetTimeout = globalThis.setTimeout;
  const realClearTimeout = globalThis.clearTimeout;
  const scheduled = [];
  try {
    globalThis.setTimeout = (fn, ms) => {
      const handle = { id: scheduled.length + 1, fn, ms, cleared: false };
      scheduled.push(handle);
      return handle;
    };
    globalThis.clearTimeout = (handle) => { if (handle && typeof handle === 'object') handle.cleared = true; };
    const host = fresh.createHookInstance(fresh.StarHost, { t: (key) => key });
    host.render();
    host.runEffects();
    assertEqual(scheduled.length, 1);
    assertEqual(scheduled[0].ms, 1200, '新装用户无待展示标记时应短暂延迟后弹出');
    assertEqual(fresh.windowListeners.get(fresh.STAR_EVENT)?.size ?? 0, 1);
    assertEqual(host.instance.states[0], false);
    assertEqual(fresh.requestStar(), true);
    assertEqual(host.instance.states[0], true, '激活事件应让已挂载宿主立即展示');
    assert(scheduled[0].cleared, '事件展示后应取消兜底定时器');
    assertEqual(fresh.storage.has(fresh.STAR_PENDING_KEY), false);
    host.unmount();
    assertEqual(fresh.windowListeners.get(fresh.STAR_EVENT)?.size ?? 0, 0, '卸载必须移除激活事件监听');
  } finally {
    globalThis.setTimeout = realSetTimeout;
    globalThis.clearTimeout = realClearTimeout;
  }
});

// ── 15. 新模型提醒与设置页介绍：升级落后提示、事件触发、不重复打扰与安全跳转 ─────────────
await check('插件介绍：顶部中英简介合并主模型选模说明，设置页不再自绘第二段', () => {
  const { dictionaries, source } = clientInternals;
  for (const key of ['newModelTitle', 'newModelBody', 'newModelList', 'newModelMore', 'newModelGo', 'newModelLater']) {
    assert(dictionaries.zh[key]?.trim(), `中文缺少 ${key}`);
    assert(dictionaries.en[key]?.trim(), `英文缺少 ${key}`);
  }
  assertEqual(dictionaries.zh.newModelTitle, '检测到您新增了模型');
  assertEqual(dictionaries.zh.newModelBody, '是否需要在自动派活设置里更新性价比和专家模型？');
  assertEqual(dictionaries.zh.newModelGo, '去设置');
  assertEqual(dictionaries.zh.newModelLater, '暂不需要');
  const read = (name) => readFileSync(resolvePath(libDir, '..', name), 'utf8');
  const zhMeta = JSON.parse(read('locale/zh.json')).meta;
  const enMeta = JSON.parse(read('locale/en.json')).meta;
  assertEqual(zhMeta.title, 'submodel自动选模型派活', '中文插件名应更新');
  assertEqual(enMeta.title, 'Submodel auto-routing', '英文插件名应更新');
  for (const text of [zhMeta.description, enMeta.description]) {
    assert(!text.includes('70%'), '介绍不应再以未实测的 70% 降本作为钩子');
    assert(/DeepSeek Harness/.test(text), '介绍应写明 DeepSeek Harness');
  }
  assert(zhMeta.description.includes('子代理') && zhMeta.description.includes('省钱')
    && zhMeta.description.includes('假设的算例') && zhMeta.description.includes('不是实测承诺'),
  '中文介绍应说明帮子代理省钱，并标明假设算例不是实测承诺');
  assert(/subagent/i.test(enMeta.description) && /cut spending/i.test(enMeta.description)
    && /hypothetical example/i.test(enMeta.description) && /not a measured promise/i.test(enMeta.description),
  '英文介绍应说明帮子代理省钱，并标明假设算例不是实测承诺');
  assert(/降级链/.test(zhMeta.description) && /重试用尽/.test(zhMeta.description) && /长程任务不中断/.test(zhMeta.description),
    '中文介绍应说明降级链与长程任务不中断');
  assert(/fallback chain/i.test(enMeta.description) && /exhausts its retries/i.test(enMeta.description)
    && /long tasks keep going/i.test(enMeta.description), '英文介绍应说明降级链与长程任务不中断');
  assert(zhMeta.description.includes('主模型会按你设置的分组、顺序和用途备注挑人'),
    '顶部中文介绍应合并主模型按分组、顺序与备注挑人的说明');
  assert(enMeta.description.includes('the main model picks from your grouped models in order and reads your notes'),
    '顶部英文介绍应合并主模型按分组、顺序与备注挑人的说明');
  assert(!('intro' in dictionaries.zh) && !('intro' in dictionaries.en)
    && !('title' in dictionaries.zh) && !('title' in dictionaries.en), '设置页词典不得保留独立标题与介绍');
  assert(!source.includes("className: 'submodel-header'") && !source.includes("className: 'submodel-intro'")
    && !source.includes("translate('intro')") && !source.includes("translate('title')")
    && !source.includes('.submodel-header') && !source.includes('.submodel-intro'),
    '设置页不得在宿主顶部简介下重复绘制标题与介绍');
  assert(read('README.md').includes('降级链') && read('README.en.md').includes('fallback chain'), '项目主页应包含降级链宣传点');
  assert(read('docs/plugin-detail.md').includes('submodel自动选模型派活') && read('docs/plugin-detail.md').includes('降级链'),
    '插件详情页应同步新名称与降级链好处');
  const zhReadme = read('README.md');
  const enReadme = read('README.en.md');
  assert(!zhReadme.split('\n')[2].includes('70%') && zhReadme.includes('标明假设的算例')
    && !enReadme.split('\n')[2].includes('70%') && /hypothetical example/i.test(enReadme),
  'README 首屏不应再宣称 70% 降本，并应指向标明假设的算例');
  const pkg = JSON.parse(read('package.json'));
  for (const keyword of ['省钱', '降本', '子代理', '模型路由', '降级链', '备用模型']) {
    assert(pkg.keywords.includes(keyword), `package.json 关键词应包含「${keyword}」`);
  }
});
await check('新模型提醒：路由键计算、已配置组判定与文案回退正确', () => {
  const fresh = loadClientInternals();
  fresh.storage.clear();
  const ready = { status: 'ready', revision: 1, value: { modelGroups: {
    executors: [{ provider: 'chan-a', model: 'cheap' }],
    experts: [{ provider: 'chan-b', model: 'strong' }, { provider: 'chan-a', model: 'cheap' }],
  } } };
  const configured = fresh.configuredRouteKeys(ready);
  assert(configured.has(JSON.stringify(['chan-a', 'cheap'])) && configured.has(JSON.stringify(['chan-b', 'strong'])));
  assertEqual(configured.size, 2, '去重后已配置模型应为两个');
  assertEqual(fresh.configuredRouteKeys({ status: 'loading' }).size, 0, '设置未就绪时不能误判为已配置');
  const legacy = fresh.configuredRouteKeys({ status: 'ready', revision: 2, value: {
    executor: { provider: 'chan-a', model: 'legacy' }, experts: [{ provider: 'chan-b', model: 'old' }],
  } });
  assert(legacy.has(JSON.stringify(['chan-a', 'legacy'])) && legacy.has(JSON.stringify(['chan-b', 'old'])), '旧字段也要计入已配置');
  assertEqual(fresh.loadSeenRoutes(), null, '没有基线时应返回 null');
  fresh.saveSeenRoutes(new Set([JSON.stringify(['chan-a', 'cheap'])]));
  assert(fresh.loadSeenRoutes().has(JSON.stringify(['chan-a', 'cheap'])), '已见路由应写入并在读取时恢复');
  assert(fresh.storage.get(fresh.MODEL_SEEN_KEY).includes('chan-a'), '基线保存在本机浏览器存储');
  const previousDocument = globalThis.document;
  try {
    globalThis.document = { documentElement: { lang: 'zh-CN' } };
    assertEqual(fresh.noticeText(undefined, 'newModelMore', { names: '甲、乙', count: 3 }), '新增：甲、乙 等 3 个');
    assertEqual(fresh.noticeText((key) => `T:${key}`, 'newModelTitle'), 'T:newModelTitle');
    assertEqual(fresh.noticeText(() => '', 'newModelGo'), '去设置', '宿主缺键时回退本地中文');
    globalThis.document = { documentElement: { lang: 'en-US' } };
    assertEqual(fresh.noticeText(() => 'newModelGo', 'newModelGo'), 'Update settings', '非中文环境回退英文');
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
const flushNoticeWork = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};
function makeNoticeHost(fresh, { saved, rows, failures = [] }) {
  let snapshot = saved;
  let catalogRows = rows.slice();
  let catalogFailures = failures.slice();
  const handlers = new Map();
  const calls = { open: 0, openResult: true };
  const translate = (key, params) => {
    let value = fresh.dictionaries.zh[key] ?? key;
    if (params) for (const [name, item] of Object.entries(params)) value = value.split(`{${name}}`).join(String(item));
    return value;
  };
  const form = { subscribe: () => () => {}, getSnapshot: () => snapshot };
  const generation = { subscribe: () => () => {}, getSnapshot: () => 1 };
  const remote = { $on: (name, handler) => {
    handlers.set(name, handler);
    return () => { if (handlers.get(name) === handler) handlers.delete(name); };
  } };
  const Component = fresh.makeModelNotice({
    form, generation, getRemote: () => remote,
    catalogCall: () => Promise.resolve({ ok: true, value: {
      groups: [{ id: 'prov', name: 'Channel A', models: catalogRows.slice() }],
      ...(catalogFailures.length > 0 ? { failures: catalogFailures.slice() } : {}),
    } }),
    openSettings: () => { calls.open += 1; return calls.openResult; },
  });
  const host = fresh.createHookInstance(Component, { t: translate });
  return {
    host, handlers, calls, translate,
    setSaved: (next) => { snapshot = next; },
    setRows: (next) => { catalogRows = next.slice(); },
    setFailures: (next) => { catalogFailures = next.slice(); },
  };
}
await check('新模型提醒：首次升级且配置落后时提示，去设置调用插件导航并关闭，基线已写入', async () => {
  const fresh = loadClientInternals();
  fresh.storage.clear();
  const workspace = makeNoticeHost(fresh, {
    saved: { status: 'ready', revision: 1, value: { modelGroups: {
      executors: [{ provider: 'prov', model: 'm1' }], experts: [],
    } } },
    rows: [{ id: 'm1', name: 'Model One' }, { id: 'm2', name: 'Model Two' }],
  });
  assertEqual(workspace.host.render(), null, '首次渲染尚无提示');
  workspace.host.runEffects();
  await flushNoticeWork();
  for (const name of ['llm/models-updated', 'llm/adapters-updated', 'settings/document-updated',
    'credentials/record-updated', 'credentials/reference-updated', 'auxiliary-model/changed']) {
    assert(workspace.handlers.has(name), `应监听模型变化事件 ${name}`);
  }
  const tree = workspace.host.render();
  assert(tree && tree.props.className === 'submodel-notice-root', '升级后存在未配置模型时应弹出提示');
  const words = vnodeText(tree);
  assert(words.includes('检测到您新增了模型') && words.includes('是否需要在自动派活设置里更新性价比和专家模型？'));
  assert(words.includes('Model Two · Channel A') && !words.includes('Model One'), '只列未配置模型，不把已配置的当作新增');
  const noticeStyle = findVnodes(tree, (node) => node.type === 'style')[0];
  const styleText = vnodeText(noticeStyle);
  assert(styleText.includes('position:fixed') && styleText.includes('z-index:900') && styleText.includes('pointer-events:auto'),
    '新模型提示应为右下角非模态浮层');
  const buttons = findVnodes(tree, (node) => node.type === 'button');
  assertEqual(buttons.map((node) => vnodeText(node)), ['暂不需要', '去设置']);
  assertEqual(workspace.calls.open, 0);
  assert(!fresh.storage.get(fresh.MODEL_SEEN_KEY).includes('m2'),
    '新模型在用户确认前不应写入已见基线，否则刷新后会漏掉提醒');
  buttons[1].props.onClick();
  assertEqual(workspace.calls.open, 1, '点去设置应触发跳转');
  assertEqual(workspace.host.render(), null, '跳转后提示应关闭');
  const baseline = JSON.parse(fresh.storage.get(fresh.MODEL_SEEN_KEY));
  assert(baseline.includes(JSON.stringify(['prov', 'm1'])) && baseline.includes(JSON.stringify(['prov', 'm2'])),
    '首次基线应包含当前目录路由，避免以后重复打扰');
  workspace.host.unmount();
  assertEqual(workspace.handlers.size, 0, '卸载后应移除模型事件监听');
});
await check('新模型提醒：有基线后只对新出现的模型提示，同批不重复，暂不需要后不再弹', async () => {
  const fresh = loadClientInternals();
  fresh.storage.clear();
  fresh.storage.set(fresh.MODEL_SEEN_KEY, JSON.stringify([JSON.stringify(['prov', 'm1'])]));
  const workspace = makeNoticeHost(fresh, {
    saved: { status: 'ready', revision: 1, value: { modelGroups: {
      executors: [{ provider: 'prov', model: 'm1' }], experts: [],
    } } },
    rows: [{ id: 'm1', name: 'Model One' }],
  });
  workspace.host.render();
  workspace.host.runEffects();
  await flushNoticeWork();
  assertEqual(workspace.host.render(), null, '目录没有新模型时不提示');
  workspace.setRows([{ id: 'm1', name: 'Model One' }, { id: 'm2', name: 'Model Two' }, { id: 'm2', name: 'Model Two' }]);
  const refreshListener = workspace.handlers.get('llm/adapters-updated');
  refreshListener();
  await new Promise((resolve) => setTimeout(resolve, 350));
  await flushNoticeWork();
  const tree = workspace.host.render();
  assert(tree && vnodeText(tree).includes('Model Two · Channel A') && vnodeText(tree).includes('新增：'), '事件触发刷新后提示新增模型');
  assertEqual(vnodeText(tree).match(/Model Two/g).length, 1, '同目录内重复条目只提示一次');
  const later = findVnodes(tree, (node) => node.type === 'button')[0];
  later.props.onClick();
  assertEqual(workspace.host.render(), null);
  workspace.setRows([{ id: 'm1', name: 'Model One' }, { id: 'm2', name: 'Model Two' }, { id: 'm3', name: 'Model Three' }]);
  refreshListener();
  await new Promise((resolve) => setTimeout(resolve, 350));
  await flushNoticeWork();
  const nextTree = workspace.host.render();
  const nextWords = vnodeText(nextTree);
  assert(nextTree && nextWords.includes('Model Three') && !nextWords.includes('Model Two'),
    '暂不需要后只提示后来新增的模型，不重复旧模型');
  workspace.host.unmount();
  assert(fresh.source.includes("pluginNavigation") && fresh.source.includes("openBundle('dsh-submodel')"),
    '去设置优先走宿主插件导航并打开本插件设置页');
  assert(fresh.source.includes("selectPanel('plugins')"), '旧宿主缺少插件导航时安全回退');
});
await check('新模型提醒：全新空配置静默建立基线，不打扰首次设置', async () => {
  const fresh = loadClientInternals();
  fresh.storage.clear();
  const workspace = makeNoticeHost(fresh, {
    saved: { status: 'ready', revision: 1, value: { modelGroups: { executors: [], experts: [] } } },
    rows: [{ id: 'm1', name: 'Model One' }, { id: 'm2', name: 'Model Two' }],
  });
  workspace.host.render();
  workspace.host.runEffects();
  await flushNoticeWork();
  assertEqual(workspace.host.render(), null, '全新空配置首次启动不应提示新增模型');
  const baseline = JSON.parse(fresh.storage.get(fresh.MODEL_SEEN_KEY));
  assert(baseline.includes(JSON.stringify(['prov', 'm1'])) && baseline.includes(JSON.stringify(['prov', 'm2'])),
    '空配置首次启动应静默记录当前目录作为基线');
  workspace.host.unmount();
});
await check('新模型提醒：只有已配置模型时不提示，也不写入未确认的新模型', async () => {
  const fresh = loadClientInternals();
  fresh.storage.clear();
  const workspace = makeNoticeHost(fresh, {
    saved: { status: 'ready', revision: 1, value: { modelGroups: {
      executors: [{ provider: 'prov', model: 'm1' }], experts: [],
    } } },
    rows: [{ id: 'm1', name: 'Model One' }],
  });
  workspace.host.render();
  workspace.host.runEffects();
  await flushNoticeWork();
  assertEqual(workspace.host.render(), null, '目录模型已全部配置时不提示');
  const baseline = JSON.parse(fresh.storage.get(fresh.MODEL_SEEN_KEY));
  assertEqual(baseline, [JSON.stringify(['prov', 'm1'])]);
  workspace.host.unmount();
});
await check('新模型提醒：用户未确认前刷新仍会提示，点暂不需要后才不再打扰', async () => {
  const fresh = loadClientInternals();
  fresh.storage.clear();
  const saved = { status: 'ready', revision: 1, value: { modelGroups: {
    executors: [{ provider: 'prov', model: 'm1' }], experts: [],
  } } };
  const rows = [{ id: 'm1', name: 'Model One' }, { id: 'm2', name: 'Model Two' }];
  const first = makeNoticeHost(fresh, { saved, rows });
  first.host.render();
  first.host.runEffects();
  await flushNoticeWork();
  assert(first.host.render() && vnodeText(first.host.render()).includes('Model Two'), '首次打开应提示未确认的新模型');
  assert(!fresh.storage.get(fresh.MODEL_SEEN_KEY).includes('m2'), '未点击按钮前不能把新模型记为已确认');
  first.host.unmount();

  // 模拟页面刷新：新的插件实例，只保留前一个页面写入 localStorage 的内容。
  const reloaded = loadClientInternals();
  for (const [key, value] of fresh.storage) reloaded.storage.set(key, value);
  const second = makeNoticeHost(reloaded, { saved, rows });
  second.host.render();
  second.host.runEffects();
  await flushNoticeWork();
  const again = second.host.render();
  assert(again && vnodeText(again).includes('Model Two'), '未确认便刷新时，下次打开仍应提示');
  findVnodes(again, (node) => node.type === 'button')[0].props.onClick();
  assertEqual(second.host.render(), null);
  const acknowledged = JSON.parse(reloaded.storage.get(reloaded.MODEL_SEEN_KEY));
  assert(acknowledged.includes(JSON.stringify(['prov', 'm2'])), '点暂不需要后才把新模型加入已见基线');
  second.host.unmount();

  const third = makeNoticeHost(reloaded, { saved, rows });
  third.host.render();
  third.host.runEffects();
  await flushNoticeWork();
  assertEqual(third.host.render(), null, '确认后再次刷新不再提示同一模型');
  third.host.unmount();
});
await check('新模型提醒：模型目录部分渠道失败时不建立基线也不提示，恢复后空配置仍静默', async () => {
  const fresh = loadClientInternals();
  fresh.storage.clear();
  const workspace = makeNoticeHost(fresh, {
    saved: { status: 'ready', revision: 1, value: { modelGroups: { executors: [], experts: [] } } },
    rows: [{ id: 'm1', name: 'Model One' }],
    failures: ['Channel B'],
  });
  workspace.host.render();
  workspace.host.runEffects();
  await flushNoticeWork();
  assertEqual(workspace.host.render(), null, '部分渠道加载失败时不应给用户发新增模型提示');
  assertEqual(fresh.storage.has(fresh.MODEL_SEEN_KEY), false, '部分目录不能用来初始化已见基线');
  workspace.setFailures([]);
  workspace.setRows([{ id: 'm1', name: 'Model One' }, { id: 'm2', name: 'Model Two' }]);
  workspace.handlers.get('llm/adapters-updated')();
  await new Promise((resolve) => setTimeout(resolve, 350));
  await flushNoticeWork();
  assertEqual(workspace.host.render(), null, '渠道恢复后空配置首次启动仍不应提示旧模型为新增');
  const baseline = JSON.parse(fresh.storage.get(fresh.MODEL_SEEN_KEY));
  assert(baseline.includes(JSON.stringify(['prov', 'm1'])) && baseline.includes(JSON.stringify(['prov', 'm2'])),
    '完整目录返回后才静默记录全部现有模型');
  workspace.host.unmount();
});

// ── 17. 设置页底部：模型选型参考（截至 2026-12-28，经用户审核修订）────────────────
await check('设置页模型参考：20 款模型与 9 类任务齐全，顺序与审核意见一致', () => {
  const { MODEL_REFERENCE } = clientInternals;
  assertEqual(MODEL_REFERENCE.models.length, 20, '应列出 20 款主流模型');
  assertEqual(new Set(MODEL_REFERENCE.models.map((model) => model.id)).size, 20, '模型不能重复');
  assertEqual(MODEL_REFERENCE.tasks.map((task) => task.id), [
    'low-cost-agent', 'everyday-coding', 'chinese-writing', 'long-documents', 'translation',
    'multimodal', 'deep-research', 'hard-debugging', 'math-reasoning',
  ], '任务按使用频率从高到低排列，低成本批量排第一');
  const ids = new Set(MODEL_REFERENCE.models.map((model) => model.id));
  const byTask = new Map(MODEL_REFERENCE.tasks.map((task) => [task.id, task]));
  assertEqual(byTask.get('everyday-coding').models.slice(0, 2),
    ['deepseek-v4-1-flash-1214', 'claude-sonnet-5-6'], '日常编码由 DeepSeek 性价比模型打头，Sonnet 随后');
  assert(byTask.get('chinese-writing').models.includes('kimi-k3-1-pro'), '中文写作应包含 Kimi K3.1 Pro');
  assert(!byTask.get('chinese-writing').models.some((id) => id.startsWith('deepseek')), '中文写作不应再推荐 DeepSeek');
  assert(ids.has('hunyuan-hy4') && ids.has('hunyuan-hy4-flash'), '混元 Hy4 / Hy4 Flash 应替代 DeepSeek V4-Pro 进入 20 款');
  assert(!MODEL_REFERENCE.models.some((model) => model.id === 'deepseek-v4-pro'
    || /V4-Pro/i.test(JSON.stringify(model))), '经用户审核，不收录 DeepSeek V4-Pro');
  const allText = JSON.stringify(MODEL_REFERENCE);
  assert(!/V4-Pro/i.test(allText), '参考页数据中不得残留 V4-Pro');
  assert(!/二手/.test(allText) && !/secondary check|secondary\)/.test(allText), '参考页不使用“二手核对”等内部措辞，统一写公开资料来源核验');
  for (const task of MODEL_REFERENCE.tasks) {
    assert(task.models.length >= 2, `${task.id} 至少推荐两款模型`);
    for (const id of task.models) assert(ids.has(id), `${task.id} 引用了不存在的模型 ${id}`);
    assertEqual(task.title.length, 2, `${task.id} 标题需有中英文`);
    assertEqual(task.why.length, 2, `${task.id} 推荐理由需有中英文`);
    assertEqual(task.caution.length, 2, `${task.id} 使用提醒需有中英文`);
  }
  for (const model of MODEL_REFERENCE.models) {
    for (const field of ['vendor', 'tier', 'bestFor', 'price', 'context', 'caution']) {
      assertEqual(Array.isArray(model[field]) ? model[field].length : 0, 2,
        `${model.id} 的 ${field} 必须有中英文`);
    }
    assert(typeof model.name === 'string' && model.name.length > 0, `${model.id} 需要展示名称`);
  }
  const zhTop = JSON.parse(readFileSync(resolvePath(libDir, '..', 'locale/zh.json'), 'utf8')).meta.description;
  const enTop = JSON.parse(readFileSync(resolvePath(libDir, '..', 'locale/en.json'), 'utf8')).meta.description;
  assert(zhTop.includes('根据网络测评及作者安九的工程经验')
    && zhTop.includes('仅供参考，您个人的体验才是唯一标准'),
  '中文介绍应包含参考页来源与仅供参考说明');
  assert(enTop.includes('author Anjiu')
    && enTop.includes('your own experience is the final judge'),
  '英文介绍应包含参考页来源与仅供参考说明');
});
await check('设置页模型参考：中文渲染含推荐性价比标记，顺序与 20 款目录正确', () => {
  const { ModelReference, dictionaries } = clientInternals;
  const t = (key) => dictionaries.zh[key] ?? key;
  const tree = ModelReference({ t });
  assertEqual(tree.type, 'section');
  const words = vnodeText(tree);
  assert(words.includes('模型选型参考') && words.includes('各种任务，适合哪些模型'), '应渲染参考页标题');
  assert(words.includes('安九') && words.includes('仅供参考'), '应说明来源与仅供参考');
  const taskNodes = findVnodes(tree, (node) => node.props?.['data-reference-task']);
  assertEqual(taskNodes.length, 9, '应渲染 9 张任务参考卡');
  assertEqual(taskNodes[0].props['data-reference-task'], 'low-cost-agent', '第一张卡应为低成本批量');
  const daily = taskNodes.find((node) => node.props['data-reference-task'] === 'everyday-coding');
  const dailyWords = vnodeText(daily);
  assert(dailyWords.includes('DeepSeek-V4.1-Flash-1214（☆推荐性价比模型）'), 'DeepSeek 日常编码应带 ☆ 推荐性价比模型');
  assert(dailyWords.indexOf('DeepSeek-V4.1-Flash-1214') < dailyWords.indexOf('Claude Sonnet 5.6'),
    'DeepSeek 应排在 Sonnet 之前');
  const chinese = taskNodes.find((node) => node.props['data-reference-task'] === 'chinese-writing');
  assert(vnodeText(chinese).includes('Kimi K3.1 Pro') && vnodeText(chinese).includes('Qwen4-Max'), '中文写作推荐 Kimi 与 Qwen');
  assert(!words.includes('V4-Pro'), '页面不应出现 V4-Pro');
  const modelNodes = findVnodes(tree, (node) => node.props?.['data-reference-model']);
  assertEqual(modelNodes.length, 20, '应渲染 20 张模型卡');
  assertEqual(modelNodes[0].props['data-reference-model'], 'deepseek-v4-1-flash-1214', '模型目录也把高频高性价比放前面');
  const catalog = findVnodes(tree, (node) => node.type === 'details' && node.props?.className === 'submodel-ref-catalog')[0];
  assert(catalog && catalog.props.open !== true, '模型目录默认折叠，避免设置页过长，点击摘要再展开');
  assert(clientInternals.source.includes('element(ModelReference, { t: translate })'), '参考页必须挂入设置页底部');
  assert(clientInternals.source.includes('.submodel-ref-catalog summary:focus-visible'), '折叠目录应有键盘焦点样式');
});
await check('设置页模型参考：英文渲染使用英文数据与标记', () => {
  const { ModelReference, dictionaries } = clientInternals;
  const tree = ModelReference({ t: (key) => dictionaries.en[key] ?? key });
  const words = vnodeText(tree);
  assert(words.includes('Which model fits which task') && words.includes('(☆ best value pick)'), '英文参考页应渲染英文标题与标记');
  assert(words.includes('Kimi K3.1 Pro') && words.includes('Hunyuan Hy4'), '英文目录应列出 Kimi 与混元');
  assertEqual(findVnodes(tree, (node) => node.props?.['data-reference-model']).length, 20);
});

// ── 18. 设置页省钱估算：纯函数假设算例、输入校验与中英渲染（不联网、不读账单、不保存）──
const estimateNear = (actual, expected, message) => {
  assert(typeof actual === 'number' && Math.abs(actual - expected) < 1e-9,
    `${message ?? '数值不符'}: got ${actual}, want ${expected}`);
};
const estimateTranslator = (locale) => (key, params) => {
  let value = clientInternals.dictionaries[locale][key] ?? key;
  if (params) for (const [name, item] of Object.entries(params)) value = value.split(`{${name}}`).join(String(item));
  return value;
};
const estimateHost = (locale) => clientInternals.createHookInstance(clientInternals.SavingsEstimator,
  { t: estimateTranslator(locale) });
const estimateInput = (tree, field) => findVnodes(tree, (node) => node.type === 'input'
  && node.props?.['data-submodel-estimate-input'] === field)[0];
const estimateResultNode = (tree) => findVnodes(tree,
  (node) => node.props?.['data-submodel-estimate-result'] === '')[0];
await check('省钱估算：代表性假设值符合公式，含负节省与边界值', () => {
  const { estimateSavings } = clientInternals;
  const cases = [
    [{ share: 30, ratio: 10, overhead: 1 }, 0.73, 0.27],
    [{ share: 90, ratio: 10, overhead: 1 }, 0.19, 0.81],
    [{ share: 0, ratio: 10, overhead: 1 }, 1, 0],
    [{ share: 100, ratio: 0, overhead: 1 }, 0, 1],
    [{ share: 100, ratio: 100, overhead: 1 }, 1, 0],
    [{ share: 50, ratio: 10, overhead: 2.5 }, 0.625, 0.375],
    [{ share: 30, ratio: 40, overhead: 10 }, 1.9, -0.9],
    [{ share: '50', ratio: ' 10 ', overhead: '2.5' }, 0.625, 0.375],
  ];
  for (const [input, newRatio, savedRatio] of cases) {
    const result = estimateSavings(input);
    const label = JSON.stringify(input);
    assertEqual(result.ok, true, `${label} 应合法`);
    estimateNear(result.newRatio, newRatio, `${label} newRatio`);
    estimateNear(result.savedRatio, savedRatio, `${label} savedRatio`);
    estimateNear(result.newPercent, newRatio * 100, `${label} newPercent`);
    estimateNear(result.savedPercent, savedRatio * 100, `${label} savedPercent`);
    estimateNear(result.newCost, newRatio * 100, `${label} newCost`);
    estimateNear(result.savedCost, savedRatio * 100, `${label} savedCost`);
  }
});
await check('省钱估算：非法输入逐字段报错，错误结果不含推算数值', () => {
  const { estimateSavings } = clientInternals;
  const expectError = (input, field, code) => {
    const result = estimateSavings(input);
    const label = JSON.stringify(input);
    assertEqual(result.ok, false, `${label} 应非法`);
    assertEqual(result.errors, [{ field, code }], `${label} 错误定位`);
    assertEqual(Object.keys(result).sort(), ['errors', 'ok'], '非法结果只含错误列表，不得夹带推算数值');
  };
  expectError({ share: '', ratio: 10, overhead: 1 }, 'share', 'required');
  expectError({ share: '  ', ratio: 10, overhead: 1 }, 'share', 'required');
  expectError({ share: 'abc', ratio: 10, overhead: 1 }, 'share', 'number');
  expectError({ share: null, ratio: 10, overhead: 1 }, 'share', 'number');
  expectError({ share: NaN, ratio: 10, overhead: 1 }, 'share', 'number');
  expectError({ share: Infinity, ratio: 10, overhead: 1 }, 'share', 'number');
  expectError({ share: -1, ratio: 10, overhead: 1 }, 'share', 'range');
  expectError({ share: '100.1', ratio: 10, overhead: 1 }, 'share', 'range');
  expectError({ share: 30, ratio: '', overhead: 1 }, 'ratio', 'required');
  expectError({ share: 30, ratio: 'abc', overhead: 1 }, 'ratio', 'number');
  expectError({ share: 30, ratio: '-1', overhead: 1 }, 'ratio', 'range');
  expectError({ share: 30, ratio: '100.1', overhead: 1 }, 'ratio', 'range');
  expectError({ share: 30, ratio: 10, overhead: '' }, 'overhead', 'required');
  expectError({ share: 30, ratio: 10, overhead: 'x' }, 'overhead', 'number');
  expectError({ share: 30, ratio: 10, overhead: '0.9' }, 'overhead', 'range');
  expectError({ share: 30, ratio: 10, overhead: '10.1' }, 'overhead', 'range');
  assertEqual(estimateSavings({ share: '', ratio: 'abc', overhead: 11 }).errors,
    [{ field: 'share', code: 'required' }, { field: 'ratio', code: 'number' }, { field: 'overhead', code: 'range' }],
    '多个字段同时出错时全部收集，按字段顺序返回');
});
await check('省钱估算：边界合法值、确定性、不改入参，缺参/null/空对象不抛异常', () => {
  const { estimateSavings } = clientInternals;
  for (const input of [
    { share: 0, ratio: 0, overhead: 1 }, { share: 100, ratio: 100, overhead: 1 },
    { share: 100, ratio: 0, overhead: 1 }, { share: 30, ratio: 10, overhead: 10 },
  ]) assertEqual(estimateSavings(input).ok, true, `${JSON.stringify(input)} 应合法`);
  estimateNear(estimateSavings({ share: 30, ratio: 10, overhead: 10 }).newRatio, 1, '30/10/10 应为 1');
  const frozen = Object.freeze({ share: '30', ratio: '10', overhead: '1' });
  const first = estimateSavings(frozen);
  const second = estimateSavings(frozen);
  assertEqual(first, second, '同一输入重复调用结果必须一致');
  assertEqual(frozen, { share: '30', ratio: '10', overhead: '1' }, '不得修改入参');
  let threw = false;
  const outcomes = [];
  try {
    for (const odd of [undefined, null, {}]) outcomes.push(estimateSavings(odd));
  } catch {
    threw = true;
  }
  assertEqual(threw, false, '缺参、null 或空对象不得抛异常');
  assert(outcomes.every((result) => result.ok === false && result.errors.length === 3), '缺参时按字段报告非法');
});
await check('省钱估算：数字展示保留 1 位小数，-0 归一为 0.0', () => {
  const { formatOne } = clientInternals;
  assertEqual(formatOne(72.99999999999999), '73.0');
  assertEqual(formatOne(27.000000000000004), '27.0');
  assertEqual(formatOne(-0.001), '0.0', '-0 必须显示为 0.0');
  assertEqual(formatOne(0), '0.0');
  assertEqual(formatOne(-90), '-90.0');
});
await check('省钱估算：中文默认渲染 30/10/1，改输入即时重算并显示 90/10/1 的 19.0% 与 81.0%', () => {
  const host = estimateHost('zh');
  const tree = host.render();
  assertEqual(tree.type, 'section');
  assertEqual(tree.props.className, 'submodel-estimate');
  assertEqual(tree.props['data-submodel-estimate'], '');
  const inputs = findVnodes(tree, (node) => node.type === 'input');
  assertEqual(inputs.map((node) => node.props.type), ['number', 'number', 'number']);
  assertEqual(inputs.map((node) => node.props['data-submodel-estimate-input']), ['share', 'ratio', 'overhead']);
  assertEqual(inputs.map((node) => node.props.value), ['30', '10', '1'], '默认假设为 30/10/1');
  assertEqual(inputs.map((node) => [node.props.min, node.props.max, node.props.step]),
    [[0, 100, 1], [0, 100, 1], [1, 10, 0.1]], '每个输入带独立范围与步长');
  for (const input of inputs) {
    const label = findVnodes(tree, (node) => node.type === 'label' && node.props?.htmlFor === input.props.id)[0];
    assert(label && vnodeText(label).trim() !== '', '每个输入都要有可读的 label');
    assertEqual(input.props['aria-invalid'], undefined, '默认值不应标为非法');
    const described = String(input.props['aria-describedby'] ?? '').split(' ').filter(Boolean);
    assertEqual(described.length, 1, '未出错时 aria-describedby 指向帮助文案');
    const help = findVnodes(tree, (node) => node.props?.id === described[0])[0];
    assert(help && vnodeText(help).trim() !== '', '帮助文案 id 必须存在');
  }
  const resultNode = estimateResultNode(tree);
  assertEqual(resultNode.props.role, 'status');
  assertEqual(resultNode.props['aria-live'], 'polite');
  const words = vnodeText(resultNode);
  assert(words.includes('按这些假设，新费用约为原来的 73.0%，节省约 27.0%。'), '默认假设应算出 73.0% 与 27.0%');
  assert(words.includes('按假设原费用 100 元计：新费用约 73.0 元，少花约 27.0 元。'), '默认假设应换算成 100 元基数');
  assert(vnodeText(tree).includes('公式：新费用 = 原费用 × [(1 − s) + s × r × k]'), '固定展示公式');
  assert(vnodeText(tree).includes('不是实测') && vnodeText(tree).includes('不读取') && vnodeText(tree).includes('不保存'),
    '说明应包含假设、非实测与不保存输入');
  estimateInput(tree, 'share').props.onChange({ target: { value: '90' } });
  const next = host.render();
  assertEqual(estimateInput(next, 'share').props.value, '90', '输入受控更新');
  const nextWords = vnodeText(estimateResultNode(next));
  assert(nextWords.includes('19.0%') && nextWords.includes('81.0%'), '90/10/1 应显示 19.0% 与 81.0%');
  assert(nextWords.includes('新费用约 19.0 元') && nextWords.includes('少花约 81.0 元'), '90/10/1 的金额换算');
});
await check('省钱估算：中文非法输入标红并给出错误文案，结果区只剩占位提示', () => {
  const host = estimateHost('zh');
  host.render();
  estimateInput(host.render(), 'share').props.onChange({ target: { value: 'abc' } });
  const tree = host.render();
  const share = estimateInput(tree, 'share');
  assertEqual(share.props['aria-invalid'], 'true', '非法输入要标 aria-invalid=true');
  const errorNode = findVnodes(tree, (node) => node.props?.['data-submodel-estimate-error'] === 'share')[0];
  assert(errorNode && vnodeText(errorNode) === '请输入有效数字', 'share 错误文案');
  assert(String(share.props['aria-describedby']).split(' ').includes(errorNode.props.id), 'aria-describedby 指向错误文案 id');
  assertEqual(findVnodes(tree, (node) => node.props?.['data-submodel-estimate-error'] !== undefined).length, 1,
    '只标出出错的字段');
  const resultNode = estimateResultNode(tree);
  assertEqual(vnodeText(resultNode), '先修正标红的数字，再查看估算。', '出错时不显示任何推算数字');
  assert(!/\d/.test(vnodeText(resultNode)), '占位提示不得夹带数字');
  estimateInput(tree, 'share').props.onChange({ target: { value: '' } });
  const empty = host.render();
  assertEqual(vnodeText(findVnodes(empty, (node) => node.props?.['data-submodel-estimate-error'] === 'share')[0]),
    '请填写');
  estimateInput(empty, 'share').props.onChange({ target: { value: '30' } });
  estimateInput(host.render(), 'overhead').props.onChange({ target: { value: '0.9' } });
  const badOverhead = host.render();
  assertEqual(vnodeText(findVnodes(badOverhead, (node) => node.props?.['data-submodel-estimate-error'] === 'overhead')[0]),
    '请输入 1 到 10 之间的数');
  assertEqual(estimateInput(badOverhead, 'overhead').props['aria-invalid'], 'true');
  estimateInput(badOverhead, 'overhead').props.onChange({ target: { value: '1' } });
  estimateInput(host.render(), 'share').props.onChange({ target: { value: '100.1' } });
  estimateInput(host.render(), 'ratio').props.onChange({ target: { value: '-1' } });
  const badRange = host.render();
  assertEqual(findVnodes(badRange, (node) => node.props?.['data-submodel-estimate-error'] === 'share')
    .map(vnodeText), ['请输入 0 到 100 之间的数']);
  assertEqual(findVnodes(badRange, (node) => node.props?.['data-submodel-estimate-error'] === 'ratio')
    .map(vnodeText), ['请输入 0 到 100 之间的数']);
  assert(!/\d/.test(vnodeText(estimateResultNode(badRange))), '多个字段出错时同样不显示推算数字');
});
await check('省钱估算：负节省改用“增加”口径（30/40/10 → 190.0%），不出现“节省 -”，英文同样处理', () => {
  const host = estimateHost('zh');
  host.render();
  estimateInput(host.render(), 'ratio').props.onChange({ target: { value: '40' } });
  estimateInput(host.render(), 'overhead').props.onChange({ target: { value: '10' } });
  const tree = host.render();
  const words = vnodeText(estimateResultNode(tree));
  assert(words.includes('新费用约为原来的 190.0%'), '30/40/10 新费用为原来的 190.0%');
  assert(words.includes('反而增加约 90.0%'), '负节省应显示增加 90.0%');
  assert(words.includes('新费用约 190.0 元，多花约 90.0 元'), '增加口径的金额换算');
  assert(!words.includes('节省 -') && !words.includes('节省约 90.0'), '不得出现“节省 -90%”之类说法');
  assert(!words.includes('少花'), '增加时不得说少花');
  const en = estimateHost('en');
  en.render();
  estimateInput(en.render(), 'ratio').props.onChange({ target: { value: '40' } });
  estimateInput(en.render(), 'overhead').props.onChange({ target: { value: '10' } });
  const enWords = vnodeText(estimateResultNode(en.render()));
  assert(enWords.includes('instead adds about 90.0%') && enWords.includes('190.0%'), '英文增加口径');
  assert(enWords.includes('adding about 90.0'), '英文金额换算使用增加口径');
  assert(!/saving about -/.test(enWords), '英文不得出现 saving about -');
});
await check('省钱估算：英文默认渲染与中英文案完整，均不作保证', () => {
  const { dictionaries } = clientInternals;
  const host = estimateHost('en');
  const tree = host.render();
  const words = vnodeText(tree);
  assert(words.includes('Quick estimate: how much could this split save?'), '英文标题');
  assert(words.includes('73.0') && words.includes('27.0') && words.includes('100 cost units'), '英文默认结果含 73.0/27.0 与假设基数');
  assert(words.includes('new cost is about 73.0% of the original') && words.includes('saving about 27.0%'), '英文节省口径');
  assert(vnodeText(estimateResultNode(tree)).includes('hypothetical original cost of 100 cost units'), '英文基数说明');
  const zhCopy = Object.entries(dictionaries.zh).filter(([key]) => key.startsWith('estimate'))
    .map(([, value]) => value).join('\n');
  const enCopy = Object.entries(dictionaries.en).filter(([key]) => key.startsWith('estimate'))
    .map(([, value]) => value).join('\n');
  for (const phrase of ['假设', '不是实测', '不是节省承诺', '不联网', '不读取', '账单', '凭据', '不保存', '刷新']) {
    assert(zhCopy.includes(phrase), `中文估算文案缺少「${phrase}」`);
  }
  for (const phrase of ['hypothetical', 'not a measurement', 'not a promise', 'no network', 'does not read',
    'bill', 'credentials', 'not saved', 'reset']) {
    assert(enCopy.includes(phrase), `英文估算文案缺少 ${phrase}`);
  }
  assert(!/保证节省|一定省|guaranteed savings/i.test(zhCopy + '\n' + enCopy), '不得出现保证节省一类承诺');
});
await check('省钱估算：源码无网络/存储/表单写入，挂载在表单之外且位于模型选型参考之前', () => {
  const { source } = clientInternals;
  const start = source.indexOf('function SavingsEstimator');
  const end = source.indexOf('function ModelReference', start);
  assert(start >= 0 && end > start, '找不到 SavingsEstimator 或 ModelReference 锚点');
  const snippet = source.slice(start, end);
  for (const pattern of [/\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\blocalStorage\b/, /\bsessionStorage\b/, /\bsendBeacon\b/,
    /form\.mutate/, /\buseEffect\b/, /\buseSyncExternalStore\b/]) {
    assert(!pattern.test(snippet), `估算组件不得包含 ${pattern}`);
  }
  assert(snippet.includes('useState(') && snippet.includes('useId('), '估算组件用 useState 保存输入，用 useId 关联标签');
  const pureStart = source.indexOf('function estimateSavings');
  const pureEnd = source.indexOf('function directoryOf', pureStart);
  assert(pureStart >= 0 && pureEnd > pureStart, '找不到 estimateSavings 或 directoryOf 锚点');
  const pure = source.slice(pureStart, pureEnd);
  for (const pattern of [/\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\blocalStorage\b/, /\bsessionStorage\b/, /\bsendBeacon\b/,
    /\bdocument\b/, /\bwindow\b/, /Math\.random/, /\bDate\b/, /form\.mutate/]) {
    assert(!pattern.test(pure), `估算纯函数不得依赖 ${pattern}`);
  }
  const mountAt = source.indexOf('element(SavingsEstimator, { t: translate })');
  const modelAt = source.indexOf('element(ModelReference, { t: translate })');
  const stateAt = source.indexOf(": element('div', { className: 'submodel-state' }");
  assert(mountAt >= 0, '设置页必须挂载省钱估算');
  assert(stateAt >= 0 && stateAt < mountAt && mountAt < modelAt,
    '估算必须位于表单分支之后、模型选型参考之前（form 之外）');
  assertEqual(source.split('element(SavingsEstimator, { t: translate })').length, 2, '估算组件只能挂载一次');
});

// ── 输出 ─────────────────────────────────────────────────────────────────────
const failed = results.filter((r) => !r.ok);
process.stdout.write(`${JSON.stringify({ total: results.length, failed: failed.length, results }, null, 2)}\n`);
process.exit(failed.length === 0 ? 0 : 1);
