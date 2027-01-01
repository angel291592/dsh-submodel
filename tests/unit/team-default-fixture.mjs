/**
 * team-default-fixture.mjs —— 「自动开启智能体团队」双向同步的确定性单元测试。
 *
 * 不联网、不启动宿主、不读写真实 profile。假 settings 严格模拟宿主时序：
 * describe() 配置变化时同步 emit；update() 在 Promise resolve 之前同步 emit；
 * update() 内的变更事务用 AsyncLocalStorage 标记（同宿主 HMR），任何直接或
 * 经定时器继承该上下文的重入写入都会被拒绝。
 *
 * 用法：node tests/unit/team-default-fixture.mjs [lib 目录，默认 ./lib]
 */
import { pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';

const here = dirname(fileURLToPath(import.meta.url));
const libDir = resolve(process.cwd(), process.argv[2] ?? resolve(here, '..', '..', 'lib'));
const teamDefault = await import(pathToFileURL(resolve(libDir, 'team-default.js')).href);
const entry = await import(pathToFileURL(resolve(libDir, 'index.js')).href);
const { OWN_NS, HOST_NS, OWN_FIELD, HOST_FIELD } = teamDefault;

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
const flush = async (turns = 30) => {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
    await new Promise((resolve) => setImmediate(resolve));
  }
};

function makeClock() {
  const handles = [];
  const setTimer = (fn, delay) => {
    const handle = {
      delay, fn, cleared: false, unrefed: false,
      unref() { this.unrefed = true; },
    };
    handles.push(handle);
    return handle;
  };
  const clearTimer = (handle) => { if (handle) handle.cleared = true; };
  const active = () => handles.filter((handle) => !handle.cleared);
  return {
    handles, setTimer, clearTimer, active,
    async fireNext() {
      const handle = active()[0];
      if (!handle) return false;
      handle.cleared = true;
      handle.fn();
      await flush();
      return true;
    },
  };
}

function makeWorld({
  ownUser = {}, hostUser = {}, ownPresent = true, hostPresent = true,
  ownDefault = true, hostDefault = false,
} = {}) {
  const warnings = [];
  const listeners = new Map();
  const ctx = {
    logger: { info() {}, warn(message) { warnings.push(message); }, error() {} },
    on(event, callback) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(callback);
      return () => listeners.get(event)?.delete(callback);
    },
    emit(event, ...args) {
      for (const callback of [...(listeners.get(event) ?? [])]) callback(...args);
    },
    listenerCount(event) { return listeners.get(event)?.size ?? 0; },
    get(name) {
      return name === 'hmr' ? { executing: hmrTransaction } : undefined;
    },
  };
  const users = { own: { ...ownUser }, host: { ...hostUser } };
  const present = { own: ownPresent, host: hostPresent };
  const previousRaw = new Map();
  const writes = [];
  let revision = 0;
  let describeThrows = false;
  let failNext = false;
  let deferNext = false;
  const hmrTransaction = new AsyncLocalStorage();
  const pendingWrites = [];

  const rowOf = (side) => ({
    ns: side === 'own' ? OWN_NS : HOST_NS,
    value: side === 'own'
      ? { autoEnableTeam: ownDefault, autoUpdate: true, ...users.own }
      : { defaultEnabled: hostDefault, ...users.host },
    base: side === 'own'
      ? { autoEnableTeam: ownDefault, autoUpdate: true }
      : { defaultEnabled: hostDefault },
    user: { ...users[side] },
    revision,
  });

  function describe() {
    if (describeThrows) throw new Error('settings service not ready');
    const rows = [];
    const changed = [];
    for (const side of ['own', 'host']) {
      if (!present[side]) continue;
      const row = rowOf(side);
      const raw = JSON.stringify({ value: row.value, user: row.user, base: row.base });
      rows.push(row);
      if (previousRaw.get(row.ns) !== raw) {
        previousRaw.set(row.ns, raw);
        changed.push(row.ns);
      }
    }
    revision += 1;
    for (const ns of changed) ctx.emit('settings/document-updated', ns, revision);
    return rows;
  }

  function update(ns, patch) {
    if (hmrTransaction.getStore()) throw new Error('HMR transactions cannot be nested');
    writes.push({ ns, patch: { ...patch } });
    if (failNext) {
      failNext = false;
      return Promise.reject(new Error('simulated write failure'));
    }
    const side = ns === OWN_NS ? 'own' : ns === HOST_NS ? 'host' : null;
    if (!side || !present[side]) return Promise.reject(new Error(`unknown or inactive namespace ${ns}`));
    Object.assign(users[side], patch);
    hmrTransaction.run(true, () => { describe(); });
    if (deferNext) {
      deferNext = false;
      return new Promise((resolveWrite) => pendingWrites.push(resolveWrite));
    }
    return Promise.resolve();
  }

  const settings = { describe, update };
  return {
    ctx, settings, warnings, writes,
    get own() { return present.own ? (users.own.autoEnableTeam ?? ownDefault) : undefined; },
    get host() { return present.host ? (users.host.defaultEnabled ?? hostDefault) : undefined; },
    setUser(side, patch) {
      Object.assign(users[side], patch);
      describe();
    },
    addHost() { present.host = true; describe(); },
    addOwn() { present.own = true; describe(); },
    failNextWrite() { failNext = true; },
    deferNextWrite() { deferNext = true; },
    pendingCount() { return pendingWrites.length; },
    resolveWrites() { for (const resolveWrite of pendingWrites.splice(0)) resolveWrite(); },
    breakDescribe(value) { describeThrows = value; },
  };
}

