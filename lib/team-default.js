/**
 * 让「安装 dsh-submodel 后默认打开宿主智能体团队」成为可撤销的默认行为。
 *
 * 本插件自己的 `autoEnableTeam` 与宿主 `agent-team.defaultEnabled` 双向同步：
 * 启动时对账一次（显式本插件 > 显式宿主 > 安装默认开启），运行期任一侧变化
 * 都写回另一侧；只改 volatile 字段，不直接切换任何已有会话。
 */
import { readLive } from './config.js';
import { MessageChannel } from 'node:worker_threads';

export const OWN_NS = 'submodel';
export const HOST_NS = 'agent-team';
export const OWN_FIELD = 'autoEnableTeam';
export const HOST_FIELD = 'defaultEnabled';

const DEFAULTS = Object.freeze({
  retryDelayMs: 100,
  maxRetryDelayMs: 2_000,
  retryWindowMs: 30_000,
});

const SCHEDULER_KEY = Symbol.for('dsh-submodel.team-default.scheduler');

/**
 * 在宿主 HMR 事务之外创建一次消息端口，供本进程后续所有插件实例复用。
 * 普通启动与配置热重载都复用首次创建时的干净异步上下文；若插件是在运行期
 * 首次安装（模块导入本身发生在 HMR 事务里），则通过宿主 HMR 服务的
 * AsyncLocalStorage.exit 创建干净上下文；宿主不提供该能力时退回普通创建。
 */
function createScheduler(ctx) {
  const create = () => {
    const { port1, port2 } = new MessageChannel();
    const scheduler = { port1, port2, handler: null };
    port2.on('message', () => {
      const handler = scheduler.handler;
      if (typeof handler === 'function') handler();
    });
    // 监听 message 会重新 ref 端口，必须在监听器挂好后再 unref。
    port1.unref?.();
    port2.unref?.();
    return scheduler;
  };
  let executing;
  try {
    executing = typeof ctx?.get === 'function' ? ctx.get('hmr')?.executing : undefined;
  } catch {
    executing = undefined;
  }
  if (executing && typeof executing.exit === 'function') return executing.exit(create);
  return create();
}

function sharedScheduler(ctx) {
  if (!globalThis[SCHEDULER_KEY]) globalThis[SCHEDULER_KEY] = createScheduler(ctx);
  return globalThis[SCHEDULER_KEY];
}

/** 仅供单元测试隔离全局端口；生产代码不得调用。 */
export function resetTeamDefaultSchedulerForTests() {
  const scheduler = globalThis[SCHEDULER_KEY];
  if (!scheduler) return;
  scheduler.handler = null;
  try { scheduler.port1.close(); scheduler.port2.close(); } catch { /* 端口已关闭 */ }
  delete globalThis[SCHEDULER_KEY];
}

/** 只认两个都生效且为布尔的描述；任一条目未激活都返回 not ready。 */
function readState(settings) {
  let rows;
  try {
    rows = settings.describe();
  } catch {
    return { ok: false, ready: false };
  }
  if (!Array.isArray(rows)) return { ok: true, ready: false };
  const ownRow = rows.find(row => row?.ns === OWN_NS);
  const hostRow = rows.find(row => row?.ns === HOST_NS);
  const own = ownRow?.value?.[OWN_FIELD];
  const host = hostRow?.value?.[HOST_FIELD];
  return {
    ok: true,
    ready: typeof own === 'boolean' && typeof host === 'boolean',
    own,
    host,
    ownExplicit: typeof ownRow?.user?.[OWN_FIELD] === 'boolean',
    hostExplicit: typeof hostRow?.user?.[HOST_FIELD] === 'boolean',
  };
}

function initialDecision(state, pluginEnabled) {
  if (state.own === state.host) return { kind: 'done' };
  if (state.ownExplicit) {
    return { kind: 'write', side: 'host', value: state.own, expected: { own: state.own, host: state.own } };
  }
  // 用户主动停用了插件功能且从未在本插件里显式选择：不要代替宿主打开团队，
  // 也不把宿主的显式选择镜像成本插件配置。
  if (!pluginEnabled) return { kind: 'park' };
  if (state.hostExplicit) {
    return { kind: 'write', side: 'own', value: state.host, expected: { own: state.host, host: state.host } };
  }
  return { kind: 'write', side: 'host', value: true, expected: { own: state.own, host: true } };
}

