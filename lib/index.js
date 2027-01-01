/**
 * dsh-submodel / index.js —— 插件入口（v0.1.0）。
 *
 * 职责：全局注册策略提示词段及可选的团队队形自检段；`enabled` 时再对每个合格的 standard agent 安装
 * scoped 能力（提示词段正文替换、角色 guard、统一委派入口 `delegate_task`），并在
 * Agent 释放 / 组合变化 / 配置重载时**准确卸载自己装的东西**。
 *
 * ## 与官方工具的分工（本包**不发布**任何控制工具）
 *
 * 状态查看 `list_agents`、追加消息 `send_message`、停止 `interrupt_agent` 由官方
 * `@deepseek-ai/dsh-tool-subagent-control` 提供；本包只做"什么时候自己干、什么时候派出去、
 * 派给谁"的策略层。重复注册同名工具会冲突，也没有理由让用户为重复功能付费注意力。
 *
 * ## 为什么逐 agent 安装，而不是全局注册这些工具
 *
 * 原生 subagent 的选模能力是**按会话**授予并 Recorded 进会话的。同一时刻有的会话有该能力、
 * 有的没有（例如恢复型旧会话）。只有在"该 agent 自己的 scope 里确实看得见原生 subagent 且
 * 参数含 provider/model"时才装，模型才不会拿到一个必然失败的按钮。
 *
 * ## 安装纪律
 *
 * - 先标 `installing` 再注册，避免 `tools/change` 重入；
 * - 同一个 agent 的并发安装**共用一个 Promise**；
 * - 失败清理**部分注册**并上报，不吞异常；
 * - 卸载只动自己装的东西，绝不碰别的 Session / 标准插件。
 *
 * ## 两个已确认的宿主契约（写错即静默失效，别凭直觉改）
 *
 * 1. **`ctx.tools.guard(fn)` 靠"返回字符串"拒绝**，不是抛异常（"a returned string denies
 *    the execution"）。抛异常会被当成 guard 自身故障。且 guard 是**同步**检查。
 * 2. **`ctx.tools.restrict()` 不能点名 scope-local 工具**（只认 `restrictableNames`）。
 *    所以子代的工具面收敛只走 guard 这个执行期硬边界，**不用 restrict**。
 *
 * ## fail-fast（v0.1.0 新增，只记日志、绝不抛）
 *
 * 公开版默认 `enabled:true`：缺前置时必须在日志里**明确**说清哪一项不可用，把"装完零感知"
 * 变成"可诊断"。级别与文案见 README 的「故障排查」一节。
 *
 * @module dsh-submodel
 */
import { executorConfigured, readLive, routingSnapshot } from './config.js';
export { Config } from './config.js';
import { installWatchdog } from './watchdog.js';
import { startAutoUpdate } from './auto-update.js';
import { installTeamDefaultSync } from './team-default.js';
import {
  CHILD_FORBIDDEN_TOOLS,
  ROUTING_ORDER,
  ROUTING_SECTION,
  childDelegationRefusal,
  isEconomyRoute,
  roleOf,
  routeFromAssembly,
  routeInConfiguration,
  routingTextFor,
} from './policy.js';
import { TEAM_FIT_SECTION, teamFitTextFor } from './team-fit.js';
import { createDelegateTool, findNativeSubagent } from './delegation.js';
import { createSetupTool } from './setup.js';

export const name = 'dsh-submodel';

/** 用到的服务必须列全：apply 会等到它们可用才执行。 */
export const inject = ['tools', 'systemPrompt'];

/** 判断一个 agent 是否属于本插件负责的 composition。 */
function belongsToComposition(agent, presetId, presetService) {
  if (presetService === undefined) return false;
  try {
    return presetService.composedPreset(agent.ctx) === presetId;
  } catch {
    // 组合正在解散时 composedPreset 可能抛；视为"不属于"，走卸载路径，
    // 不把异常抛进事件回调。
    return false;
  }
}

