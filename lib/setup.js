import { CONFIG_ENTRY, SETUP_FIELDS, executorConfigured, settingOps } from './config.js';
import {
  HOST_SELECTION_ENTRY_ID,
  SETUP_TOOL_NAME,
  buildSetupQuestions,
  composeNextHostConfig,
  composeNextPluginConfig,
  deriveSetupCandidates,
  parseSetupAnswers,
  roleOf,
} from './policy.js';

const MANUAL_CONFIG = [
  '在插件页选择执行模型即可：页面会自动把它加入「子代理」的允许列表。',
  '没有设置页面时，可以按维护文档分别配置这两行：',
  '',
  '- id: subagent-model-selection-settings',
  '  config:',
  '    enabled: true',
  '    allowedModels:',
  '      - { provider: your-provider, model: your-model }',
  '- id: submodel',
  '  config:',
  '    modelGroups:',
  '      executors:',
  '        - { provider: your-provider, model: your-model, note: "日常执行", reasoningEffort: "" }',
  '      experts: []',
].join('\n');

async function collectRoutes(llm, signal) {
  const pack = [];
  const providers = llm.listProviders();
  for (const { id: provider } of providers) {
    signal?.throwIfAborted();
    try {
      const models = await llm.listModels(provider, signal);
      for (const model of models) {
        if (!model.id) continue;
        pack.push({ provider, model: model.id, name: model.name ?? '' });
      }
    } catch {
      signal?.throwIfAborted();
    }
  }
  return pack;
}

function readableRow(rows, ns) {
  const row = rows.find(item => item.ns === ns);
  return Number.isSafeInteger(row?.revision) && row.value && typeof row.value === 'object' ? row : undefined;
}

function unavailable(reason) {
  return `${reason}\n\n${MANUAL_CONFIG}`;
}

const REOPEN = '设置已在别处更新。请重新打开设置后确认修改。';
// 只在配置成功写回后出现；失败、冲突、拒绝授权与重开等路径都不带这一行。
const STAR_HINT = '如果它以后帮你省下了 token，欢迎到仓库点个 star：https://github.com/angel291592/dsh-submodel';

/** 选模型即授权：偏好与宿主授权同一批写入，各自带自己的修订号护栏。 */
export function createSetupTool({ ctx, config, logger }) {
  let asking = false;

  async function run(exec) {
    const { agent, signal } = exec;
    const settings = ctx.get('settings');
    const llm = ctx.get('llm');
    const userQuestions = ctx.get('userQuestions');
    if (!settings?.writable || !llm || !userQuestions) return unavailable('当前无法自动保存设置。');

    let pack;
    let rows;
    try {
      pack = await collectRoutes(llm, signal);
      rows = settings.describe();
    } catch {
      return unavailable('暂时无法读取模型或设置。');
    }
    if (executorConfigured(config)) return REOPEN;
    const preferences = readableRow(rows, CONFIG_ENTRY);
    const host = readableRow(rows, HOST_SELECTION_ENTRY_ID);
    if (!preferences) return unavailable('当前找不到可写的插件设置。');
    if (pack.length === 0) return unavailable('暂时没有可选模型。请先在模型设置中添加模型。');

    const candidates = deriveSetupCandidates(pack, host?.value);
    const questions = buildSetupQuestions(candidates);
    let parsed;
    try {
      const result = await userQuestions.ask({ questions, agent, signal });
      parsed = parseSetupAnswers(result?.answers, candidates);
    } catch {
      return unavailable('模型选择未完成。');
    }
    if (!parsed.ok) return unavailable('请重新选择一个有效的执行模型。');

    for (const route of parsed.customRoutes) {
      try {
        const model = await llm.resolveModelInfo(route.provider, route.model, signal);
        if (model == null) return unavailable('找不到所填模型。');
      } catch {
        return unavailable('暂时无法验证所填模型。');
      }
    }

    // 选模型即授权：不再单独问一次，直接与偏好同一批写入宿主授权行。
    let hostNote;
    if (!host) {
      hostNote = '授权未写入。请在「子代理」设置手动允许所选模型。';
    } else {
      try {
        const allowed = composeNextHostConfig(host.value, [parsed.executor, ...parsed.experts]);
        await settings.mutate(HOST_SELECTION_ENTRY_ID, settingOps(['enabled', 'allowedModels'], allowed), host.revision);
        hostNote = '已保存授权。授权对新会话生效。';
      } catch (error) {
        logger?.warn?.('dsh-submodel: setup authorization write refused');
        hostNote = error?.code === 'SETTINGS_CONFLICT'
          ? `授权未写入。${REOPEN}`
          : '授权未写入。请在「子代理」设置手动允许所选模型。';
      }
    }

    if (signal?.aborted) return `插件设置尚未保存。${hostNote}`;
    try {
      const next = composeNextPluginConfig(preferences.value, parsed);
      await settings.mutate(CONFIG_ENTRY, settingOps(SETUP_FIELDS, next), preferences.revision);
    } catch (error) {
      logger?.warn?.('dsh-submodel: setup preference write refused');
      const reason = error?.code === 'SETTINGS_CONFLICT' ? REOPEN : '插件设置未保存。请重试。';
      return `${reason}${hostNote}`;
    }
    return `已保存模型选择。新会话使用此配置。${hostNote}\n\n${STAR_HINT}`;
  }

  return {
    name: SETUP_TOOL_NAME,
    description: 'Set the execution and expert models for new sessions; the selected models are authorized for subagents at the same time.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
    async execute(_args, exec) {
      if (!exec?.agent || roleOf(exec.agent) !== 'root') throw new Error('Only the main conversation can configure delegation.');
      if (executorConfigured(config)) return REOPEN;
      if (asking) return '配置进行中，请先回答当前问题。';
      asking = true;
      try {
        return await run(exec);
      } finally {
        asking = false;
      }
    },
  };
}
