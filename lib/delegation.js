/**
 * dsh-submodel / delegation.js —— 统一委派入口 `delegate_task`。
 *
 * ## 为什么是"再调一次原生 subagent"，而不是自己创建子代
 *
 * 原生的创建校验（allowlist / LLM preflight / permission / depth / persona / toolFilter）
 * 全部发生在 `@deepseek-ai/dsh-tool-subagent` 的 `execute` 内部，**在创建孩子之前**
 * （0.2.2：`dsh-tool-subagent/lib/index.js` 的 `subagent` 工具定义里，`execute(args, exec)`
 * 先读 policy、再 assert 允许路由、再 preflight、最后才 `ctx.subagents.startActivation(...)`）。
 * 绕过它去 `subagents.startActivation(...)` 就等于同时绕过授权与预检——那正是本模块**不能**做的事。
 *
 * 所以本工具只做两件事：**改参数** + **经公开 `ctx.tools.execute` 发起一次真正的原生调用**。
 *
 * ## 0.2.2 的四个契约（都已在本机安装版源码确认，别按 0.2.1 的记忆改）
 *
 * 1. **工具执行 API 是批量签名**（0.2.2 起的硬变更）：`ctx.tools.execute(input)`，
 *    `input = {calls:[{id,name,arguments}], signal, agent?, toolSet?, log?, maxParallelToolCalls?}`
 *    （`dsh-tools/lib/pipeline.js` 的 `executeToolBatch` 解构即证）。返回
 *    `{results:[{callId,result}], additionalContexts, concluded}`；
 *    `arguments` 必须是 **JSON 文本**（pipeline 里 `parseArguments` 会 `JSON.parse`），
 *    单次调用就是"只含一个 call 的批量"。
 * 2. **没有 `parent` / `rootCallId` 通道**：批量 API 不暴露它们，`exec` 里也没有 turn/step。
 *    因此嵌套调用在事件归属上与顶层调用无法区分（`parent` 现在只有 PTC 内部用）。
 *    本模块**不传 `log`**：0.2.1 的 `execute` 同样不写 `tool/call`/`tool/result`，不传才与旧行为一致。
 * 3. **body 的返回值一律被当成"成功 value"**（`dsh-tools/lib/pipeline.js` 的
 *    `createSuccessResult` / `normalizeDispatchResult`）：直接 return 一个 `isError:true` 的结果
 *    **不会**变成错误——外层仍是成功。所以取到的 result `isError` 时必须**抛 Error**，
 *    由外层统一 materialize 成失败结果。
 * 4. **同层同名注册会冲突**：所以本工具叫 `delegate_task`，不叫 `subagent`，也不能去 shadow 它。
 *
 * @module dsh-submodel/delegation
 */
import {
  DELEGATE_TOOL_NAME,
  classifyExplicitRoute,
  freeChildName,
  modeForRoute,
  recommendedEffortFor,
  resolveCallerRole,
  resolveDelegationArgs,
  routeInConfiguration,
  routeKey,
} from './policy.js';

/** 子调用 callId 的后缀：既能被日志一眼认出，又不会和原生 callId 撞（原生用随机 id）。 */
const NESTED_CALL_SUFFIX = ':delegate';

/** 子调用固定走原生 `subagent` 工具名。 */
const NESTED_TOOL_NAME = 'subagent';

/**
 * 宿主拒绝显式路由时的追加提示：这是"宿主授权表没配置"的典型症状，不给出路模型只会重试。
 * 与原生错误同语言（英文），并点名两个修复入口。
 */
const SESSION_ROUTE_HINT =
  'hint: enable the host subagent model selection setting and add this route to its `allowedModels`, ' +
  'or run `configure_submodel` (or follow the README two-step configuration) to write both the plugin config and the host authorization.';

/** 宿主拒绝未授权路由的文案：0.2.2 用旧句，0.3.0 改了措辞，两种都要认。 */
function isRouteRefusal(text) {
  return text.includes('is not allowed for this Session') ||
    text.includes('is not allowed by the current subagent model selection setting');
}

