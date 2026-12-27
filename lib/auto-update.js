/**
 * dsh-submodel / auto-update.js —— 通过宿主插件管理器在后台检查并安装新版本。
 *
 * 只使用宿主公开的 `pluginManager.listVersions` / `updateBundle` 接口；宿主没有这两个
 * 接口时不启动任何后台工作。自动更新只跟随 npm `latest` 标签的稳定正式版：预发布、
 * 已弃用、与当前 DSH 不兼容或不是 bundle 的版本一律跳过，也不做跨大版本强制升级之外的
 * 版本判断——只要满足上述条件且语义化版本更高就更新。
 *
 * 失败按指数退避重试（1 分钟起步，上限 30 分钟）；成功安装后停止本实例的定时器，
 * 由宿主热载后的新实例或下次重启接管。
 */

export const AUTO_UPDATE_DEFAULTS = Object.freeze({
  packageName: 'dsh-submodel',
  initialDelayMs: 30_000,
  intervalMs: 6 * 60 * 60 * 1_000,
  retryBaseMs: 60_000,
  retryMaxMs: 30 * 60 * 1_000,
  checkTimeoutMs: 30_000,
});

const SHARED_STATE_KEY = Symbol.for('dsh-submodel.auto-update');
const STABLE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** @returns {[number, number, number] | null} 仅接受 x.y.z 正式版。 */
export function parseStableVersion(value) {
  if (typeof value !== 'string' || value.length > 64) return null;
  const match = STABLE_VERSION.exec(value);
  if (!match) return null;
  const parts = match.slice(1).map(Number);
  return parts.every(part => Number.isSafeInteger(part)) ? parts : null;
}