/** 本步工具可见性：旧宿主看 toolSet，0.3.0 看 toolStep.declares，均按宿主定义判断。 */
function stepTool(ctx, agent, name, context) {
  if (context?.toolSet !== undefined) return ctx.tools.get(name, agent, context.toolSet);
  if (context?.toolStep !== undefined) {
    const definition = ctx.tools.get(name, agent);
    if (definition === undefined) return undefined;
    const declares = context.toolStep.declares;
    if (typeof declares === 'function' && !declares.call(context.toolStep, definition)) return undefined;
    return definition;
  }
  return undefined;
}

function modelSelectionVisible(ctx, agent, toolName, context) {
  if (context?.toolSet !== undefined || context?.toolStep !== undefined) {
    return stepTool(ctx, agent, toolName, context) !== undefined;
  }
  // 旧宿主/简化 context 没有步骤准入句柄时保留 0.2.2 行为：按当前注册表判断
  return ctx.tools.get(toolName, agent) !== undefined;
}

/** 团队服务是首选。回退时只看本步获准的工具，注册表在团队关闭时也有同名工具。 */
function teamEnabledFor(ctx, agent, context) {
  try {
    const teams = ctx.get('agentTeams');
    if (teams != null) return teams.isEnabled(agent) === true;
  } catch {
    // 服务不可用时仍可从这次 assembly 的工具集合取得正向证据。
  }
  return stepTool(ctx, agent, 'team_task_create', context) !== undefined;
}