/**
 * 从原生 `subagent` 的工具定义深拷贝参数 schema。
 *
 * **必须是"每次安装时从本轮 native 定义取"**，不能把 schema 写死在源码里：native 定义
 * 会随 DSH 升级增删参数，写死就等于把新参数悄悄丢掉。`parameters` 是结构化 JSON Schema
 * （普通对象），可安全深拷贝。
 *
 * @param nativeDefinition - 本会话可见的原生 subagent 工具定义。
 * @returns 参数 schema 深拷贝。
 */
export function cloneNativeParameters(nativeDefinition) {
  const parameters = nativeDefinition?.parameters;
  if (parameters === undefined || parameters === null || typeof parameters !== 'object') {
    throw new Error('delegate_task: the native `subagent` definition exposes no parameters to clone');
  }
  return structuredClone(parameters);
}

/**
 * 检查本会话是否具备"能选模的委派能力"：原生 subagent 可见 + 参数里真的有 provider/model。
 * 缺任一项就不装 `delegate_task`——装了也是个只会失败的入口。
 *
 * **判据读 `parameters.properties`，不是 `parameters` 顶层**：宿主 `defineTool` 交付的是
 * JSON Schema（`{type:'object', properties:{…}, required:[…]}`）。2026-10-05 真实宿主实测：
 * `hasTopLevelProvider=false` / `hasPropertiesProvider=true`；读顶层会恒为 false，于是本函数
 * 永远返回 undefined、整条安装路径静默跳过（四个工具一个都不出现）。
 *
 * **0.2.2 复验（2026-11-10）**：`provider`/`model` 参数只在 `dsh-tool-subagent` 的
 * `modelSelection:true` 时才加入 schema（Config 默认 false）。Desktop/Web preset 为 spawn
 * 启用该开关，所以本机判据仍然成立；但它是**弱判据**——换了 `toolName` 或关掉
 * `modelSelection` 的部署里会判不出，那时宁可不装。
 *
 * @param tools - 工具注册表（ctx.tools）。
 * @param scope - 观看作用域：**传 agent 对象本身**。宿主自己的调用范式就是这样
 *   （`dsh-tool-subagent/lib/index.js` 的系统提示段也写 `ctx.tools.get(tool.name, context.scope)`）。
 * @returns 原生定义或 undefined。
 */
export function findNativeSubagent(tools, scope) {
  const definition = tools.get?.(NESTED_TOOL_NAME, scope);
  if (definition === undefined) return undefined;
  const properties = definition.parameters?.properties;
  const hasRouteParams = properties?.provider !== undefined && properties?.model !== undefined;
  return hasRouteParams ? definition : undefined;
}

/**
 * 组装嵌套调用要用的批量输入。**纯计算**，便于单测。
 *
 * 0.2.2 只认批量形状：`calls[].arguments` 是 JSON 文本，返回结果按 `callId` 对回。
 * 步骤准入句柄只在存在时透传：0.3.0 用 `toolStep`，旧宿主用 `toolSet`（`toolSet.view(scope)`
 * 在 scope 不匹配时返回空 Map，所以 `agent` 必须是本步 resolve 时的同一个 agent 对象）。
 *
 * @param outerExec - 外层（delegate_task 自己的）exec。
 * @param newArgs - 已解析好的子代参数。
 * @returns `ToolBatchInput` 片段（可直接交给 `ctx.tools.execute`）。
 */
export function buildNestedCall(outerExec, newArgs) {
  const has = value => value !== undefined && value !== null;
  const admission = has(outerExec.toolStep)
    ? { toolStep: outerExec.toolStep }
    : has(outerExec.toolSet)
      ? { toolSet: outerExec.toolSet }
      : {};
  return {
    calls: [
      {
        id: `${outerExec.callId}${NESTED_CALL_SUFFIX}`,
        name: NESTED_TOOL_NAME,
        arguments: JSON.stringify(newArgs),
      },
    ],
    agent: outerExec.agent,
    signal: outerExec.signal,
    ...admission,
  };
}