function install(world, options = {}) {
  return teamDefault.installTeamDefaultSync({
    ctx: world.ctx,
    settings: world.settings,
    config: { autoEnableTeam: true },
    logger: world.ctx.logger,
    ...options,
  });
}

await check('常量：本插件字段与宿主字段命名稳定', () => {
  assertEqual([OWN_NS, HOST_NS, OWN_FIELD, HOST_FIELD], ['submodel', 'agent-team', 'autoEnableTeam', 'defaultEnabled']);
});

await check('新装默认：双方都只是默认值且不一致 → 只写宿主开启一次，回声不写回', async () => {
  const world = makeWorld();
  const dispose = install(world);
  await flush();
  assertEqual(world.writes, [{ ns: HOST_NS, patch: { defaultEnabled: true } }]);
  assertEqual([world.own, world.host], [true, true]);
  await flush(50);
  assertEqual(world.writes.length, 1, '自身写入的回声不得产生额外写入');
  assertEqual(world.warnings, []);
  dispose();
});

await check('启动对账：双方已一致（都开或都关）→ 不写任何一边', async () => {
  const open = makeWorld({ hostUser: { defaultEnabled: true } });
  const closeOpen = install(open);
  await flush();
  assertEqual(open.writes, []);
  closeOpen();
  const closed = makeWorld({ ownUser: { autoEnableTeam: false }, hostUser: { defaultEnabled: false } });
  const closeClosed = install(closed);
  await flush();
  assertEqual(closed.writes, []);
  closeClosed();
});

await check('启动对账：本插件补丁已显式落盘优先于宿主显式值', async () => {
  const world = makeWorld({
    ownUser: { autoEnableTeam: false },
    hostUser: { defaultEnabled: true },
  });
  const dispose = install(world);
  await flush();
  assertEqual(world.writes, [{ ns: HOST_NS, patch: { defaultEnabled: false } }]);
  assertEqual([world.own, world.host], [false, false]);
  dispose();
});

await check('启动对账：仅宿主补丁显式关过 → 尊重宿主并写回本插件，使用户看到真实状态', async () => {
  const world = makeWorld({ hostUser: { defaultEnabled: false } });
  const dispose = install(world);
  await flush();
  assertEqual(world.writes, [{ ns: OWN_NS, patch: { autoEnableTeam: false } }]);
  assertEqual([world.own, world.host], [false, false]);
  assertEqual(world.warnings, []);
  dispose();
});