export function apply(ctx, config) {
  const enabled = config.enabled === true;
  const presetId = config.preset ?? 'standard';
  const toolName = config.toolName ?? 'list_subagent_models';
  const order = config.order ?? ROUTING_ORDER;
  const autoConfigure = config.autoConfigure !== false;
  ctx.inject?.(['settings'], (bound) => {
    bound.effect(() => bound.settings.configure({ auto: false }, ctx.fiber));
    bound.effect(() => installTeamDefaultSync({
      ctx: bound,
      settings: bound.settings,
      config,
      pluginEnabled: enabled,
      logger: ctx.logger,
    }));
  });

  const textResolvers = new WeakMap();

  // ── 全局唯一的段（只注册一次，绝不重复注册同名段） ─────────────────────────
  ctx.systemPrompt.section({
    name: ROUTING_SECTION,
    order,
    // enabled 时正文完全交给 per-agent listener；enabled=false 时保持空段，
    // 不注册任何工具/guard（与"关闭即无感"一致）。
    text: () => '',
  });

  // 插件级后台自动更新：与派活策略的 enabled 解耦。autoUpdate 是宿主可实时修改的
  // volatile 字段，运行期必须通过 readLive 读最新值；调度器常驻但每次检查前现判开关，
  // 这样在设置页关闭后下一轮不会访问 registry，重新开启也无须重启。
  // 必须在这里注册清理：宿主热更新会先卸载旧实例，定时器不能泄漏到卸载之后。
  try {
    const stopAutoUpdate = startAutoUpdate({ ctx, enabled: () => readLive(config, 'autoUpdate') !== false });
    if (typeof ctx.effect === 'function') ctx.effect(() => stopAutoUpdate);
    else ctx.on?.('dispose', stopAutoUpdate);
  } catch (error) {
    ctx.logger?.warn?.(`dsh-submodel: 自动更新初始化失败（${error?.name ?? 'Error'}）`);
  }

  if (!enabled) {
    ctx.logger.info('dsh-submodel: enabled=false，策略未启用（只注册空段，不安装任何工具/guard）');
    return;
  }

  // ── 团队队形自检段（总开关与 teamFit.enabled 同时为 true 才注册一次） ──────────
  // 每次组装现判「主脑 / 目标预设 / 团队是否开启」，条件不满足或查询异常返回空串，
  // 宿主会省略整段；提示词组装与重试都没有写入副作用。
  if (config.teamFit?.enabled === true) {
    // 早于 0.3.0 的宿主没有段排序查询或 TEAM_POLICY 段；默认开启后必须在这里跳过，
    // 否则 apply 会抛错并连带其他策略不生效。宿主接口缺失时不猜顺序、不降级硬编码。
    const systemPrompt = ctx.systemPrompt;
    let baseOrder;
    try {
      baseOrder = typeof systemPrompt?.getSectionOrder === 'function'
        ? systemPrompt.getSectionOrder('TEAM_POLICY')
        : undefined;
    } catch {
      baseOrder = undefined;
    }
    if (typeof baseOrder === 'number' && Number.isFinite(baseOrder)) {
      systemPrompt.section({
        name: TEAM_FIT_SECTION,
        // 紧跟官方团队段：SECTION_ORDERS.TEAM_POLICY = 600，+1 让自检段排在它后面。
        order: baseOrder + 1,
        text: (context) => {
          try {
            const { agent, scope } = context;
            if (!agent?.ctx || scope !== agent) return '';
            // session.header 在首轮前已验证；requestHeader() 要等第一次模型请求才有值。
            const header = agent.session?.header;
            if (typeof header?.id !== 'string' || header.id !== agent.session.id) return '';
            // 本仓库的 roleOf(agent) 读的就是这份 durable header 与 options，
            // 等价于参考实现的 roleOf(header, agent.options)。
            const role = roleOf(agent);
            if (role !== 'root') return '';
            const preset = ctx.get('agentPresets')?.composedPreset(agent.ctx);
            if (preset !== presetId) return '';
            return teamFitTextFor({ role, preset, presetId, teamEnabled: teamEnabledFor(ctx, agent, context) });
          } catch {
            return '';
          }
        },
      });
    } else {
      ctx.logger?.warn?.('dsh-submodel: 当前宿主不支持团队策略段排序，团队队形自检段未注册');
    }
  }

  // ── fail-fast（只记日志、绝不抛） ──────────────────────────────────────────
  if (!executorConfigured(config)) {
    ctx.logger.error(
      'dsh-submodel: config.executor.provider/model 未配置，自动委派不可用；可调用 `configure_submodel` 自动配置或按 README 的「配置」一节手动配置',
    );
  }
  ctx.logger.info(
    'dsh-submodel: automatic delegation policy enabled',
  );

  // ── 逐 agent 安装 ──────────────────────────────────────────────────────────
  const installed = new Map();
  let closed = false;
  const installing = new WeakSet();
  const pendingInstalls = new WeakMap();

  /** 每 agent 一次的诊断集合（plan §4.3：不得静默失效）。 */
  const warnedNoPresets = new WeakSet();
  const warnedNoNativeSubagent = new WeakSet();
  const informedNoModelSelection = new WeakSet();

  const presetService = () => ctx.get('agentPresets');
  const agentsService = () => ctx.get('agents');

  /**
   * 是否属于本插件的 composition。服务缺失时**每个 agent 记一次 warn**，
   * 让"策略不生效"可诊断，而不是静默跳过。
   */
  const isOurs = (agent) => {
    const service = presetService();
    if (service === undefined) {
      if (!warnedNoPresets.has(agent)) {
        warnedNoPresets.add(agent);
        ctx.logger.warn('dsh-submodel: 当前 profile 无 agentPresets 服务，策略不生效');
      }
      return false;
    }
    return belongsToComposition(agent, presetId, service);
  };

  /** 卸载一个 agent 上本插件装的全部东西（只动记录过的项）。 */
  const uninstallAgent = async (agent, reason) => {
    const record = installed.get(agent);
    textResolvers.delete(agent);
    if (record === undefined) return;
    installed.delete(agent);
    for (const dispose of [...record.disposers].reverse()) {
      try {
        await dispose();
      } catch (error) {
        ctx.logger.warn(
          `dsh-submodel: failed to dispose one registration for agent "${agent.id}" (${reason}): ${String(error)}`,
        );
      }
    }
    ctx.logger.info(`dsh-submodel: removed own install from agent "${agent.id}" (${reason})`);
  };

  /**
   * 为 agent 安装自动能力。幂等：已装直接返回；正在装共用同一 Promise。
   */
  const installAgent = async (agent) => {
    if (closed || installed.has(agent)) return;
    const existing = pendingInstalls.get(agent);
    if (existing !== undefined) return existing;
    if (installing.has(agent)) return undefined;
    installing.add(agent);
    const task = (async () => {
      const scopedCtx = agent.ctx;
      const disposers = [];
      try {
        // 观看作用域＝**agent 对象本身**：`tools.view(agent)` 才是模型实际拿到的工具目录。
        // 传 `agent.ctx` 会退化成 global 视图，永远查不到 subagent。
        //
        // **判据必须在 try 内**：原生 subagent 在 `agent/created` 那一刻可能还没注册好，
        // 此时要**早退但清掉 installing 标记**——否则该 agent 被永久标记为"正在安装"，
        // 后续 reconcile 全部在守卫处返回，永远不再补装。
        const nativeDefinition = findNativeSubagent(ctx.tools, agent);
        if (nativeDefinition === undefined) {
          if (!warnedNoNativeSubagent.has(agent)) {
            warnedNoNativeSubagent.add(agent);
            ctx.logger.warn('dsh-submodel: 原生 subagent 未暴露 provider/model，delegate_task 不安装');
          }
          return; // 无选模能力 → 什么都不装，等下一次 tools/change / pre-step 重试
        }

        // **关键**：注册必须经 **agent 自己的 ctx**——既不能走插件顶层 ctx，也不能自建 scope。
        // 经 `agent.ctx.tools` 注册时 traceable service 把 effect 落到 `scopeOf(agent.ctx)`，
        // 既对该 agent 可见，也随 agent 一起释放。
        const tools = agent.ctx.tools;

        // 角色只在安装时判定一次：它来自 durable session header，agent 生命周期内不变。
        // 改读 agent（而不是已作废的 EpochHeader）是为了修复"冷恢复子代永远判成 root"的缺陷。
        const callerRole = roleOf(agent);
        const snapshot = routingSnapshot(config);

        // ① 角色 guard：子代硬边界。**返回字符串即拒绝**（不是抛异常）。
        const guard = (exec) => {
          if (exec?.agent !== agent) return undefined;
          const toolCallName = exec?.name;
          if (typeof toolCallName !== 'string') return undefined;
          if (callerRole !== 'child') return undefined;
          const forbidden = CHILD_FORBIDDEN_TOOLS.includes(toolCallName) || toolCallName.startsWith('subagent');
          if (!forbidden) return undefined;
          return `dsh-submodel: tool "${toolCallName}" is unavailable to a delegated subagent. ${childDelegationRefusal()}`;
        };
        disposers.push(tools.guard(guard));

        // ② 执行期硬边界：显式点名的模型必须落在插件配置的派活列表内（原生 subagent 与
        //    delegate_task 同一口径）。顺序不可颠倒：完整 pair 先过允许集合，再谈
        //    「非完整 pair 是否拒绝」；`guardNativeSubagent` 只控制后半段，门禁本身无开关。
        const nativeGuard = (exec) => {
          if (exec?.agent !== agent) return undefined;
          if (exec?.name !== 'subagent') return undefined;
          if (callerRole !== 'root') return undefined;
          const args = exec.arguments ?? {};
          const hasProvider = args.provider !== undefined && args.provider !== null && args.provider !== '';
          const hasModel = args.model !== undefined && args.model !== null && args.model !== '';
          if (hasProvider && hasModel) {
            return routeInConfiguration({ provider: String(args.provider), model: String(args.model) }, snapshot)
              ? undefined
              : 'dsh-submodel: this model is not in the delegation model list. Add it under Plugins → Submodel auto-routing first; delegation only uses models the user selected there.';
          }
          if (!snapshot.guardNativeSubagent) return undefined;
          // 执行期模式判定：取最新已接受 header 的 config，回退 agent.options。
          if (isEconomyRoute(routeFromAgent(agent), snapshot)) return undefined; // 经济路由顶层原生调用不改变行为
          return 'dsh-submodel: the native `subagent` tool needs an explicit and COMPLETE provider/model pair here. Omit the raw tool and use `delegate_task` for ordinary delegation (it applies the configured executor route), or name both provider and model.';
        };
        disposers.push(tools.guard(nativeGuard));

        // ③ assembly listener：先 await next()，再只替换自有段。
        const listener = async (assembly, context, next) => {
          const resolved = await next();
          try {
            const resolver = textResolvers.get(agent);
            const text = resolver === undefined ? null : resolver(resolved, context);
            if (text === null) return resolved;
            return {
              ...resolved,
              sections: resolved.sections.map((section) =>
                section.name === ROUTING_SECTION
                  ? { ...section, text, interpolate: false }
                  : section,
              ),
            };
          } catch (error) {
            ctx.logger.warn(`dsh-submodel: assembly section left unchanged for agent "${agent.id}": ${String(error)}`);
            return resolved;
          }
        };
        disposers.push(scopedCtx.on('system-prompt/assemble', listener));

        // ④ 只有顶层注册统一委派入口（子代不再有委派能力）。
        if (callerRole === 'root') {
          const watchdog = installWatchdog({ ctx, parent: agent, config, nativeDefinition, modelGroups: snapshot.modelGroups });
          if (watchdog) disposers.push(watchdog.dispose);
          disposers.push(tools.register(createDelegateTool({
            ctx: agent.ctx,
            nativeDefinition,
            executor: snapshot.executor,
            experts: snapshot.experts,
            modelGroups: snapshot.modelGroups,
            economyRoutes: snapshot.economyRoutes,
            watchdog,
            logger: ctx.logger,
          })));
          if (autoConfigure && !executorConfigured(config)) {
            disposers.push(tools.register(createSetupTool({ ctx, config, logger: ctx.logger }), {
              when: () => !executorConfigured(config),
            }));
          }
        }

        textResolvers.set(agent, (resolved, context) => {
          const visibleTools = [
            'list_agents', 'send_message', 'wait_agent', 'interrupt_agent', 'list_subagent_models',
          ].filter(name => stepTool(ctx, agent, name, context) !== undefined);
          const renderContext = { ...snapshot, visibleTools };
          if (callerRole === 'child') return routingTextFor('child', undefined, renderContext);
          if (!modelSelectionVisible(ctx, agent, toolName, context)) {
            if (!informedNoModelSelection.has(agent)) {
              informedNoModelSelection.add(agent);
              ctx.logger.info(
                'dsh-submodel: 本会话未启用官方 subagent 模型选择，策略段不渲染；请在设置中启用 subagent-model-selection',
              );
            }
            return null;
          }
          return routingTextFor('root', resolveAssemblyRoute(ctx, agent, resolved), renderContext);
        });

        installed.set(agent, { disposers });
        ctx.logger.info(`dsh-submodel: installed automatic routing on agent "${agent.id}" (role=${callerRole})`);
      } catch (error) {
        for (const dispose of [...disposers].reverse()) {
          try {
            await dispose();
          } catch {
            /* 清理失败不掩盖原始错误 */
          }
        }
        ctx.logger.error(`dsh-submodel: failed to install automatic routing on agent "${agent.id}": ${String(error)}`);
        throw error;
      } finally {
        installing.delete(agent);
      }
    })();
    pendingInstalls.set(agent, task);
    try {
      await task;
    } finally {
      pendingInstalls.delete(agent);
    }
  };

  /** 全量核对：属于本 composition 的装上，不属于的卸掉。 */
  const reconcile = () => {
    const agents = agentsService();
    if (agents === undefined) return;
    for (const candidate of agents.list()) {
      if (isOurs(candidate)) {
        installAgent(candidate).catch((error) => {
          ctx.logger.error(`dsh-submodel: reconcile install failed for "${candidate.id}": ${String(error)}`);
        });
      } else {
        void uninstallAgent(candidate, 'composition mismatch');
      }
    }
  };

  ctx.on('agent/created', async ({ agent: created }) => {
    if (!isOurs(created)) return;
    try {
      await installAgent(created);
    } catch (error) {
      // cordis 的事件发射不等待、也不捕获监听器返回的 Promise：这里必须自己兜住，
      // 否则一次安装失败会变成 unhandled rejection（纯 Node CLI 下默认终止进程）。
      // reconcile / pre-step 两条通道同样兜底，保证失败只上报、不炸宿主。
      ctx.logger.error(`dsh-submodel: agent/created install failed for "${created.id}": ${String(error)}`);
    }
  });
  ctx.on('agent/disposed', ({ agent: disposed }) => {
    void uninstallAgent(disposed, 'agent disposed');
  });
  ctx.on('tools/change', reconcile);
  /**
   * 兜底重试（每一步开始前再核一次）。
   *
   * 原生 `subagent` 在 `agent/created` 那一刻**可能还没注册好**，而此后**不一定再有
   * `tools/change`** → 只靠 `tools/change` 重试会永久漏装。`agent/pre-step` 是每个 agent
   * 每一步都会过的 waterfall，天然覆盖"最迟在这一步装上"；`installAgent` 幂等，已装时只是
   * 一次 WeakMap 命中即返回。**必须是 waterfall 监听器：不接管决策就返回 `next()`。**
   */
  ctx.on('agent/pre-step', ({ agent: stepping }, next) => {
    if (stepping !== undefined && !installed.has(stepping) && isOurs(stepping)) {
      void installAgent(stepping).catch((error) => {
        ctx.logger.error(`dsh-submodel: pre-step install failed for "${stepping.id}": ${String(error)}`);
      });
    }
    return next();
  });
  reconcile();

  let uninstallAllTask;
  const cleanupAll = () => {
    if (closed) return uninstallAllTask;
    closed = true;
    uninstallAllTask = Promise.all([...installed.keys()].map(agent => uninstallAgent(agent, 'plugin cleanup')));
    return uninstallAllTask;
  };
  ctx.effect?.(() => cleanupAll);
  ctx.on('dispose', cleanupAll);
  ctx.on('internal/plugin', (fiber) => {
    // 只在"自己这条 fiber 被拆掉"的那一刻触发（该事件正是 emitPluginDisposed 的载荷）。
    if (fiber !== ctx.fiber) return;
    void cleanupAll();
  });
}