/**
 * 从批量结果里取本次子调用的 result。找不到返回 undefined（调用方必须当失败处理）。
 * @param batch - `ctx.tools.execute` 的返回值。
 * @param callId - 本模块派生的子调用 id。
 * @returns 子调用的 result 快照或 undefined。
 */
export function resultOfNestedCall(batch, callId) {
  const results = batch?.results;
  if (!Array.isArray(results)) return undefined;
  return results.find((entry) => entry?.callId === callId)?.result;
}

/**
 * 读父会话里已经被占用的子代名字。
 *
 * 名字是宿主的判重键（同一父会话下不得重名），而我们的名字只由路由决定，所以派活前必须先看谁被占了。
 * 数据来自宿主自己登记的 `subagentCatalog` 投影——它就是父会话直接子代的目录，条目里带 `name`。
 * 读不到（服务缺失、投影未注册、测试替身）时返回空集合，退回"撞名再重试"的老路，不阻断委派。
 *
 * @param ctx - agent 自己的上下文（服务都从这里取）。
 * @param agent - 执行本次委派的顶层 agent（投影按它的 session 读）。
 * @returns 已占用的名字集合（可能为空）。
 */
function takenChildNames(ctx, agent) {
  const names = new Set();
  try {
    const projections = ctx?.get?.('sessionProjections');
    const session = agent?.session;
    if (session === undefined || session === null) return names;
    const read = typeof projections?.getProjections === 'function'
      ? projections.getProjections(session, ['subagentCatalog'])
      : typeof projections?.snapshot === 'function'
        ? projections.snapshot(session, ['subagentCatalog'])
        : undefined;
    if (read === undefined) return names;
    const entries = read?.values?.subagentCatalog;
    if (!Array.isArray(entries)) return names;
    for (const entry of entries) {
      const name = typeof entry?.name === 'string' ? entry.name : '';
      if (name !== '') names.add(name);
    }
  } catch {
    // 投影读失败不该让委派失败：宿主的撞名拒绝仍是最后一道防线。
  }
  return names;
}

/**
 * 把子的失败结果转成一段**可读诊断**（保留原始信息，不吞）。
 * @param inner - 原生调用返回的结果快照。
 * @returns 错误文本。
 */
export function describeInnerFailure(inner) {
  const parts = [];
  const message = inner?.error?.message;
  if (typeof message === 'string' && message !== '') parts.push(message);
  const info = inner?.error?.info;
  if (info !== undefined && info !== null) {
    try {
      parts.push(typeof info === 'string' ? info : JSON.stringify(info));
    } catch {
      parts.push('[unserializable error.info]');
    }
  }
  const content = Array.isArray(inner?.content) ? inner.content : [];
  for (const block of content) {
    if (block?.type === 'text' && typeof block.text === 'string' && block.text !== '') parts.push(block.text);
  }
  if (parts.length === 0) parts.push('the nested subagent call failed without a diagnostic');
  const text = parts.join('\n');
  // 宿主对"未授权路由"的拒绝是 0.2.x 最常见的失败；原样返回会让模型只是重试，补一句修复入口。
  if (isRouteRefusal(text)) return `${text}\n${SESSION_ROUTE_HINT}`;
  return text;
}

/**
 * 把批量执行器抛出的内部错误转成可读诊断。
 *
 * 0.2.2 的 `executeToolBatch` 只把**调度器内部失败**包成 `ToolBatchExecutionError`，
 * message 固定是 "Tool batch execution failed"，根因在 `cause` 里——不把 cause 带出来，
 * 模型就只会看到那句通用文案。
 * @param error - 抛出的错误。
 * @returns 诊断文本。
 */