await check('启动对账：旧版补丁含其他字段但没有 autoEnableTeam → 仍按新装默认开启', async () => {
  const world = makeWorld({
    ownUser: { autoUpdate: false, watchdog: { mode: 'off' } },
    hostUser: {},
  });
  const dispose = install(world);
  await flush();
  assertEqual(world.writes, [{ ns: HOST_NS, patch: { defaultEnabled: true } }]);
  assertEqual([world.own, world.host], [true, true]);
  dispose();
});

await check('运行时：本插件改 false / true → 宿主跟随，自身回声不反向写回', async () => {
  const world = makeWorld({ hostUser: { defaultEnabled: true } });
  const dispose = install(world);
  await flush();
  world.writes.length = 0;
  world.setUser('own', { autoEnableTeam: false });
  await flush();
  assertEqual(world.writes, [{ ns: HOST_NS, patch: { defaultEnabled: false } }]);
  assertEqual([world.own, world.host], [false, false]);
  world.writes.length = 0;
  world.setUser('own', { autoEnableTeam: true });
  await flush();
  assertEqual(world.writes, [{ ns: HOST_NS, patch: { defaultEnabled: true } }]);
  assertEqual([world.own, world.host], [true, true]);
  dispose();
});

await check('宿主禁止嵌套 HMR 写入：设置事件在本侧 update 回调栈内同步到达时，写回宿主延后到栈退出之后', async () => {
  const world = makeWorld({ hostUser: { defaultEnabled: true } });
  const dispose = install(world);
  await flush();
  world.writes.length = 0;
  const ownUpdate = world.settings.update(OWN_NS, { autoEnableTeam: false });
  assertEqual(world.writes, [{ ns: OWN_NS, patch: { autoEnableTeam: false } }],
    '事件回调内不得同步发起第二次 settings.update（否则 HMR 嵌套直接失败）');
  await ownUpdate;
  await flush();
  assertEqual(world.warnings, []);
  assertEqual(world.writes.filter((write) => write.ns === HOST_NS),
    [{ ns: HOST_NS, patch: { defaultEnabled: false } }]);
  assertEqual([world.own, world.host], [false, false]);
  dispose();
});

await check('运行时：宿主菜单改 false / true → 本插件跟随，自身回声不重复写', async () => {
  const world = makeWorld({ hostUser: { defaultEnabled: true } });
  const dispose = install(world);
  await flush();
  world.writes.length = 0;
  world.setUser('host', { defaultEnabled: false });
  await flush();
  assertEqual(world.writes, [{ ns: OWN_NS, patch: { autoEnableTeam: false } }]);
  assertEqual([world.own, world.host], [false, false]);
  world.writes.length = 0;
  world.setUser('host', { defaultEnabled: true });
  await flush();
  assertEqual(world.writes, [{ ns: OWN_NS, patch: { autoEnableTeam: true } }]);
  assertEqual([world.own, world.host], [true, true]);
  dispose();
});

await check('回声竞态：宿主 false→写本插件 false 尚未返回时宿主又改 true → 最终仍为 true', async () => {
  const world = makeWorld({ hostUser: { defaultEnabled: true } });
  const dispose = install(world);
  await flush();
  world.writes.length = 0;
  world.deferNextWrite();
  world.setUser('host', { defaultEnabled: false });
  await flush();
  assertEqual(world.pendingCount(), 1, '第一次反向同步应停在未返回的写入上');
  assertEqual(world.writes, [{ ns: OWN_NS, patch: { autoEnableTeam: false } }]);
  world.setUser('host', { defaultEnabled: true });
  world.resolveWrites();
  await flush(50);
  assertEqual([world.own, world.host], [true, true], '最终必须收敛到宿主后一次操作的 true');
  // 第一次写回落盘后，宿主的新值 true 成为最新意图，插件把自己的值也拉回 true；
  // 关键是不允许迟到/陈旧的 false 回声把宿主再写回 false。方向不限定，只要求写的是 true。
  const lastWrite = world.writes[world.writes.length - 1];
  assertEqual(lastWrite.patch, lastWrite.ns === HOST_NS ? { defaultEnabled: true } : { autoEnableTeam: true });
  assert(!world.writes.slice(1).some((write) => Object.values(write.patch).includes(false)), '不得再写任何 false');
  dispose();
});