/**
 * 解析"本次 assembly 用的路由"。
 *
 * 顺序（必须对齐 GUI 即将发起的那笔请求，不能用过期的创建期值）：
 * 1. `assembly.variables.provider` / `assembly.variables.model`——宿主 agent-loop 注册的
 *    提示词变量，反映本次请求的路由；
 * 2. `agent.options.provider` / `agent.options.model`——创建期值，仅作回退（例如 bundle 未注册变量）。
 *
 * 两处都拿不到 model 时**明确报错**，不猜模式（猜错会把整段策略换成另一套且不报错）。
 * 注意这里**不读** `sessionController.agents.selectionFor`：DSH 0.2.2 没有该 service（死通道已删）。
 *
 * @param ctx - 插件顶层 ctx（保留参数位，当前实现不需要）。
 * @param agent - 目标 agent。
 * @param assembly - 已完成 next() 的 assembly。
 * @returns `{provider, model}`。
 */
function resolveAssemblyRoute(ctx, agent, assembly) {
  void ctx;
  const variables = assembly?.variables;
  const options = agent?.options ?? {};
  const provider = typeof variables?.provider === 'string' ? variables.provider : options.provider;
  const fromAssembly = typeof variables?.model === 'string' && variables.model !== '' ? variables.model : undefined;
  const model = fromAssembly ?? options.model;
  if (typeof model !== 'string' || model === '') {
    // 两处都没有 model：走严格版本拿统一报错文案（不猜模式）。
    return routeFromAssembly(assembly);
  }
  return { provider: typeof provider === 'string' ? provider : '', model };
}

/**
 * 执行期取"正在发起这笔工具调用的主脑路由"：`session.requestHeader().config` 优先，
 * `agent.options` 兜底。取不到 model 时返回空路由（守卫按 boss 处理，不抛）。
 * @param agent - live agent。
 * @returns `{provider, model}`（字段缺失时为空串/undefined）。
 */
function routeFromAgent(agent) {
  const accepted = agent?.session?.requestHeader?.()?.config ?? agent?.options ?? {};
  return {
    provider: typeof accepted?.provider === 'string' ? accepted.provider : '',
    model: typeof accepted?.model === 'string' ? accepted.model : '',
  };
}