export function describeBatchFailure(error) {
  const parts = [String(error?.message ?? error)];
  let cause = error?.cause;
  for (let depth = 0; cause !== undefined && cause !== null && depth < 3; depth += 1) {
    const message = typeof cause?.message === 'string' ? cause.message : String(cause);
    if (message !== '') parts.push(`caused by: ${message}`);
    cause = cause?.cause;
  }
  return parts.join('\n');
}

function effortRecommendationLabel(effort) {
  return typeof effort === 'string' && effort !== ''
    ? `recommended reasoning_effort: "${effort}"`
    : 'no recommended reasoning_effort (omit to use the model default)';
}

/**
 * 把用户在设置里为各模型配置的推荐档位写进工具说明，让主模型看见后自行判断。
 * 这里只陈述推荐值，不限制调用方显式选择其它档位。
 */
function configuredEffortGuidance(routingPolicy) {
  const { executor, experts, modelGroups } = routingPolicy;
  const lines = [];
  const describe = (role, row, isDefault = false) => {
    if (!row?.provider || !row?.model) return;
    const effort = recommendedEffortFor(routingPolicy, row);
    lines.push(`- ${role}${isDefault ? ' (default executor when provider/model are omitted)' : ''}: `
      + `provider "${row.provider}", model "${row.model}" -> ${effortRecommendationLabel(effort)}`);
  };
  if (modelGroups) {
    const groups = [['executor', modelGroups.executors ?? []], ['expert', modelGroups.experts ?? []]];
    for (const [role, rows] of groups) {
      let first = true;
      for (const row of rows) {
        describe(role, row, role === 'executor' && first);
        if (row?.provider && row?.model) first = false;
      }
    }
  } else {
    describe('executor', executor, true);
    for (const expert of experts) describe('expert', expert);
  }
  return lines.length === 0 ? '- (no models or recommendations configured)' : lines.join('\n');
}

function delegationDescription(routingPolicy) {
  return 'Start an independent subagent and get its name. The runtime delivers a completion notice. '
    + 'Omit provider and model for ordinary delegation, or supply both to select a model. '
    + 'The user\'s configured Submodel recommendations (advisory, not hard limits):\n'
    + `${configuredEffortGuidance(routingPolicy)}\n`
    + 'For a model with a recommended reasoning_effort, omit reasoning_effort (or pass "default" or an empty string) '
    + 'and the runtime automatically uses that recommended value. Only pass a different explicit reasoning_effort '
    + 'when you have a specific, clear task reason, and state that reason in `reasoning_effort_reason`; '
    + 'without a non-empty reason delegate_task rejects the call. An explicit justified choice takes precedence. '
    + 'For a model with no recommendation, omit reasoning_effort to use the model default, '
    + 'or pass an id that `list_subagent_models` lists for that model. '
    + '`reasoning_effort_reason` is used only by this tool and is not forwarded to the native subagent.';
}

const EFFORT_REASON_PARAMETER = {
  type: 'string',
  description: 'A short, specific task reason for explicitly choosing a reasoning_effort different from the selected '
    + 'model\'s recommended value shown in this tool description. Required only when deviating from a configured '
    + 'recommendation; omit it when using the recommendation or a model with no recommendation. Not forwarded to the subagent.',
};

/**
 * 创建 `delegate_task` 的工具定义。
 *
 * @param options - 依赖注入（全部来自 live agent 的 scope）：
 *   - `ctx`：该 agent 的 runtime context（提供 tools）
 *   - `nativeDefinition`：本轮原生 subagent 定义（参数与 output 的来源）
 *   - `executor`：配置的执行路由 `{provider, model, reasoningEffort}`
 *   - `economyRoutes`：配置的经济路由列表（执行期模式判定用）
 *   - `logger`：日志器
 * @returns 可直接 `ctx.tools.register(...)` 的工具定义。
 */