await check('快速连续切换：本插件 false→true（写入未返回）→ 最终双方回到 true', async () => {
  const world = makeWorld({ hostUser: { defaultEnabled: true } });
  const dispose = install(world);
  await flush();
  world.writes.length = 0;
  world.deferNextWrite();
  world.setUser('own', { autoEnableTeam: false });
  await flush();
  assertEqual(world.pendingCount(), 1);
  world.setUser('own', { autoEnableTeam: true });
  world.resolveWrites();
  await flush(50);
  assertEqual([world.own, world.host], [true, true]);
  assertEqual(world.writes, [
    { ns: HOST_NS, patch: { defaultEnabled: false } },
    { ns: HOST_NS, patch: { defaultEnabled: true } },
  ]);
  dispose();
});

await check('快速连续切换：同步更新（不等待微任务）连续翻转也收敛到最后一次', async () => {
  const world = makeWorld({ hostUser: { defaultEnabled: true } });
  const dispose = install(world);
  await flush();
  world.writes.length = 0;
  world.setUser('own', { autoEnableTeam: false });
  world.setUser('own', { autoEnableTeam: true });
  world.setUser('own', { autoEnableTeam: false });
  await flush(60);
  assertEqual([world.own, world.host], [false, false]);
  assert(world.writes.length <= 4, `不得因回声写入次数失控，实际 ${world.writes.length} 次`);
  dispose();
});

await check('写入失败：不抛、不空转，下一次相关变化仍能恢复同步', async () => {
  const world = makeWorld({ hostUser: { defaultEnabled: true } });
  const dispose = install(world);
  await flush();
  world.writes.length = 0;
  world.failNextWrite();
  world.setUser('host', { defaultEnabled: false });
  await flush(50);
  assertEqual(world.warnings.length, 1, '一次失败只记一条诊断');
  assert(world.warnings[0].includes('同步失败'), '诊断应指出同步失败');
  assertEqual([world.own, world.host], [true, false], '写入失败时状态保持实际值');
  assertEqual(world.writes.length, 1, '失败后不得自动空转重试');
  world.setUser('host', { defaultEnabled: true });
  await flush(20);
  world.writes.length = 0;
  world.setUser('host', { defaultEnabled: false });
  await flush(30);
  assertEqual([world.own, world.host], [false, false]);
  assertEqual(world.writes, [{ ns: OWN_NS, patch: { autoEnableTeam: false } }]);
  dispose();
});

await check('能力降级：缺 settings / 缺接口 / 缺字段 / 缺 ctx.on 均返回 noop 且不抛', async () => {
  for (const [label, args] of [
    ['缺 settings', { ctx: makeWorld().ctx, settings: undefined, config: { autoEnableTeam: true } }],
    ['缺 update', { ctx: makeWorld().ctx, settings: { describe: () => [] }, config: { autoEnableTeam: true } }],
    ['缺 describe', { ctx: makeWorld().ctx, settings: { update: async () => {} }, config: { autoEnableTeam: true } }],
    ['缺字段', { ctx: makeWorld().ctx, settings: makeWorld().settings, config: {} }],
    ['缺 ctx.on', { ctx: {}, settings: makeWorld().settings, config: { autoEnableTeam: true } }],
  ]) {
    const dispose = teamDefault.installTeamDefaultSync(args);
    assertEqual(typeof dispose, 'function', `${label} 仍返回可调用清理器`);
    assertEqual(dispose(), undefined, `${label} 清理器幂等且不抛`);
  }
});

await check('打断 describe：不抛错、无写入，服务恢复并产生事件后仍可完成首次对账', async () => {
  const world = makeWorld();
  world.breakDescribe(true);
  const dispose = install(world);
  await flush();
  assertEqual(world.writes, []);
  world.breakDescribe(false);
  world.ctx.emit('settings/document-updated', HOST_NS, 1);
  await flush(40);
  assertEqual(world.writes, [{ ns: HOST_NS, patch: { defaultEnabled: true } }]);
  assertEqual([world.own, world.host], [true, true]);
  dispose();
});