export function installTeamDefaultSync({
  ctx,
  settings,
  config,
  pluginEnabled = true,
  logger = ctx?.logger,
  retryDelayMs = DEFAULTS.retryDelayMs,
  maxRetryDelayMs = DEFAULTS.maxRetryDelayMs,
  retryWindowMs = DEFAULTS.retryWindowMs,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  const noop = () => {};
  if (disposedCapability(ctx, settings, config)) return noop;

  const warn = (message) => {
    try {
      logger?.warn?.(`dsh-submodel: ${message}`);
    } catch {
      // 诊断日志自身失败不得影响宿主。
    }
  };
  const write = (side, value) => side === 'host'
    ? settings.update(HOST_NS, { [HOST_FIELD]: value })
    : settings.update(OWN_NS, { [OWN_FIELD]: value });

  // 宿主在独占 HMR 事务里写配置，并在事务内同步广播 settings/document-updated。
  // 该事务用 AsyncLocalStorage 标记，定时器/nextTick/微任务/在事务内创建的消息
  // 端口都会继承这个标记，回调里直接或延后调用 settings.update 都会被拒绝
  // （HMR transactions cannot be nested）。配置热重载会重新执行 apply；若每次
  // 安装都新建端口，新端口就会继承重载事务的标记。因此端口按进程只创建一次并
  // 跨插件实例复用，所有写入都由这个干净上下文回调调度。
  const scheduler = sharedScheduler(ctx);

  let disposed = false;
  let initialized = false;
  let running = false;
  let dirty = false;
  let timer = null;
  let queued = false;
  let remainingRetryMs = Math.max(0, Number(retryWindowMs) || 0);
  let nextRetryDelay = Math.max(1, Number(retryDelayMs) || DEFAULTS.retryDelayMs);
  const retryCap = Math.max(nextRetryDelay, Number(maxRetryDelayMs) || DEFAULTS.maxRetryDelayMs);
  /** 最近一次已确认或已发起写入后的预期两侧值。 */
  let last = null;

  function clearRetry() {
    if (timer !== null) {
      try { clearTimer(timer); } catch { /* 定时器已触发或不可取消 */ }
      timer = null;
    }
  }

  function scheduleRetry() {
    if (disposed || remainingRetryMs <= 0) return false;
    clearRetry();
    const delay = Math.min(nextRetryDelay, remainingRetryMs);
    nextRetryDelay = Math.min(nextRetryDelay * 2, retryCap);
    remainingRetryMs -= delay;
    timer = setTimer(() => {
      timer = null;
      if (!disposed) trigger();
    }, delay);
    timer?.unref?.();
    return true;
  }

  function scheduleRun() {
    if (disposed || queued) return;
    queued = true;
    scheduler.port1.postMessage('run');
  }

  function trigger() {
    if (disposed) return;
    dirty = true;
    if (!running) scheduleRun();
  }

  async function run() {
    if (running || disposed) return;
    running = true;
    let steps = 0;
    try {
      while (!disposed) {
        if (++steps > 32) {
          warn('智能体团队默认值同步轮次过多，暂缓等待下一次设置变化');
          break;
        }
        dirty = false;
        clearRetry();
        const state = readState(settings);
        if (!state.ok) {
          if (!initialized) scheduleRetry();
          break;
        }
        if (!state.ready) {
          // 冷启动时 agent-team 可能尚未激活，describe() 里暂时没有它；
          // 在有限窗口内退避重试，同时任何 settings/document-updated 事件仍会再次触发。
          if (!initialized) scheduleRetry();
          break;
        }

        if (!initialized) {
          const decision = initialDecision(state, pluginEnabled);
          if (decision.kind === 'done') {
            initialized = true;
            last = { own: state.own, host: state.host };
            break;
          }
          if (decision.kind === 'park') break;
          // 在 await 之前登记期望回声值：settings.update 会在 resolve 前同步 emit。
          last = decision.expected;
          try {
            await write(decision.side, decision.value);
          } catch (error) {
            last = null;
            warn(`智能体团队默认值首次同步失败（${error?.message ?? 'unknown'}）`);
            scheduleRetry();
            break;
          }
          if (disposed) return;
          initialized = true;
          continue;
        }

        const current = { own: state.own, host: state.host };
        if (current.own === current.host) {
          last = current;
          if (dirty) continue;
          break;
        }
        if (last === null) {
          last = current;
          break;
        }
        const ownChanged = current.own !== last.own;
        const hostChanged = current.host !== last.host;
        let side;
        let value;
        if (ownChanged && !hostChanged) {
          side = 'host';
          value = current.own;
        } else if (hostChanged && !ownChanged) {
          side = 'own';
          value = current.host;
        } else if (ownChanged && hostChanged) {
          // 两侧几乎同时变化属于极端并发；以本插件侧为准，随后仍会从最新实际值收敛。
          side = 'host';
          value = current.own;
        } else {
          warn('智能体团队默认值两侧不一致且未观察到新变更，等待下一次设置变化');
          last = current;
          break;
        }
        const expected = side === 'host'
          ? { own: current.own, host: value }
          : { own: value, host: current.host };
        last = expected;
        try {
          await write(side, value);
        } catch (error) {
          const fresh = readState(settings);
          last = fresh.ok && fresh.ready ? { own: fresh.own, host: fresh.host } : null;
          dirty = false;
          warn(`智能体团队默认值同步失败（${error?.message ?? 'unknown'}）`);
          break;
        }
        if (disposed) return;
      }
    } finally {
      running = false;
      // 排队期间又来了新变化（通常是自己写入的同步回声），交给下一轮宏任务。
      if (dirty && initialized && !disposed) scheduleRun();
    }
  }

  const off = ctx.on('settings/document-updated', (ns) => {
    if (ns === OWN_NS || ns === HOST_NS) trigger();
  });
  const onPortMessage = () => {
    queued = false;
    if (!disposed && !running) void run();
  };
  scheduler.handler = onPortMessage;
  trigger();

  return () => {
    disposed = true;
    dirty = false;
    queued = false;
    clearRetry();
    if (scheduler.handler === onPortMessage) scheduler.handler = null;
    try { if (typeof off === 'function') off(); } catch { /* 已随 fiber 解绑 */ }
  };
}

function disposedCapability(ctx, settings, config) {
  if (!ctx || typeof ctx.on !== 'function') return true;
  if (!settings || typeof settings.describe !== 'function' || typeof settings.update !== 'function') return true;
  if (!config || typeof readLive(config, OWN_FIELD) !== 'boolean') return true;
  return false;
}