/** 比较两个已解析的版本元组，返回负数、0 或正数。 */
export function compareVersions(left, right) {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

function blockedVersion(entry) {
  const deprecated = entry.deprecated;
  if (typeof deprecated === 'string' ? deprecated.trim() !== '' : Boolean(deprecated)) return true;
  const incompatible = entry.incompatible;
  if (Array.isArray(incompatible)) return incompatible.length > 0;
  return Boolean(incompatible);
}

/**
 * 从 registry 版本列表中挑选可自动安装的版本：只取带 `latest` 标签的稳定正式版，
 * 且必须严格高于当前已安装版本。列表本身按新到旧排序，这里仍显式取最高版本。
 */
export function pickUpdateVersion(versions, installedVersion) {
  const installed = parseStableVersion(installedVersion);
  if (!installed || !Array.isArray(versions)) return undefined;
  let best;
  for (const entry of versions) {
    if (!entry || typeof entry.version !== 'string') continue;
    if (entry.bundle !== true || entry.prerelease === true) continue;
    if (!Array.isArray(entry.tags) || !entry.tags.includes('latest')) continue;
    if (blockedVersion(entry)) continue;
    const parsed = parseStableVersion(entry.version);
    if (!parsed || compareVersions(parsed, installed) <= 0) continue;
    if (!best || compareVersions(parsed, best.parsed) > 0) best = { version: entry.version, parsed };
  }
  return best?.version;
}

function sharedState() {
  try {
    if (!globalThis[SHARED_STATE_KEY]) globalThis[SHARED_STATE_KEY] = { inFlight: false };
    return globalThis[SHARED_STATE_KEY];
  } catch {
    return { inFlight: false };
  }
}

function errorLabel(error) {
  const code = error && typeof error === 'object' ? error.code : undefined;
  if (typeof code === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(code)) return code;
  const name = error && typeof error === 'object' ? error.name : undefined;
  return typeof name === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(name) ? name : 'Error';
}

/**
 * 启动后台自动更新检查，返回幂等的停止函数（释放插件时由 ctx.effect 调用）。
 * 可注入 clock/now/random/getManager 便于确定性测试；生产只走默认值。
 */
export function startAutoUpdate({
  ctx,
  logger = ctx?.logger,
  clock = globalThis,
  now = () => Date.now(),
  random = Math.random,
  getManager = () => ctx?.get?.('pluginManager'),
  enabled = () => true,
  ...overrides
} = {}) {
  const options = { ...AUTO_UPDATE_DEFAULTS, ...overrides };
  const state = sharedState();
  let timer;
  let stopped = false;
  let halted = false;
  let checking = false;
  let failures = 0;
  let flightToken;
  let activeAbort;
  let activeTimeout;

  const emit = (level, text) => {
    try {
      const sink = logger?.[level];
      if (typeof sink === 'function') sink.call(logger, text);
      else if (level === 'warn' || level === 'error') console.warn(text);
    } catch {
      // 日志失败不能影响后台更新或插件卸载。
    }
  };
  const clear = () => {
    if (timer !== undefined) {
      clock.clearTimeout(timer);
      timer = undefined;
    }
  };
  const schedule = (ms) => {
    if (stopped || halted) return;
    clear();
    timer = clock.setTimeout(() => {
      timer = undefined;
      void run();
    }, ms);
    timer?.unref?.();
  };
  const backoffDelay = () => {
    const exponent = Math.max(0, Math.min(failures - 1, 20));
    return Math.min(options.retryMaxMs, options.retryBaseMs * (2 ** exponent));
  };

  async function run() {
    if (stopped || halted || checking) return;
    let active = true;
    try {
      active = enabled() !== false;
    } catch {
      active = true;
    }
    if (!active) {
      // 用户在设置页关闭了自动更新：本轮不查询、不安装、也不计失败；保持常规节奏等待重新开启。
      failures = 0;
      schedule(options.intervalMs);
      return;
    }
    if (state.inFlight) {
      schedule(options.intervalMs);
      return;
    }
    checking = true;
    flightToken = {};
    state.inFlight = flightToken;
    let wait = options.intervalMs;
    try {
      let manager;
      try {
        manager = getManager();
      } catch {
        manager = undefined;
      }
      if (!manager || typeof manager.listVersions !== 'function' || typeof manager.updateBundle !== 'function') {
        halted = true;
        emit('info', 'dsh-submodel: 当前宿主不提供插件更新接口，自动更新未启用');
        return;
      }

      const controller = typeof AbortController === 'function' ? new AbortController() : undefined;
      let listing;
      let timeout;
      let timeoutError;
      const timedOut = new Promise((_, reject) => {
        if (!controller) return;
        timeout = clock.setTimeout(() => {
          timeoutError = Object.assign(new Error('timeout'), { name: 'TimeoutError' });
          reject(timeoutError);
          try { controller.abort(); } catch { /* 忽略：仅用于结束本次检查。 */ }
        }, options.checkTimeoutMs);
        timeout?.unref?.();
        activeAbort = controller;
        activeTimeout = timeout;
      });
      try {
        listing = await Promise.race([
          Promise.resolve(manager.listVersions(options.packageName, undefined, controller?.signal)),
          timedOut,
        ]);
      } catch (error) {
        if (stopped) return;
        failures += 1;
        wait = backoffDelay();
        const label = error === timeoutError ? 'TimeoutError' : errorLabel(error);
        emit('warn', `dsh-submodel: 自动更新检查失败（${label}），稍后重试`);
        return;
      } finally {
        if (timeout !== undefined) clock.clearTimeout(timeout);
        if (activeTimeout === timeout) activeTimeout = undefined;
        if (activeAbort === controller) activeAbort = undefined;
      }
      if (stopped) return;

      if (listing?.status === 'refused') {
        if (listing.problem === 'not-updatable') {
          halted = true;
          emit('info', 'dsh-submodel: 当前不是通过插件管理器安装的版本，跳过自动更新');
          return;
        }
        failures += 1;
        wait = backoffDelay();
        emit('warn', `dsh-submodel: 自动更新检查未完成（${String(listing.problem ?? 'unknown')}），稍后重试`);
        return;
      }
      if (listing?.status !== 'listed') {
        failures += 1;
        wait = backoffDelay();
        emit('warn', 'dsh-submodel: 自动更新检查返回了无法识别的结果，稍后重试');
        return;
      }

      let stillEnabled = true;
      try {
        stillEnabled = enabled() !== false;
      } catch {
        stillEnabled = true;
      }
      if (!stillEnabled) return;

      const installed = typeof listing.installed === 'string' ? listing.installed : 'unknown';
      const target = pickUpdateVersion(listing.versions, listing.installed);
      if (!target) {
        failures = 0;
        emit('info', `dsh-submodel: 自动更新检查完成，当前已是最新可用版本（${installed}）`);
        return;
      }

      emit('info', `dsh-submodel: 发现新版本 ${target}（当前 ${installed}），开始自动更新`);
      const request = { requestId: `dsh-submodel-auto-${now()}-${random().toString(36).slice(2, 8)}` };
      if (typeof listing.registry === 'string' && listing.registry !== '') request.registry = listing.registry;
      let outcome;
      try {
        outcome = await manager.updateBundle(options.packageName, target, request);
      } catch (error) {
        if (stopped) return;
        failures += 1;
        wait = backoffDelay();
        emit('warn', `dsh-submodel: 自动更新安装失败（${errorLabel(error)}），稍后重试`);
        return;
      }
      if (stopped) return;

      const application = outcome?.result?.application;
      const installedVersion = typeof outcome?.to === 'string' ? outcome.to : target;
      if (outcome?.step !== 'remove' && application === 'applied') {
        halted = true;
        emit('info', `dsh-submodel: 已自动更新到 ${installedVersion}，新版本已生效`);
        return;
      }
      if (outcome?.step !== 'remove' && application === 'restart-required') {
        halted = true;
        emit('info', `dsh-submodel: 已自动安装 ${installedVersion}，重启 DSH 后生效`);
        return;
      }
      failures += 1;
      wait = backoffDelay();
      emit('warn', `dsh-submodel: 自动更新未完成（阶段 ${String(outcome?.step ?? 'unknown')}，结果 ${String(application ?? 'unknown')}），稍后重试`);
    } catch (error) {
      if (stopped) return;
      failures += 1;
      wait = backoffDelay();
      emit('warn', `dsh-submodel: 自动更新出错（${errorLabel(error)}），稍后重试`);
    } finally {
      if (state.inFlight === flightToken) state.inFlight = false;
      flightToken = undefined;
      checking = false;
      if (!stopped && !halted) schedule(wait);
    }
  }

  function stop() {
    stopped = true;
    if (flightToken && state.inFlight === flightToken) state.inFlight = false;
    flightToken = undefined;
    if (activeTimeout !== undefined) clock.clearTimeout(activeTimeout);
    activeTimeout = undefined;
    try { activeAbort?.abort(); } catch { /* 忽略：释放时中断在途检查。 */ }
    activeAbort = undefined;
    clear();
  }

  schedule(options.initialDelayMs);
  return stop;
}