await check('配置热重载：apply 在宿主 HMR 事务内重新执行后，事件同步仍能写回宿主', async () => {
  teamDefault.resetTeamDefaultSchedulerForTests();
  const world = makeWorld({ hostUser: { defaultEnabled: true } });
  const first = install(world);
  await flush();
  world.writes.length = 0;
  first();
  let dispose;
  world.ctx.get('hmr').executing.run(true, () => {
    dispose = install(world);
  });
  await flush(60);
  assertEqual(world.warnings, []);
  world.setUser('own', { autoEnableTeam: false });
  await flush(60);
  assertEqual(world.writes, [{ ns: HOST_NS, patch: { defaultEnabled: false } }]);
  assertEqual([world.own, world.host], [false, false]);
  assertEqual(world.warnings, [], '重载后不得出现 HMR 嵌套写入警告');
  dispose();
});

await check('运行期首次安装：模块在 HMR 事务内首次 apply 时也能退出事务上下文完成同步', async () => {
  teamDefault.resetTeamDefaultSchedulerForTests();
  const world = makeWorld();
  let dispose;
  world.ctx.get('hmr').executing.run(true, () => {
    dispose = install(world);
  });
  await flush(60);
  assertEqual(world.writes, [{ ns: HOST_NS, patch: { defaultEnabled: true } }]);
  assertEqual([world.own, world.host], [true, true]);
  assertEqual(world.warnings, []);
  dispose();
  teamDefault.resetTeamDefaultSchedulerForTests();
});