export function createDelegateTool({ ctx, nativeDefinition, executor, experts = [], modelGroups, economyRoutes = [], watchdog, logger }) {
  const routingPolicy = {
    executor,
    experts: Array.isArray(experts) ? experts : [],
    modelGroups,
    economyRoutes: Array.isArray(economyRoutes) ? economyRoutes : [],
  };
  const parameters = cloneNativeParameters(nativeDefinition);
  // 子代显示名固定由「模型 + 渠道」拼成（见 freeChildName），调用方不再需要命名，
  // 所以把原生 `name` 参数从对外 schema 里拿掉——留着只会让人以为可以自定义。
  if (parameters?.properties !== undefined && parameters.properties !== null) {
    delete parameters.properties.name;
    if (Array.isArray(parameters.required)) {
      parameters.required = parameters.required.filter((key) => key !== 'name');
    }
    // 推荐档位与偏离理由必须让主模型在 schema 里也看得见；新字段只属于本插件，不进入原生调用。
    if (parameters.properties.reasoning_effort !== undefined) {
      parameters.properties.reasoning_effort = {
        ...parameters.properties.reasoning_effort,
        description: 'Optional reasoning effort id supported by the selected model. Omit it (or pass "default" or an empty '
          + 'string) to use the model\'s recommended value shown in this tool description, if one is configured. '
          + 'If you explicitly pass a different value, you must also provide a specific, clear reason in '
          + '`reasoning_effort_reason`; otherwise the call is rejected. Pass an id that `list_subagent_models` '
          + 'lists for that model. Requires both provider and model.',
      };
    }
    parameters.properties.reasoning_effort_reason = EFFORT_REASON_PARAMETER;
  }
  // output 同样复用原生 schema/render，保持 runId/agentId 与 foreground/continuable 格式一致。
  const output = nativeDefinition.output;
  if (output === undefined || output === null) {
    throw new Error('delegate_task: the native `subagent` definition exposes no output contract to reuse');
  }
  // 本次进程里已经交出去的名字。投影可能落后一两拍，自己再记一份，避免同批并发拿到同一个号。
  const handedNames = new Set();

  return {
    name: DELEGATE_TOOL_NAME,
    description: delegationDescription(routingPolicy),
    parameters,
    output,
    ...(nativeDefinition.host === undefined ? {} : { host: nativeDefinition.host }),
    async execute(args, exec) {
      const caller = resolveCallerRole(exec);
      if (!caller.ok) throw new Error('This delegation needs an active main conversation.');
      if (caller.role !== 'root') throw new Error('Only the main conversation can delegate work.');

      const accepted = caller.header?.config ?? caller.agent.options ?? {};
      const route = {
        provider: typeof accepted.provider === 'string' ? accepted.provider : '',
        model: typeof accepted.model === 'string' ? accepted.model : '',
      };
      const mode = modeForRoute(route, routingPolicy);
      const reason = typeof args?.reasoning_effort_reason === 'string' ? args.reasoning_effort_reason.trim() : '';
      const resolved = resolveDelegationArgs(args, mode, executor, modelGroups, route, routingPolicy.experts);
      // 显式点名必须落在用户配置的派活列表内——这是硬门禁，与原生 subagent 的 guard 同一口径。
      // 不点名（继承 / 默认 executor）不受影响，普通派活照旧。
      if (resolved.applied === 'explicit'
          && !routeInConfiguration(classifyExplicitRoute(args), routingPolicy)) {
        throw new Error('This model is not in your delegation model list. Add it under Plugins → Submodel auto-routing, '
          + 'or pick one of the configured models. Delegation only uses models the user selected there.');
      }
      if (!resolved.ok) {
        throw new Error(classifyExplicitRoute(args).kind === 'invalid'
          ? 'To select a model, provide both its provider and model.'
          : 'Choose an execution model in the plugin settings or run the setup tool.');
      }
      if (resolved.deviation === true && reason === '') {
        const target = resolved.applied === 'inherit'
          ? `inherited route "${route.provider}/${route.model}"`
          : `selected model "${resolved.args.provider}/${resolved.args.model}"`;
        throw new Error(`This delegation explicitly requests reasoning_effort "${resolved.args.reasoning_effort}", `
          + `which differs from the user-configured recommendation "${resolved.recommendedEffort}" for ${target}. `
          + 'If you have a specific, clear task reason for this deviation, provide it in `reasoning_effort_reason`; '
          + 'otherwise omit `reasoning_effort` to use the recommended value.');
      }

      const childRoute = resolved.applied === 'inherit' ? route : resolved.args;
      const childKey = routeKey(childRoute);
      const explicitExpert = resolved.applied === 'explicit' && experts.some(expert => routeKey(expert) === childKey);
      const isExecutor = modelGroups ? modelGroups.executors.some(model => routeKey(model) === childKey)
        : childKey === routeKey(executor);
      const tier = explicitExpert ? 'expert' : isExecutor ? 'executor' : undefined;
      // 子代名字 = 模型 + 渠道：列表里那行灰字只显示名字，标题显示的是任务描述。
      const childProvider = typeof childRoute?.provider === 'string' ? childRoute.provider : '';
      const childModel = typeof childRoute?.model === 'string' ? childRoute.model : '';
      let ticket;
      try { ticket = watchdog?.begin(resolved.args, childRoute, tier, exec); }
      catch { logger?.warn?.('dsh-submodel: monitoring could not start'); }
      let receipt;
      try {
        // 宿主按名字判重（同一父会话下不得重名），而名字只由路由决定：不先读已占用的号，
        // 同一个「渠道 + 模型」第 4 个子代起就会被永久拒绝（见 freeChildName）。
        // 所以派活前读一次父会话目录、直接取空号；投影落后或并发抢先时，再按宿主原文跳号重试。
        const taken = takenChildNames(ctx, exec.agent);
        for (const name of handedNames) taken.add(name);
        for (let attempt = 0; ; attempt += 1) {
          // 同批并发的另一次派活可能刚交出去一个名字：每轮都把内存记录并进来再挑号。
          for (const name of handedNames) taken.add(name);
          const childName = freeChildName({ provider: childProvider, model: childModel, taken });
          const nested = buildNestedCall(exec, {
            ...(ticket?.args ?? resolved.args),
            name: childName,
          });
          let batch;
          try { batch = await ctx.tools.execute(nested); }
          catch {
            throw new Error('Delegation could not start. Check the subagent panel before trying again.');
          }
          const inner = resultOfNestedCall(batch, nested.calls[0].id);
          if (inner === undefined) {
            throw new Error('Delegation returned no confirmation. Check the subagent panel before trying again.');
          }
          if (inner.isError === true) {
            const detail = describeInnerFailure(inner);
            // 这个名字被别人抢先占了：记进占用集，下一轮自动跳下一个空号。
            if (attempt < 2 && /is already used/iu.test(detail)) { taken.add(childName); continue; }
            if (isRouteRefusal(detail)) {
              throw new Error('This model is not allowed for the current conversation. Check the subagent settings and start a new conversation.');
            }
            // 宿主自己的拒绝原因必须带出去：换成一句“检查模型可用性和权限”，模型只会换个写法反复重试。
            throw new Error(/does not support reasoning effort/i.test(detail)
              ? `Delegation was refused: ${detail}\nhint: omit \`reasoning_effort\` to use the recommended or model-default effort, or explicitly pass a supported id that \`list_subagent_models\` lists for that model (with \`reasoning_effort_reason\` if it differs from a configured recommendation); if Submodel's recommended effort is unsupported, update or clear that setting.`
              : `Delegation was refused: ${detail}`);
          }
          handedNames.add(childName);
          receipt = inner.value;
          for (const context of inner.additionalContexts ?? []) exec.deferContext(context);
          if (inner.concludesTurn === true) exec.concludeTurn();
          return receipt;
        }
      } finally {
        try { watchdog?.finish(ticket, receipt); }
        catch { logger?.warn?.('dsh-submodel: monitoring could not confirm the start'); }
      }
    },
  };
}