await check('冷启动缺宿主：100ms 起指数退避、单次上限 2s、总窗口 30s 且定时器 unref，耗尽后不再空转', async () => {
  const clock = makeClock();
  const world = makeWorld({ hostPresent: false });
  const dispose = install(world, { setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  await flush();
  assertEqual(world.writes, [], '宿主任命名空间未激活时不得写入');
  const delays = [];
  let guard = 0;
  while (clock.active().length > 0 && guard < 200) {
    guard += 1;
    delays.push(clock.active()[0].delay);
    assert(await clock.fireNext(), '应能触发下一次重试');
  }
  assertEqual(delays.slice(0, 8), [100, 200, 400, 800, 1600, 2000, 2000, 2000]);
  assertEqual(delays.reduce((sum, delay) => sum + delay, 0), 30000, '总重试窗口应恰好 30s');
  assert(clock.handles.every((handle) => handle.unrefed), '所有重试定时器都必须 unref');
  assertEqual(clock.active().length, 0);
  assertEqual(world.writes, []);
  assertEqual(world.warnings, []);
  dispose();
});

await check('冷启动缺宿主：等待期间宿主晚到并广播事件 → 立即完成首次对账并清掉重试定时器', async () => {
  const clock = makeClock();
  const world = makeWorld({ hostPresent: false });
  const dispose = install(world, { setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  await flush();
  assertEqual(clock.active().length, 1);
  world.addHost();
  await flush(40);
  assertEqual(world.writes, [{ ns: HOST_NS, patch: { defaultEnabled: true } }]);
  assertEqual([world.own, world.host], [true, true]);
  assertEqual(clock.active().length, 0, '对账成功后不得留下重试定时器');
  dispose();
});

await check('冷启动：窗口耗尽后事件仍可触发首次对账', async () => {
  const clock = makeClock();
  const world = makeWorld({ hostPresent: false });
  const dispose = install(world, { setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  await flush();
  while (await clock.fireNext()) { /* 耗尽窗口 */ }
  assertEqual(clock.active().length, 0);
  world.addHost();
  await flush(40);
  assertEqual(world.writes, [{ ns: HOST_NS, patch: { defaultEnabled: true } }]);
  dispose();
});

await check('dispose：清掉重试定时器、取消事件订阅，之后宿主事件不再触发写入', async () => {
  const clock = makeClock();
  const world = makeWorld({ hostPresent: false });
  const dispose = install(world, { setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  await flush();
  assertEqual(world.ctx.listenerCount('settings/document-updated'), 1);
  assertEqual(clock.active().length, 1);
  dispose();
  assert(clock.handles.every((handle) => handle.cleared), 'dispose 必须清理所有待触发定时器');
  assertEqual(world.ctx.listenerCount('settings/document-updated'), 0);
  world.addHost();
  await flush();
  assertEqual(world.writes, [], 'dispose 后不得再写入');
  dispose();
});

await check('pluginEnabled=false 且双方都只是默认 → 不开启宿主团队；普通事件也不触发写入', async () => {
  const world = makeWorld();
  const dispose = install(world, { pluginEnabled: false });
  await flush();
  assertEqual(world.writes, []);
  assertEqual([world.own, world.host], [true, false]);
  world.setUser('own', { autoUpdate: false });
  await flush();
  assertEqual(world.writes, []);
  dispose();
});

await check('pluginEnabled=false 但本插件显式值仍同步；只有宿主显式值时不镜像也不打开', async () => {
  const explicit = makeWorld({
    ownUser: { autoEnableTeam: false },
    hostUser: { defaultEnabled: true },
  });
  const closeExplicit = install(explicit, { pluginEnabled: false });
  await flush();
  assertEqual(explicit.writes, [{ ns: HOST_NS, patch: { defaultEnabled: false } }]);
  assertEqual([explicit.own, explicit.host], [false, false]);
  closeExplicit();
  const hostOnly = makeWorld({ hostUser: { defaultEnabled: false } });
  const closeHostOnly = install(hostOnly, { pluginEnabled: false });
  await flush();
  assertEqual(hostOnly.writes, [], '停用插件时不应把宿主选择镜像成本插件配置');
  assertEqual([hostOnly.own, hostOnly.host], [true, false]);
  closeHostOnly();
});

await check('真实入口接线：settings 注入回调注册两个清理器；enabled=false 也挂载同步但按规则不写', async () => {
  for (const enabled of [true, false]) {
    const world = makeWorld();
    const injected = [];
    const topEffects = [];
    const configured = [];
    const ctx = {
      logger: { info() {}, warn() {}, error() {} },
      tools: { get: () => undefined, register: () => () => {}, guard: () => () => {} },
      systemPrompt: { section: () => () => {}, getSectionOrder: () => 600 },
      on: () => () => {},
      get: () => undefined,
      effect: (fn) => { topEffects.push(fn); return () => {}; },
      inject: (names, callback) => {
        injected.push(names);
        const bound = {
          settings: {
            configure: (options) => { configured.push(options); return () => {}; },
            ...world.settings,
          },
          effect: (fn) => { injected.boundEffects = [...(injected.boundEffects ?? []), fn]; return () => {}; },
          on: world.ctx.on,
          logger: world.ctx.logger,
        };
        callback(bound);
      },
    };
    entry.apply(ctx, entry.Config({ enabled }));
    assertEqual(injected[0], ['settings']);
    assertEqual(injected.boundEffects?.length, 2, '原自动配置清理器 + 新团队默认值同步清理器');
    const stopConfig = injected.boundEffects[0]();
    assertEqual(configured, [{ auto: false }]);
    assert(typeof stopConfig === 'function');
    const stopSync = injected.boundEffects[1]();
    await flush(60);
    assert(typeof stopSync === 'function');
    assertEqual(world.writes, enabled ? [{ ns: HOST_NS, patch: { defaultEnabled: true } }] : [],
      enabled ? 'enabled=true 时真实入口应触发安装默认开启' : 'enabled=false 时真实入口只挂载，不写宿主');
    stopSync();
    stopConfig();
    for (const effect of topEffects) { try { effect(); } catch { /* 命令行 fake 的定时器清理无需断言 */ } }
  }
});

const failed = results.filter((row) => !row.ok);
console.log(JSON.stringify({ total: results.length, failed: failed.length, results }, null, 2));
if (failed.length > 0) process.exitCode = 1;
