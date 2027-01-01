window.__ModuleLoader__.load({
  id: 'dsh-submodel',
  factory(require) {
    const { createElement: element, useEffect, useId, useRef, useState, useSyncExternalStore } = require('react');
    const namespace = 'submodel.settings';
    const dictionaries = {
      en: {
        loading: 'Loading settings…', unavailable: 'Settings are unavailable in this profile.',
        overview: 'At a glance', routine: 'Everyday tasks', hard: 'Difficult problems', notChosen: 'Not chosen yet', optionalNone: 'None (optional)',
        backups: '{count} more after it',
        needExecutor: 'Add a cost-effective model first. Without one, the main model cannot hand off everyday tasks.',
        needAccess: 'Models not yet allowed for subagents: {count}. Allow them under Plugins → Subagent; new conversations pick up the change.',
        needAccessOff: 'Model selection is off in Subagent settings, so chosen models cannot be used yet ({count}). Turn it on under Plugins → Subagent and allow them; new conversations pick up the change.',
        unavailableSaved: 'Saved models unavailable right now: {count}. Keep them or remove them below.',
        fixNumbers: 'Some highlighted numbers below are out of range. Fix them before saving.',
        staleDraft: 'This draft is based on older settings. Choose “Load saved settings and review draft” below, then save.',
        readySaved: 'Ready. New conversations use these settings.', readyDraft: 'Ready to save. New conversations use these settings once saved.',
        readOnly: 'These settings are read-only.', loadFailed: 'Could not load settings.', retry: 'Try again',
        reconnect: 'Connection refreshed. This draft was written on the previous connection — review it before saving.',
        saving: 'Saving…', saved: 'Saved. New conversations will use these settings.',
        grantFailed: 'Model added, but allowing it for subagents did not go through. It is already allowed the next time this page loads; you can also allow it under Plugins → Subagent.',
        offline: 'Not connected to the background service. Reconnecting…',
        pending: 'Unsaved changes', saveFailed: 'Could not save settings. Try again.', transport: 'Connection lost. Please try again.',
        invalid: 'Some numbers are out of range. Fix the highlighted fields, then save.',
        conflict: 'Settings changed elsewhere. Choose “Load saved settings and review draft”, then save.',
        retain: 'Load saved settings and review draft', review: 'Saved settings reloaded. Review the draft before saving again.',
        reviewOverlap: 'The same settings changed elsewhere. Saving will replace those changes with the draft shown here.',
        noChanges: 'The latest settings already match your draft.',
        discard: 'Discard draft', save: 'Save settings',
        authorization: 'Allow models separately under Plugins → Subagent. Authorization applies to new conversations.',
        notAuthorized: 'Authorization needed', unavailableModel: 'Saved choice (currently unavailable)', unavailableChip: 'Unavailable',
        directoryLoading: 'Loading available models…', directoryFailed: 'Some models could not be loaded.', directoryFailedAll: 'Could not load the model list.',
        noModels: 'There are no available models.', noModelsHelp: 'No models are available yet. Connect a model provider in DSH, then reload the model list.',
        noMoreModels: 'Every available model is already in this group', retryCatalog: 'Reload model list',
        models: 'Delegation models', orderHelp: 'Put your usual choice first. The main model sees this order, your notes and each model\'s recommended reasoning effort. It uses the recommendation by default and may deviate only with a specific, clear reason.',
        executors: 'Cost-effective models', experts: 'Expert models',
        executorHelp: 'For routine work such as reading files and checking results.', expertHelp: 'For difficult decisions and problems that need stronger reasoning.',
        primary: 'Usual starting point',
        emptyExecutors: 'No cost-effective model yet. Pick one below so the main model can hand off everyday tasks.',
        emptyExperts: 'No expert model yet. This group can stay empty; add one when difficult problems should go to a stronger model.',
        chooseModel: 'Choose a model', addExecutor: 'Add a cost-effective model', addExpert: 'Add an expert model',
        note: 'Use for', noteExample: 'For example, coding first',
        effort: 'Recommended reasoning effort', defaultEffort: 'No recommendation (model default)', previousEffort: 'Saved effort (currently unavailable)',
        remove: 'Remove', up: 'Move up', down: 'Move down', items: 'Selected models',
        legacyLists: 'Saving a group replaces the old backup lists with the order shown here. Review both groups before saving.',
        watchdog: 'Usage reminders', optional: 'Optional',
        watchdogHelp: 'Keeps an eye on the subagent tasks you hand off: asks a long task to wrap up, or moves a failed task to the next model in its group. Off by default.',
        usageHelp: 'Usage is what the model reports in tokens, the units it uses to count text. A single request can go over this amount.',
        mode: 'Reminder mode',
        off: 'Off', offHelp: 'No reminders and no automatic model switching.',
        notify: 'Remind to wrap up', notifyHelp: 'When usage reaches the reminder amount, ask the subagent to return its results soon.',
        stop: 'Remind, then ask me to stop', stopHelp: 'After the reminder and a wait, tell me if the task is still running. Tasks are never stopped for you.',
        retryMode: 'Switch models after failure', retryModeHelp: 'Also reminds. When the current model has used up its retries and still fails from rate limits, timeouts or service errors, hand the task to the next model in the same group.',
        manualStop: 'If the task is still running after the wait, use the Subagent panel to stop it.',
        retryHelp: 'The task moves to the next model in the same group only when the current model has used up its retries (five by default), the failed attempt has produced no output, and usage is still below the reminder amount. The next model must be authorized, and a different provider may charge for it. Enter 0 to keep reminders without switching models.',
        legacyRetryHelp: 'Your saved backup lists still apply until you save the new group order.',
        tiers: 'Apply to', executorTier: 'Cost-effective models', expertTier: 'Expert models',
        warnTokens: 'Remind me at this usage (tokens)', graceSeconds: 'Wait after the reminder (seconds)', maxRetries: 'Maximum number of model switches',
        invalidWarn: 'Enter a whole number greater than 0.', invalidGrace: 'Enter a number of seconds from 1 to 600.', invalidRetries: 'Enter 0, 1 or 2.',
        autoUpdate: 'Automatic updates', autoUpdateToggle: 'Keep this plugin up to date automatically',
        autoUpdateHelp: 'Checks for a newer version shortly after DSH starts and every 6 hours, then installs it through the plugin manager. Some updates apply right away; others finish after you restart DSH. Turn this off to update manually from the Plugins page.',
        autoEnableTeam: 'Agent Teams', autoEnableTeamToggle: 'Automatically enable Agent Teams',
        autoEnableTeamHelp: 'Recommended on. The lead agent decides whether a team is needed for each task and how to split it; for over 95% of tasks this reduces token use and hallucinations.',
        starTitle: 'We would appreciate your support',
        starBody: 'If this plugin is helpful to you, a star on GitHub supports the creator in continuing to improve it. It only takes a moment.',
        starAction: 'Star on GitHub', starLater: 'Maybe later',
        newModelTitle: 'New models detected',
        newModelBody: 'Update your cost-effective and expert models in delegation settings?',
        newModelList: 'New: {names}',
        newModelMore: 'New: {names} and {count} more',
        newModelGo: 'Update settings', newModelLater: 'Not now',
        estimateEyebrow: 'Local savings estimate · hypothetical',
        estimateTitle: 'Quick estimate: how much could this split save?',
        estimateIntro: 'All hypothetical: no network requests, and nothing is read from your bill, prices or credentials. Inputs are not saved and reset to defaults on refresh. This is an estimate, not a measurement or a promise of savings.',
        estimateShare: 'Share of work handed to cost-effective models (%)',
        estimateShareHelp: 'Enter the share you are assuming. For example, if 30 of every 100 units of work go to a cost-effective model, enter 30.',
        estimateRatio: 'Cost-effective price ÷ expert price (%)',
        estimateRatioHelp: 'If the cheaper model costs 10% as much as the expensive one, enter 10.',
        estimateOverhead: 'Extra overhead factor k',
        estimateOverheadHelp: 'Extra usage for delegation, retries and rework. Enter 1 if there is none.',
        estimateRequired: 'Enter a value.',
        estimateNumber: 'Enter a valid number.',
        estimateShareRange: 'Enter a number from 0 to 100.',
        estimateRatioRange: 'Enter a number from 0 to 100.',
        estimateOverheadRange: 'Enter a number from 1 to 10.',
        estimateSaved: 'Under these assumptions, the new cost is about {newPercent}% of the original, saving about {savedPercent}%.',
        estimateSavedCost: 'With a hypothetical original cost of 100 cost units: the new cost is about {newCost}, saving about {savedCost}.',
        estimateMore: 'Under these assumptions, the new cost is about {newPercent}% of the original and instead adds about {extraPercent}%.',
        estimateMoreCost: 'With a hypothetical original cost of 100 cost units: the new cost is about {newCost}, adding about {extraCost}.',
        estimatePlaceholder: 'Fix the highlighted fields to see the estimate.',
        estimateFormula: 'Formula: new cost = original cost × [(1 − s) + s × r × k]; s is the work share, r the price ratio and k the extra overhead factor.',
        estimateNote: 'Hypothetical estimate only — not a measurement and not a promise of savings. It does not read your bill, prices or credentials; actual results depend on real usage, prices, caching, retries and your plan.',
      },
      zh: {
        loading: '正在加载设置', unavailable: '当前配置环境没有可用的设置页。',
        overview: '派活一览', routine: '日常任务', hard: '棘手问题', notChosen: '还没选择', optionalNone: '未设置（可选）',
        backups: '后面还有 {count} 个',
        needExecutor: '先添加一个性价比模型。没有它，主模型无法把日常任务派出去。',
        needAccess: '有 {count} 个已选模型还没授权给子代理。请到「插件 → 子代理」设置里允许它们，新会话生效。',
        needAccessOff: '「子代理」设置里还没启用模型选择，{count} 个已选模型暂时都用不上。请到「插件 → 子代理」启用它，并把这些模型加入允许列表，新会话生效。',
        unavailableSaved: '有 {count} 个已保存的模型当前不可用，可以先保留，也可以在下面移除。',
        fixNumbers: '下面有标红的数值超出允许范围，改好后才能保存。',
        staleDraft: '这份草稿基于旧设置。请先点下方「读取最新设置并核对草稿」，核对后再保存。',
        readySaved: '已就绪：新会话会按这里的设置派活。', readyDraft: '可以保存：保存后，新会话按这里的设置派活。',
        readOnly: '当前配置只读', loadFailed: '无法加载设置。', retry: '重试',
        reconnect: '连接已刷新。这份草稿是在上一段连接上写的，请先核对再保存。',
        saving: '正在保存…', saved: '已保存。新会话使用此配置',
        grantFailed: '模型已加入，但自动授权这次没写成功。下次打开本页会自动补；也可以到「插件 → 子代理」允许它。',
        offline: '与后台的连接已断开，正在重新连接…',
        pending: '有未保存的修改', saveFailed: '保存失败。请重试', transport: '连接失败。请重试。',
        invalid: '有数值超出允许范围，请按提示修改后再保存。',
        conflict: '设置已在别处更新。点「读取最新设置并核对草稿」，核对后再保存。',
        retain: '读取最新设置并核对草稿', review: '已读到最新设置。请核对草稿后再保存。',
        reviewOverlap: '你编辑的设置在别处也改过。保存会用当前草稿覆盖这部分修改。',
        noChanges: '最新设置已和草稿一致。',
        discard: '放弃草稿', save: '保存设置',
        authorization: '请在插件里的「子代理」设置允许模型。授权对新会话生效。',
        notAuthorized: '需另行授权', unavailableModel: '已保存的选择（当前不可用）', unavailableChip: '当前不可用',
        directoryLoading: '正在加载模型列表…', directoryFailed: '部分模型暂时无法加载', directoryFailedAll: '模型列表加载失败。',
        noModels: '暂无可选模型。', noModelsHelp: '暂无可选模型。在 DSH 里接入模型渠道后，点「重试加载模型」。',
        noMoreModels: '可选模型都已在这一组', retryCatalog: '重试加载模型',
        models: '派活模型', orderHelp: '常用模型排在第一位。主模型会看到顺序、备注和每个模型的推荐推理强度；默认按推荐值派活，只有存在具体明确的理由时才调整。',
        executors: '性价比模型', experts: '专家模型',
        executorHelp: '适合查资料、读文件和验证结果等日常任务。', expertHelp: '适合棘手的判断和需要更强推理的任务。',
        primary: '通常从这里开始',
        emptyExecutors: '还没有性价比模型。从下面选一个，主模型就能把日常任务交给它。',
        emptyExperts: '还没有专家模型。这一组可以留空；想让棘手问题升级给更强的模型时再添加。',
        chooseModel: '选择模型', addExecutor: '添加性价比模型', addExpert: '添加专家模型',
        note: '用途备注', noteExample: '例如：代码优先',
        effort: '推荐推理强度', defaultEffort: '不设推荐（模型默认）', previousEffort: '已保存档位（当前不可用）',
        remove: '移除', up: '上移', down: '下移', items: '已选模型',
        legacyLists: '保存后，这里的分组顺序会替换旧的备选列表；想保留的旧备选，请先加到对应组里。',
        watchdog: '用量提醒', optional: '可选',
        watchdogHelp: '盯住派出去的子任务：用量过高时提醒它收尾，失败时可以改派同组下一位模型。默认关闭。',
        usageHelp: '词元是模型计算文字用量的单位，以模型报告为准。单次请求可能超过提醒值。',
        mode: '提醒方式',
        off: '关闭', offHelp: '不提醒，也不会自动换模型。',
        notify: '提醒收尾', notifyHelp: '用量达到提醒值时，提醒子代理尽快交回结果。',
        stop: '提醒后提示我停止', stopHelp: '提醒后再等一会儿，任务仍在运行就提示你；插件不会替你停止任务。',
        retryMode: '失败后换下一位', retryModeHelp: '同样会提醒收尾；原模型重试用尽后仍因限流、超时或服务出错失败时，改派给同组下一位模型。',
        manualStop: '等候时间到了如果任务还在运行，可以在「子代理」面板停止。',
        retryHelp: '只有原模型用完重试次数（默认 5 次）、这次失败前还没产出内容、且用量没到提醒值时，才会改派给同组下一位；下一位须已授权，换到其他渠道可能产生费用。填 0 表示只提醒、不换模型。',
        legacyRetryHelp: '保存新的分组顺序之前，仍按已保存的旧备选设置处理。',
        tiers: '应用于', executorTier: '性价比模型', expertTier: '专家模型',
        warnTokens: '用量达到多少时提醒（词元）', graceSeconds: '提醒后再等（秒）', maxRetries: '最多换几次模型',
        invalidWarn: '请输入大于 0 的整数。', invalidGrace: '请输入 1 到 600 之间的秒数。', invalidRetries: '请输入 0、1 或 2。',
        autoUpdate: '自动更新', autoUpdateToggle: '自动保持这个插件为最新版本',
        autoUpdateHelp: 'DSH 启动后不久会检查一次新版本，之后每 6 小时检查一次；发现新版本会在后台通过插件管理器安装。部分更新立即生效，其余在重启 DSH 后完成。关闭后可在「插件」页手动更新。',
        autoEnableTeam: '智能体团队', autoEnableTeamToggle: '自动开启智能体团队',
        autoEnableTeamHelp: '推荐打开，主脑会根据任务判断是否需要分配团队以及如何分配，会为95%以上的任务降低token消耗和减少幻觉',
        starTitle: '希望得到您的支持',
        starBody: '如果这个插件对您有帮助，欢迎到 GitHub 点个星，以便创作者持续优化。只需一小会儿。',
        starAction: '去 GitHub 点星', starLater: '以后再说',
        newModelTitle: '检测到您新增了模型',
        newModelBody: '是否需要在自动派活设置里更新性价比和专家模型？',
        newModelList: '新增：{names}',
        newModelMore: '新增：{names} 等 {count} 个',
        newModelGo: '去设置', newModelLater: '暂不需要',
        estimateEyebrow: '本地省钱估算 · 全是假设',
        estimateTitle: '先算算：这样分工能省多少？',
        estimateIntro: '全是假设：不联网，也不读取你的账单、价格或凭据；输入不保存，刷新后回到默认值。这是假设估算，不是实测，也不是节省承诺。',
        estimateShare: '交给性价比模型的工作占比（%）',
        estimateShareHelp: '只填你假设的比例。例如原来 100 元的工作有 30 元交给性价比模型，就填 30。',
        estimateRatio: '性价比模型单价 ÷ 专家模型单价（%）',
        estimateRatioHelp: '便宜模型单价是贵模型的 10% 就填 10。',
        estimateOverhead: '额外开销系数 k',
        estimateOverheadHelp: '派活、重试和返工带来的额外用量；没有就填 1。',
        estimateRequired: '请填写',
        estimateNumber: '请输入有效数字',
        estimateShareRange: '请输入 0 到 100 之间的数',
        estimateRatioRange: '请输入 0 到 100 之间的数',
        estimateOverheadRange: '请输入 1 到 10 之间的数',
        estimateSaved: '按这些假设，新费用约为原来的 {newPercent}%，节省约 {savedPercent}%。',
        estimateSavedCost: '按假设原费用 100 元计：新费用约 {newCost} 元，少花约 {savedCost} 元。',
        estimateMore: '按这些假设，新费用约为原来的 {newPercent}%，反而增加约 {extraPercent}%。',
        estimateMoreCost: '按假设原费用 100 元计：新费用约 {newCost} 元，多花约 {extraCost} 元。',
        estimatePlaceholder: '先修正标红的数字，再查看估算。',
        estimateFormula: '公式：新费用 = 原费用 × [(1 − s) + s × r × k]；s 是工作占比，r 是单价之比，k 是额外开销系数。',
        estimateNote: '仅是假设估算，不是实测，也不是节省承诺。不读取你的账单、价格或凭据；实际结果取决于真实用量、单价、缓存、重试与套餐。',
      },
    };
    const style = `
      .submodel-settings {container-type:inline-size;display:grid;gap:20px;min-width:0;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:1.5}
      .submodel-settings [hidden] {display:none}
      .submodel-settings :is(h3,h4,h5,p,dl,dd,ol,ul) {margin:0;overflow-wrap:anywhere}
      .submodel-settings :is(ol,ul) {padding:0;list-style:none}
      .submodel-settings fieldset {margin:0;padding:0;border:0;min-width:0}
      .submodel-settings legend {padding:0;margin-bottom:8px;font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-secondary)}
      .submodel-muted {color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px;text-wrap:pretty}
      .submodel-models {display:grid;gap:28px}
      .submodel-settings [data-tone] {--submodel-tone:var(--dsw-alias-label-tertiary)}
      .submodel-settings [data-tone=success] {--submodel-tone:var(--dsw-alias-state-success-primary)}
      .submodel-settings :is([data-tone=warning],[data-tone=attention]) {--submodel-tone:var(--dsw-alias-state-warn-primary)}
      .submodel-settings [data-tone=danger] {--submodel-tone:var(--dsw-alias-state-error-primary)}
      .submodel-settings [data-tone=info] {--submodel-tone:var(--dsw-alias-state-business-primary)}
      .submodel-settings [data-tone=accent] {--submodel-tone:var(--dsw-alias-label-primary)}
      .submodel-settings :is(.submodel-checks li,.submodel-feedback,.submodel-chip,.submodel-empty,.submodel-callout)[data-tone]::before {content:'';flex:none;width:7px;height:7px;border-radius:50%;background:var(--submodel-tone)}
      .submodel-overview {display:grid;gap:14px;padding:16px 18px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-card-fill)}
      .submodel-overview h4 {font-size:15px;line-height:22px;font-weight:600}
      .submodel-overview dl {display:grid;grid-template-columns:max-content minmax(0,1fr);gap:8px 24px;align-items:baseline}
      .submodel-overview-row {display:contents}
      .submodel-overview dt {font-size:13px;color:var(--dsw-alias-label-secondary)}
      .submodel-overview dd {font-weight:600}
      .submodel-overview dd[data-empty] {font-weight:400;color:var(--dsw-alias-label-secondary)}
      .submodel-overview dd[data-empty=required] {font-weight:500;color:var(--dsw-alias-state-error-primary)}
      .submodel-overview-more {margin-inline-start:8px;font-size:12px;font-weight:400;color:var(--dsw-alias-label-secondary)}
      .submodel-checks {display:grid;gap:6px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1)}
      .submodel-checks li {display:flex;align-items:flex-start;gap:10px;font-size:13px;line-height:20px;text-wrap:pretty}
      .submodel-section {display:grid;gap:14px;padding-top:24px;border-top:1px solid var(--dsw-alias-border-l1)}
      .submodel-section-head {display:grid;gap:4px}
      .submodel-section-head h4 {display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:15px;line-height:22px;font-weight:600}
      .submodel-callout,.submodel-empty {display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px 10px;padding:10px 14px;border-radius:10px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-card-fill)}
      .submodel-settings :is(.submodel-checks li,.submodel-callout,.submodel-empty)[data-tone]::before {margin-top:7px}
      .submodel-callout > p {flex:1 1 240px}
      .submodel-callout > button {align-self:center}
      .submodel-callout[data-tone=info] {background:var(--dsw-alias-state-business-tertiary)}
      .submodel-settings :is(.submodel-callout,.submodel-empty)[data-tone=warning] {background:var(--dsw-alias-state-warn-tertiary)}
      .submodel-empty {color:var(--dsw-alias-label-secondary)}
      .submodel-empty[data-tone] {color:var(--dsw-alias-label-primary)}
      .submodel-group {display:grid;gap:10px;min-width:0}
      .submodel-group + .submodel-group {margin-top:14px}
      .submodel-group-head {display:grid;gap:2px}
      .submodel-group-head h5 {font-size:14px;line-height:22px;font-weight:600}
      .submodel-list {display:grid;gap:8px}
      .submodel-choice {display:grid;gap:12px;min-width:0;padding:12px 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px}
      .submodel-choice[data-submodel-primary] {background:var(--dsw-alias-card-fill)}
      .submodel-choice-head {display:flex;align-items:center;gap:10px;min-width:0}
      .submodel-rank {display:grid;place-items:center;flex:none;width:22px;height:22px;border-radius:6px;font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2)}
      .submodel-choice[data-submodel-primary] .submodel-rank {color:var(--dsw-alias-label-primary-foreground);background:var(--dsw-alias-button-primary-fill);box-shadow:none}
      .submodel-choice-title {display:flex;flex:1;flex-wrap:wrap;align-items:center;gap:4px 8px;min-width:0}
      .submodel-model-name {font-weight:600;overflow-wrap:anywhere}
      .submodel-model-name.submodel-muted {font-size:14px;font-weight:500}
      .submodel-row-actions {display:flex;flex:none;align-items:center;gap:2px}
      .submodel-choice-fields {display:grid;grid-template-columns:minmax(0,1fr) minmax(0,220px);gap:12px}
      .submodel-chip {display:inline-flex;align-items:center;gap:6px;padding:1px 8px;border-radius:999px;font-size:12px;line-height:18px;font-weight:500;white-space:nowrap;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-button-ghost-active-fill)}
      .submodel-chip[data-tone=warning] {color:var(--dsw-alias-label-primary);background:var(--dsw-alias-state-warn-tertiary)}
      .submodel-settings .submodel-chip[data-tone]::before {width:6px;height:6px}
      .submodel-add {display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 14px;border:1px dashed var(--dsw-alias-border-l2);border-radius:10px}
      .submodel-add > label {font-size:13px;font-weight:500;color:var(--dsw-alias-label-secondary)}
      .submodel-add > label::before {content:'+';margin-inline-end:6px;font-weight:600}
      .submodel-settings .submodel-add > select {flex:1 1 220px;width:auto;max-width:420px}
      .submodel-field {display:grid;gap:6px;min-width:0}
      .submodel-field > :is(label,span) {font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-secondary)}
      .submodel-settings :is(select,input[type=number],input[type=text]) {box-sizing:border-box;width:100%;min-height:36px;padding:6px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-module-platform);color:inherit;font:inherit;font-size:14px;transition:border-color .15s ease-out}
      .submodel-settings :is(select,input[type=number],input[type=text]):not(:disabled):hover {border-color:var(--dsw-alias-border-l3)}
      .submodel-settings input[type=number] {max-width:260px;font-variant-numeric:tabular-nums}
      .submodel-settings input[aria-invalid=true] {border-color:var(--dsw-alias-state-error-primary)}
      .submodel-field-error {font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary)}
      .submodel-settings :is(input[type=checkbox],input[type=radio]) {flex:none;width:16px;height:16px;margin:0;accent-color:var(--dsw-alias-brand-primary)}
      .submodel-settings :is(input,select,button):focus-visible {outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
      .submodel-settings button {box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:32px;padding:0 12px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:13px;font-weight:500;cursor:pointer;box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2);transition:background-color .15s ease-out,transform .1s ease-out}
      .submodel-settings button:not(:disabled):hover {background:var(--dsw-alias-interactive-bg-hover)}
      .submodel-settings button:not(:disabled):active {transform:scale(.97)}
      .submodel-settings button:disabled {opacity:.4;cursor:default}
      .submodel-settings button[aria-disabled=true] {opacity:.4;cursor:default}
      .submodel-settings button[aria-disabled=true]:active {transform:none}
      .submodel-settings .submodel-icon-button {width:30px;min-height:30px;padding:0;font-size:15px;color:var(--dsw-alias-label-secondary);box-shadow:none}
      .submodel-settings .submodel-icon-button[aria-disabled=true]:hover {background:transparent}
      .submodel-settings .submodel-quiet-button {color:var(--dsw-alias-label-secondary);box-shadow:none}
      .submodel-settings .submodel-quiet-button:not(:disabled):hover {color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-interactive-bg-hover-danger)}
      .submodel-settings .submodel-save {padding:0 16px;color:var(--dsw-alias-label-primary-foreground);background:var(--dsw-alias-button-primary-fill);box-shadow:none}
      .submodel-settings .submodel-save:not(:disabled):hover {background:var(--dsw-alias-button-primary-hover)}
      .submodel-modes {display:grid}
      .submodel-mode-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      .submodel-mode {display:grid;grid-template-columns:auto minmax(0,1fr);align-items:start;gap:10px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;cursor:pointer;transition:background-color .15s ease-out,border-color .15s ease-out}
      .submodel-models:not(:disabled) .submodel-mode:not([data-checked]):hover {background:var(--dsw-alias-interactive-bg-hover)}
      .submodel-mode[data-checked] {border-color:var(--dsw-alias-label-primary);background:var(--dsw-alias-card-fill)}
      .submodel-models:disabled :is(.submodel-mode,.submodel-choices label) {cursor:default}
      .submodel-models[data-locked] :is(input,select,.submodel-mode,.submodel-choices label,.submodel-add) {opacity:.6}
      .submodel-settings .submodel-mode input {margin-top:3px}
      .submodel-mode-text {display:grid;gap:2px;min-width:0}
      .submodel-mode-title {font-weight:600;line-height:22px}
      .submodel-rules {display:grid;gap:16px;padding:16px 18px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-card-fill)}
      .submodel-choices {display:flex;flex-wrap:wrap;gap:4px 20px}
      .submodel-choices label {display:inline-flex;align-items:center;gap:8px;min-height:32px;cursor:pointer}
      .submodel-savebar {display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;margin-top:24px;padding:12px 0;border-top:1px solid var(--dsw-alias-border-l1)}
      .submodel-savebar[data-pinned] {position:sticky;bottom:0;z-index:1;border-top-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base)}
      .submodel-savebar-actions {display:flex;flex-wrap:wrap;gap:8px;margin-inline-start:auto}
      .submodel-feedback {display:flex;align-items:center;gap:8px;min-height:20px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
      .submodel-feedback[data-tone=danger] {color:var(--dsw-alias-state-error-primary)}
      .submodel-feedback:is([data-tone=warning],[data-tone=attention]) {color:var(--dsw-alias-label-primary)}
      .submodel-state {display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:14px 16px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-card-fill)}
      .submodel-banner {position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;padding:12px 16px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-card-fill)}
      .submodel-banner p {flex:1 1 240px;font-size:13px;line-height:20px}
      .submodel-banner[data-tone=danger] {border-color:var(--dsw-alias-state-error-primary)}
      .submodel-banner[data-tone=danger] p {color:var(--dsw-alias-state-error-primary)}
      .submodel-reference {display:grid;gap:16px;padding:20px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-card-fill)}
      .submodel-reference-head {display:grid;gap:5px}
      .submodel-reference-eyebrow {font-size:11px;line-height:16px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--dsw-alias-state-business-primary)}
      .submodel-reference-head h4 {font-size:18px;line-height:26px;font-weight:600}
      .submodel-reference-lead {font-size:14px;line-height:22px;text-wrap:pretty}
      .submodel-reference-note {font-size:12px;line-height:19px;color:var(--dsw-alias-label-secondary);text-wrap:pretty}
      .submodel-reference-subhead {display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px}
      .submodel-reference-subhead h5 {font-size:14px;line-height:22px;font-weight:600}
      .submodel-reference-subhead span {font-size:12px;color:var(--dsw-alias-label-secondary)}
      .submodel-reference-tasks {display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px}
      .submodel-ref-task {display:grid;gap:8px;align-content:start;min-width:0;padding:14px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-module-platform)}
      .submodel-ref-task:first-child {border-color:var(--dsw-alias-state-business-primary)}
      .submodel-ref-task-head {display:flex;align-items:baseline;gap:8px}
      .submodel-ref-rank {flex:none;font-size:11px;line-height:18px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--dsw-alias-state-business-primary)}
      .submodel-ref-task h5,.submodel-ref-model h5 {font-size:14px;line-height:21px;font-weight:600}
      .submodel-ref-picks {display:flex;flex-wrap:wrap;gap:5px}
      .submodel-ref-pick {display:inline-flex;flex-wrap:wrap;align-items:baseline;gap:2px;max-width:100%;padding:3px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-card-fill);font-size:12px;line-height:18px;font-weight:500;overflow-wrap:anywhere}
      .submodel-ref-pick:first-child {border-color:var(--dsw-alias-state-business-primary)}
      .submodel-ref-star {font-weight:500;color:var(--dsw-alias-state-business-primary);white-space:nowrap}
      .submodel-ref-why,.submodel-ref-caution {font-size:12.5px;line-height:19px;text-wrap:pretty}
      .submodel-ref-why {color:var(--dsw-alias-label-primary)}
      .submodel-ref-caution {color:var(--dsw-alias-label-secondary)}
      .submodel-ref-label {font-weight:600;color:var(--dsw-alias-label-secondary)}
      .submodel-ref-why .submodel-ref-label {color:var(--dsw-alias-label-primary)}
      .submodel-ref-catalog {border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-module-platform)}
      .submodel-ref-catalog summary {display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;padding:12px 14px;cursor:pointer;font-size:14px;line-height:22px;font-weight:600;list-style:none}
      .submodel-ref-catalog summary::-webkit-details-marker {display:none}
      .submodel-ref-catalog summary::before {content:'▸';flex:none;font-size:12px;line-height:22px;color:var(--dsw-alias-label-secondary);transition:transform .15s ease}
      .submodel-ref-catalog[open] summary::before {transform:rotate(90deg)}
      .submodel-ref-catalog summary span {font-weight:400}
      .submodel-ref-catalog summary:focus-visible {outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px;border-radius:10px}
      .submodel-ref-catalog[open] summary {border-bottom:1px solid var(--dsw-alias-border-l1)}
      .submodel-ref-models {display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:10px;padding:12px}
      .submodel-ref-model {display:grid;gap:7px;align-content:start;min-width:0;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-card-fill)}
      .submodel-ref-model-top {display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 8px}
      .submodel-ref-badge {flex:none;font-size:11px;line-height:17px;padding:1px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-module-platform)}
      .submodel-ref-vendor {font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
      .submodel-ref-for {font-size:12.5px;line-height:19px}
      .submodel-ref-facts {display:grid;grid-template-columns:max-content minmax(0,1fr);gap:3px 10px;padding-top:7px;border-top:1px solid var(--dsw-alias-border-l1);font-size:12px;line-height:18px}
      .submodel-ref-facts dt {color:var(--dsw-alias-label-secondary)}
      .submodel-ref-facts dd {overflow-wrap:anywhere}
      .submodel-ref-model-caution {font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
      .submodel-reference-foot {font-size:12px;line-height:19px;color:var(--dsw-alias-label-secondary);text-wrap:pretty}
      .submodel-estimate {display:grid;gap:16px;padding:20px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-card-fill)}
      .submodel-estimate-head {display:grid;gap:5px}
      .submodel-estimate-eyebrow {font-size:11px;line-height:16px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--dsw-alias-state-business-primary)}
      .submodel-estimate-head h4 {font-size:18px;line-height:26px;font-weight:600}
      .submodel-estimate-lead {font-size:14px;line-height:22px;text-wrap:pretty}
      .submodel-estimate-fields {display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;align-items:start}
      .submodel-settings .submodel-estimate-field input[type=number] {max-width:none}
      .submodel-estimate-result {display:grid;gap:4px;padding:14px 16px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-module-platform);font-variant-numeric:tabular-nums}
      .submodel-estimate-result p {font-size:14px;line-height:22px;text-wrap:pretty}
      .submodel-estimate-formula {font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;text-wrap:pretty}
      .submodel-estimate-note {font-size:12px;line-height:19px;color:var(--dsw-alias-label-secondary);text-wrap:pretty}
      @container (max-width:600px) {
        .submodel-overview dl {grid-template-columns:minmax(0,1fr);gap:2px}
        .submodel-overview dd {margin-bottom:8px}
        .submodel-choice-fields,.submodel-mode-grid {grid-template-columns:minmax(0,1fr)}
        .submodel-reference {padding:16px}
        .submodel-reference-tasks,.submodel-ref-models {grid-template-columns:minmax(0,1fr)}
        .submodel-estimate {padding:16px}
        .submodel-estimate-fields {grid-template-columns:minmax(0,1fr)}
      }
      @media (prefers-reduced-motion:reduce) {
        .submodel-settings *,.submodel-settings *::before {transition:none !important}
        .submodel-settings button:not(:disabled):active {transform:none}
      }
    `;
    const starStyle = `
      .submodel-star-root {pointer-events:none}
      .submodel-star-scrim {position:fixed;inset:0;z-index:1000;display:grid;place-items:center;box-sizing:border-box;padding:24px;background:rgba(0,0,0,.42);pointer-events:auto}
      .submodel-star-card {box-sizing:border-box;width:min(420px,100%);display:grid;justify-items:center;gap:12px;padding:28px 24px 22px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.35));border-radius:16px;background:var(--dsw-alias-bg-module-platform,Canvas);color:var(--dsw-alias-label-primary,CanvasText);box-shadow:0 24px 64px rgba(0,0,0,.35);font:inherit;font-size:14px;line-height:1.55;text-align:center}
      .submodel-star-badge {display:grid;place-items:center;width:48px;height:48px;border-radius:50%;font-size:24px;line-height:1;color:#b7791f;background:rgba(236,183,64,.18)}
      .submodel-star-title {margin:0;font-size:17px;line-height:24px;font-weight:600}
      .submodel-star-body {margin:0;color:var(--dsw-alias-label-secondary,inherit);text-wrap:pretty}
      .submodel-star-actions {display:flex;flex-wrap:wrap;justify-content:center;gap:10px;width:100%;margin-top:8px}
      .submodel-star-actions button {box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:0 16px;border:0;border-radius:9px;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
      .submodel-star-later {background:transparent;color:var(--dsw-alias-label-secondary,inherit);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2,rgba(128,128,128,.35))}
      .submodel-star-later:hover {background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12))}
      .submodel-star-action {color:var(--dsw-alias-label-primary-foreground,#fff);background:var(--dsw-alias-button-primary-fill,#4d6bfe)}
      .submodel-star-action:hover {background:var(--dsw-alias-button-primary-hover,#3f5be0)}
      .submodel-star-actions button:focus-visible {outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
    `;
    const noticeStyle = `
      .submodel-notice-root {position:fixed;right:24px;bottom:24px;z-index:900;box-sizing:border-box;width:min(380px,calc(100vw - 32px));padding:16px 18px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.35));border-radius:14px;background:var(--dsw-alias-bg-module-platform,Canvas);color:var(--dsw-alias-label-primary,CanvasText);box-shadow:0 18px 48px rgba(0,0,0,.28);font:inherit;font-size:14px;line-height:1.55;pointer-events:auto}
      .submodel-notice-title {margin:0;font-size:15px;font-weight:600;line-height:22px}
      .submodel-notice-body {margin:6px 0 0;color:var(--dsw-alias-label-secondary,inherit);text-wrap:pretty}
      .submodel-notice-list {margin:6px 0 0;color:var(--dsw-alias-label-secondary,inherit);font-size:12px;overflow-wrap:anywhere}
      .submodel-notice-actions {display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-top:12px}
      .submodel-notice-actions button {box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 14px;border:0;border-radius:8px;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
      .submodel-notice-later {background:transparent;color:var(--dsw-alias-label-secondary,inherit);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2,rgba(128,128,128,.35))}
      .submodel-notice-later:hover {background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12))}
      .submodel-notice-go {color:var(--dsw-alias-label-primary-foreground,#fff);background:var(--dsw-alias-button-primary-fill,#4d6bfe)}
      .submodel-notice-go:hover {background:var(--dsw-alias-button-primary-hover,#3f5be0)}
      .submodel-notice-actions button:focus-visible {outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
    `;
    // 设置页底部的模型选型参考，数据截至 2026-12-28，来自公开测评与作者工程经验。
    // 每个字段用 [中文, English] 存放；模型名和厂商名保留通用写法，方便用户对照模型目录。
    const MODEL_REFERENCE = {
      asOf: '2026-12-28',
      copy: {
        eyebrow: ['模型选型参考', 'MODEL SELECTION GUIDE'],
        title: ['各种任务，适合哪些模型', 'Which model fits which task'],
        lead: ['本项目根据网络测评及作者安九的工程经验，推荐各种任务的适合模型，仅供参考，您个人的体验才是唯一标准。', 'Based on public evaluations and the engineering experience of author Anjiu, these picks are for reference only — your own experience is the final judge.'],
        note: ['信息截至 2026-12-28。价格单位通常为每百万 tokens（美元或人民币）；价格、规格与可用地区可能变化，请以厂商官网和实际账单为准。', 'Information as of 2026-12-28. Prices are usually per million tokens (USD or CNY); prices, limits and availability may change — defer to official docs and your bill.'],
        tasksTitle: ['按任务选模型', 'Pick by task'],
        tasksHint: ['按常用程度排序', 'Ordered by how often the job comes up'],
        whyLabel: ['推荐理由', 'Why'],
        cautionLabel: ['使用提醒', 'Watch out'],
        catalogTitle: ['20 款主流模型一览', '20 popular models at a glance'],
        catalogHint: ['按常用程度排列，可展开查看价格与限制', 'Ordered by common use; expand to compare prices and limits'],
        priceLabel: ['参考价格', 'Price'],
        contextLabel: ['上下文 / 输出', 'Context / output'],
        valuePick: ['推荐性价比模型', 'best value pick'],
        footer: ['没有“全能第一”的模型：日常先用高性价比模型，复杂任务升级给专家并交叉复核；上线前请用你自己的 2–3 个真实任务做小样测试。', 'No single model wins everything: start everyday work with cost-effective models, escalate complex jobs to experts and cross-check. Test on 2–3 of your own real tasks before rollout.'],
      },
      tasks: [
        {
          id: 'low-cost-agent',
          title: ['低成本批量 / 高频工具调用', 'Low-cost batch / high-frequency tool calls'],
          models: ['deepseek-v4-1-flash-1214', 'gemini-helium'],
          why: ['DeepSeek-V4.1-Flash-1214 非峰 $0.15/$0.60、1M 上下文，适合高频执行；Gemini Helium 支持并行子任务与 Batch/Flex 半价。', 'DeepSeek-V4.1-Flash-1214 costs $0.15/$0.60 off-peak with 1M context for frequent runs; Gemini Helium handles parallel sub-agents with half-price Batch/Flex.'],
          caution: ['DeepSeek 峰时价格翻倍，批量任务尽量排到非峰；便宜模型需抽检，并设置失败升级。', 'DeepSeek doubles during peak hours, so schedule batch work off-peak; spot-check cheap-model output and set an escalation path.'],
        },
        {
          id: 'everyday-coding',
          title: ['日常编码与改动', 'Everyday coding & edits'],
          models: ['deepseek-v4-1-flash-1214', 'claude-sonnet-5-6'],
          why: ['日常工作先看性价比：DeepSeek-V4.1-Flash-1214 非峰价格低、1M 上下文，适合高频改动；Claude Sonnet 5.6 工程判断更稳，复杂改动更省心。', 'Everyday work is about value: DeepSeek-V4.1-Flash-1214 has low off-peak pricing and 1M context for frequent edits; Claude Sonnet 5.6 brings steadier engineering judgment for harder changes.'],
          caution: ['难架构与深层 bug 升级给 Opus 5.6 / GPT-6.3 Astra；每次改动都要跑测试，复杂任务先用中等推理强度再升档。', 'Escalate hard architecture and deep bugs to Opus 5.6 / GPT-6.3 Astra; run tests on every change and start complex work at medium effort before stepping up.'],
        },
        {
          id: 'chinese-writing',
          title: ['中文写作 / 文案润色', 'Chinese writing & copy polishing'],
          models: ['qwen4-max', 'kimi-k3-1-pro'],
          why: ['Qwen4-Max 与 Kimi K3.1 Pro 都是中文原生旗舰，中文语感与长文适配通常更好；Qwen4-Max 支持图文视频输入，Kimi K3.1 Pro 在长文与价格之间更均衡。', 'Qwen4-Max and Kimi K3.1 Pro are both native Chinese flagships with stronger Chinese tone and long-form fit; Qwen4-Max accepts text, image and video, while Kimi K3.1 Pro balances long context and price.'],
          caution: ['未找到权威中文写作榜，建议用自己的 2–3 个样例做 A/B；品牌口吻、事实与合规必须人工终审。', 'No authoritative Chinese-writing leaderboard was found; A/B test on 2–3 of your own samples and always human-review brand voice, facts and compliance.'],
        },
        {
          id: 'long-documents',
          title: ['长文档与资料整理', 'Long documents & research notes'],
          models: ['gemini-4-neon', 'doubao-seed-2-2-turbo'],
          why: ['Gemini 4 Neon 原生 1M 多模态上下文，适合长报告与跨媒体资料；Doubao Seed 2.2 Turbo 支持 1M 上下文与 256K 输出，中文办公和长文交付性价比高。', 'Gemini 4 Neon offers native 1M multimodal context for long reports and cross-media sources; Doubao Seed 2.2 Turbo pairs 1M context with 256K output for cost-effective Chinese office work.'],
          caution: ['大资料宜分段处理并保留页码与引用；Doubao 仅中国区，音频输入较贵；PDF OCR 与长输出需抽检。', 'Split large sources into sections and keep page numbers and citations; Doubao is China-only and audio input is costly; spot-check PDF OCR and long outputs.'],
        },
        {
          id: 'translation',
          title: ['翻译', 'Translation'],
          models: ['qwen4-max', 'deepseek-v4-1-flash-1214'],
          why: ['Qwen4-Max 的中英双语与图文视频输入适合高质量翻译初稿；DeepSeek-V4.1-Flash-1214 非峰价格低、1M 上下文，适合大批量初翻与术语抽取。', 'Qwen4-Max handles Chinese–English drafting with text, image and video input for high-quality first drafts; DeepSeek-V4.1-Flash-1214 offers low off-peak pricing and 1M context for bulk drafting and glossary extraction.'],
          caution: ['未找到独立翻译评测，这是编辑建议；请固定术语表、保留段落 ID 并做回译抽检，专业内容需人工审校。', 'No independent translation benchmark was found; this is an editorial pick. Fix a glossary, keep paragraph IDs, spot-check back-translations and human-review specialist content.'],
        },
        {
          id: 'multimodal',
          title: ['多模态 / 截图理解', 'Multimodal & screenshot understanding'],
          models: ['gemini-4-neon', 'doubao-seed-2-2-turbo'],
          why: ['Gemini 4 Neon 原生支持文本、图像、视频、音频、PDF 与 1M 上下文；Doubao Seed 2.2 Turbo 支持多模态输入并强调界面任务理解，价格更低。', 'Gemini 4 Neon natively supports text, image, video, audio, PDF and 1M context; Doubao Seed 2.2 Turbo accepts multimodal input, emphasises screen-task understanding and costs less.'],
          caution: ['小字或复杂表格截图先裁剪放大并回读校验；音频输入较贵、Doubao 仅中国区；含隐私的截图请先脱敏。', 'Crop and enlarge small text or complex tables and verify by re-reading; audio input costs more and Doubao is China-only; redact sensitive screenshots first.'],
        },
        {
          id: 'deep-research',
          title: ['深度研究与事实核查', 'Deep research & fact-checking'],
          models: ['gpt-6-3-astra', 'claude-opus-5-6'],
          why: ['GPT-6.3 Astra 支持持久化推理与多步调查；Claude Opus 5.6 更擅长认真读来源与复核，适合法律、专业资料等需要交叉验证的工作。', 'GPT-6.3 Astra supports persistent reasoning and multi-step investigation; Claude Opus 5.6 is strong at reading sources and re-checking, ideal for legal and specialist work that needs cross-verification.'],
          caution: ['模型仍可能编造来源：要求给出可点击引用并逐条核验；开启搜索或浏览器工具时注意权限与提示注入。', 'Models can still invent sources: require clickable citations and verify each one; check permissions and prompt-injection risks when enabling search or browser tools.'],
        },
        {
          id: 'hard-debugging',
          title: ['复杂调试 / 架构 / 算法', 'Hard debugging / architecture / algorithms'],
          models: ['claude-opus-5-6', 'gpt-6-3-astra'],
          why: ['Claude Opus 5.6 与 GPT-6.3 Astra 都是当代专家旗舰，适合难定位的缺陷、架构决策与高难度编码，并建议互相复核。', 'Claude Opus 5.6 and GPT-6.3 Astra are current expert flagships for elusive bugs, architecture decisions and hard coding — have one cross-check the other.'],
          caution: ['两者价格最高，长输出与高推理强度会进一步放大成本；先用中等推理强度，难题再升档，并保留测试与人工审查。', 'Both are the priciest tier and long outputs or high reasoning effort multiply cost; start at medium effort, step up only for hard cases, and keep tests and human review.'],
        },
        {
          id: 'math-reasoning',
          title: ['数学 / 硬推理', 'Math & hard reasoning'],
          models: ['gemini-4-neon', 'gpt-6-3-astra'],
          why: ['Gemini 4 Neon 在科学推理与高难数学基准上表现突出；GPT-6.3 Astra 支持多档推理强度与长程任务，适合作为第二意见。', 'Gemini 4 Neon stands out on scientific reasoning and hard math benchmarks; GPT-6.3 Astra offers multiple reasoning levels and long-horizon work as a second opinion.'],
          caution: ['分数多为厂商自报；要求写清中间步骤，并用计算或代码工具复核；简单题不必开最高推理强度。', 'Many scores are vendor-reported; require intermediate steps and verify with a calculator or code tool; simple problems do not need maximum reasoning effort.'],
        },
      ],
      models: [
        {
          id: 'deepseek-v4-1-flash-1214', name: 'DeepSeek-V4.1-Flash-1214',
          vendor: ['深度求索 DeepSeek', 'DeepSeek'], tier: ['高频性价比', 'High-frequency value'],
          bestFor: ['日常编码与批量改动、高频工具调用、抽取与分类；支持思考 / 非思考双模。', 'Everyday coding and batch edits, high-frequency tool calls, extraction and classification; thinking and non-thinking modes.'],
          price: ['非峰 $0.15 / $0.60；峰时 $0.30 / $1.20（每百万 tokens）', '$0.15 / $0.60 off-peak; $0.30 / $1.20 at peak (per million tokens)'],
          context: ['1M / 384K', '1M / 384K'],
          caution: ['峰时为北京时间工作日 09:00–12:00、14:00–18:00（法定节假日除外）；复杂任务需抽检并升级。', 'Peak hours are weekdays 09:00–12:00 and 14:00–18:00 Beijing time (excluding public holidays); spot-check complex work and escalate.'],
        },
        {
          id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6',
          vendor: ['Anthropic', 'Anthropic'], tier: ['均衡主力', 'Balanced workhorse'],
          bestFor: ['日常编码与改动、业务 Agent、知识工作。', 'Everyday coding and edits, business agents, knowledge work.'],
          price: ['$2 / $10（Batch 半价）', '$2 / $10 (Batch half price)'],
          context: ['1M / 128K', '1M / 128K'],
          caution: ['复杂架构或深层 bug 交给 Opus 5.6 / GPT-6.3 Astra；简单改动可降低推理强度。', 'Escalate complex architecture or deep bugs to Opus 5.6 / GPT-6.3 Astra; lower effort for simple edits.'],
        },
        {
          id: 'gemini-helium', name: 'Gemini Helium',
          vendor: ['Google', 'Google'], tier: ['高性价比', 'High-value'],
          bestFor: ['日常编码、并行子任务、大上下文中的中等任务；原生多模态输入。', 'Everyday coding, parallel sub-agents, mid-sized tasks in a large context; native multimodal input.'],
          price: ['$1.50 / $7.50（Batch / Flex 半价）', '$1.50 / $7.50 (Batch / Flex half price)'],
          context: ['1M / 65.5K', '1M / 65.5K'],
          caution: ['发布仅约 10 天，长期稳定性与限流仍待观察；先小流量试用。', 'Only about 10 days old; long-term stability and rate limits are still unproven — start with small volume.'],
        },
        {
          id: 'qwen3-8-flash', name: 'Qwen3.8-Flash',
          vendor: ['阿里云通义千问', 'Alibaba Cloud Qwen'], tier: ['高频低价', 'High-frequency budget'],
          bestFor: ['高频批量、抽取与分类、简单编码、翻译初稿。', 'High-volume batch work, extraction and classification, simple coding, first-pass translation.'],
          price: ['$0.15 / $0.47（国际区）', '$0.15 / $0.47 (international)'],
          context: ['1M / 未核实', '1M / n/a'],
          caution: ['纯文本，不含图像输入；缓存价各来源不一致，以官网为准。', 'Text only, no image input; cache pricing differs across sources — check the official site.'],
        },
        {
          id: 'hunyuan-hy4-flash', name: 'Hunyuan Hy4 Flash',
          vendor: ['腾讯混元', 'Tencent Hunyuan'], tier: ['高频低价', 'High-frequency budget'],
          bestFor: ['批量文档处理与长文总结、简单前端 / PPT、Computer Use。', 'Bulk document processing and long summaries, simple frontend / slides, computer use.'],
          price: ['¥0.5 / ¥2（每百万 tokens）', '¥0.5 / ¥2 (per million tokens)'],
          context: ['1M / 未核实', '1M / n/a'],
          caution: ['复杂长程工程建议改用 Hunyuan Hy4；模型 ID 与第三方平台上线时间未核实。', 'Use Hunyuan Hy4 for complex long-horizon work; the exact model ID and third-party availability are unverified.'],
        },
        {
          id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5',
          vendor: ['Anthropic', 'Anthropic'], tier: ['轻量低价', 'Lightweight value'],
          bestFor: ['高体量分类与抽取、低延迟自动化、低成本子任务。', 'High-volume classification and extraction, low-latency automation, low-cost subtasks.'],
          price: ['≤100K 输入：$0.10 / $0.50；>100K：$0.50 / $2.50', '≤100K input: $0.10 / $0.50; >100K: $0.50 / $2.50'],
          context: ['1M / 128K', '1M / 128K'],
          caution: ['输入超过 100K tokens 后单价跳升 5 倍，长文档任务别误用。', 'Unit price jumps 5× above 100K input tokens; avoid it for long-document jobs.'],
        },
        {
          id: 'gemini-3-8-flash', name: 'Gemini 3.8 Flash',
          vendor: ['Google', 'Google'], tier: ['历史低价', 'Legacy value'],
          bestFor: ['批量图像 / 视频 / 音频 / 文档抽取、简单编码与工具调用。', 'Bulk image / video / audio / document extraction, simple coding and tool calls.'],
          price: ['$0.75 / $3.75（至 2026-12-31）；2027-01-01 起 $1.50 / $7.50', '$0.75 / $3.75 through 2026-12-31; $1.50 / $7.50 from 2027-01-01'],
          context: ['1M / 未核实', '1M / n/a'],
          caution: ['2027-01-01 起价格翻倍；非最新一代，输出上限未核实。', 'Price doubles on 2027-01-01; previous generation and max output unverified.'],
        },
        {
          id: 'doubao-seed-2-2-turbo', name: 'Doubao Seed 2.2 Turbo',
          vendor: ['字节跳动·火山引擎（豆包）', 'ByteDance Volcano Engine (Doubao)'], tier: ['中文高性价比', 'Chinese value pick'],
          bestFor: ['中文办公与知识工作、长文档与调研、多模态 Agent。', 'Chinese office and knowledge work, long documents and research, multimodal agents.'],
          price: ['¥3 / ¥15（非音频；音频输入 ¥45）', '¥3 / ¥15 (non-audio; audio input ¥45)'],
          context: ['1M / 256K', '1M / 256K'],
          caution: ['仅中国区；音频输入是文本的 15 倍；无官方基准分数。', 'China-only; audio input costs 15× text; no official benchmark scores.'],
        },
        {
          id: 'gpt-6-1-terra', name: 'GPT-6.1 Terra',
          vendor: ['OpenAI', 'OpenAI'], tier: ['均衡多模态', 'Balanced multimodal'],
          bestFor: ['视觉推理、Computer Use、清晰写作、图文混合任务。', 'Visual reasoning, computer use, clear writing, mixed text-and-image work.'],
          price: ['约 $1 / $5（公开资料来源核验）', 'About $1 / $5 (verified from public sources)'],
          context: ['1.05M / 128K', '1.05M / 128K'],
          caution: ['属上一代 6.1 系列，难题优先选 6.2 Sol / 6.3 Astra；官方价页未直读。', 'Previous-generation 6.1 series; prefer 6.2 Sol / 6.3 Astra for hard tasks; price not read directly from an official page.'],
        },
        {
          id: 'qwen3-7-plus', name: 'Qwen3.7-Plus',
          vendor: ['阿里云通义千问', 'Alibaba Cloud Qwen'], tier: ['均衡主力', 'Balanced workhorse'],
          bestFor: ['日常编码与 Agent、中文写作与翻译、中等长上下文。', 'Everyday coding and agents, Chinese writing and translation, medium-long context.'],
          price: ['≤256K 输入：$0.40 / $1.60；>256K：$1.20 / $4.80', '≤256K input: $0.40 / $1.60; >256K: $1.20 / $4.80'],
          context: ['1M / 未核实', '1M / n/a'],
          caution: ['输入超过 256K 后整个请求按更高价计费。', 'Above 256K input tokens the whole request is billed at the higher rate.'],
        },
        {
          id: 'gpt-6-2-sol', name: 'GPT-6.2 Sol',
          vendor: ['OpenAI', 'OpenAI'], tier: ['均衡主力', 'Balanced workhorse'],
          bestFor: ['日常编码与代码审查、写作与问答、工具调用。', 'Everyday coding and code review, writing and Q&A, tool calls.'],
          price: ['约 $2 / $10（公开资料来源核验）', 'About $2 / $10 (verified from public sources)'],
          context: ['1.05M / 128K', '1.05M / 128K'],
          caution: ['硬核推理与编码不及 6.3 Astra；高推理强度会增加输出成本；官方价页未直读。', 'Below 6.3 Astra on the hardest reasoning and coding; high effort raises output cost; price not read directly from an official page.'],
        },
        {
          id: 'grok-4-7', name: 'Grok 4.7',
          vendor: ['xAI', 'xAI'], tier: ['长上下文均衡', 'Long-context value'],
          bestFor: ['中等难度推理与代码、长上下文 Agent、多语言问答。', 'Mid-level reasoning and code, long-context agents, multilingual Q&A.'],
          price: ['≤200K：$2 / $6；>200K：$4 / $12（公开资料来源核验）', '≤200K: $2 / $6; >200K: $4 / $12 (verified from public sources)'],
          context: ['500K / 未核实', '500K / n/a'],
          caution: ['提示超过 200K tokens 后整个请求按更高价计费；官方文档未直读。', 'Prompts above 200K tokens bill the whole request at the higher rate; docs not read directly.'],
        },
        {
          id: 'gemini-4-neon', name: 'Gemini 4 Neon',
          vendor: ['Google', 'Google'], tier: ['专家旗舰', 'Expert flagship'],
          bestFor: ['复杂编码与多 Agent、长文档 / 多模态资料、数学与科学推理。', 'Complex coding and multi-agent work, long documents / multimodal sources, math and science reasoning.'],
          price: ['$3 / $15（每百万 tokens）', '$3 / $15 (per million tokens)'],
          context: ['1M / 未核实', '1M / n/a'],
          caution: ['不要默认最高推理强度；基准多为厂商自报，分数随档位变化。', 'Do not default to maximum effort; many benchmarks are vendor-reported and scores vary by effort.'],
        },
        {
          id: 'qwen4-max', name: 'Qwen4-Max',
          vendor: ['阿里云通义千问', 'Alibaba Cloud Qwen'], tier: ['中文旗舰', 'Chinese flagship'],
          bestFor: ['中文写作与综合知识、复杂推理与编码、多模态长文档。', 'Chinese writing and general knowledge, complex reasoning and coding, multimodal long documents.'],
          price: ['$1.50 / $4.50（新加坡 / 国际区）', '$1.50 / $4.50 (Singapore / international)'],
          context: ['1M / 未核实', '1M / n/a'],
          caution: ['闭源 API；地区价差与部署范围会影响价格；输出仅文本。', 'Closed API; regional pricing and deployment scope vary; text output only.'],
        },
        {
          id: 'kimi-k3-1-pro', name: 'Kimi K3.1 Pro',
          vendor: ['月之暗面 Kimi', 'Moonshot AI Kimi'], tier: ['中文长文旗舰', 'Chinese long-form flagship'],
          bestFor: ['长文档与资料整理、长程 Agent 与工具调用、中文知识工作。', 'Long documents and research notes, long-horizon agents and tool calls, Chinese knowledge work.'],
          price: ['$2 / $10（Highspeed $4 / $20）', '$2 / $10 (Highspeed $4 / $20)'],
          context: ['1M / 未核实', '1M / n/a'],
          caution: ['Highspeed 档价格翻倍；更便宜的 K3.2 Flash 截至 2026-12-24 尚未开放 API 与权重。', 'Highspeed doubles the price; the cheaper K3.2 Flash had no public API or weights as of 2026-12-24.'],
        },
        {
          id: 'glm-5-4', name: 'GLM-5.4',
          vendor: ['智谱 Z.ai', 'Z.ai (Zhipu)'], tier: ['开源专家', 'Open-weight expert'],
          bestFor: ['长程编码与终端 / Agent 工作流、仓库级工程、多模态文档。', 'Long-horizon coding and terminal / agent workflows, repo-scale engineering, multimodal documents.'],
          price: ['$1.40 / $4.40（缓存输入 $0.26）', '$1.40 / $4.40 (cached input $0.26)'],
          context: ['1M / 128K', '1M / 128K'],
          caution: ['可能陷入过长思考循环，需监控延迟与成本。', 'Can fall into overly long reasoning loops — monitor latency and cost.'],
        },
        {
          id: 'minimax-m4', name: 'MiniMax-M4',
          vendor: ['MiniMax', 'MiniMax'], tier: ['开源专家', 'Open-weight expert'],
          bestFor: ['长程编码与大型仓库、多模态理解、长程 Agent。', 'Long-horizon coding and large repos, multimodal understanding, long-horizon agents.'],
          price: ['$0.80 / $3.10（Highspeed $1.60 / $6.20）', '$0.80 / $3.10 (Highspeed $1.60 / $6.20)'],
          context: ['1M / 524K（公开资料来源核验）', '1M / 524K (verified from public sources)'],
          caution: ['发布不足一个月，独立评测与稳定性资料少；先小流量试用。', 'Less than a month old with little independent evaluation or stability data; start with small volume.'],
        },
        {
          id: 'hunyuan-hy4', name: 'Hunyuan Hy4',
          vendor: ['腾讯混元', 'Tencent Hunyuan'], tier: ['国产专家', 'Domestic expert'],
          bestFor: ['复杂软件工程与长程任务、视觉理解与 Computer Use、长上下文。', 'Complex software engineering and long-horizon tasks, visual understanding and computer use, long context.'],
          price: ['¥6 / ¥18（2026-12-31 前 TokenHub 5 折）', '¥6 / ¥18 (50% off on TokenHub through 2026-12-31)'],
          context: ['1M / 未核实', '1M / n/a'],
          caution: ['2026-11-04 发布，独立实测少，先小流量；折扣到期后恢复原价。', 'Released 2026-11-04 with little independent testing; start small and expect list price after the discount.'],
        },
        {
          id: 'claude-opus-5-6', name: 'Claude Opus 5.6',
          vendor: ['Anthropic', 'Anthropic'], tier: ['顶级专家', 'Top expert'],
          bestFor: ['复杂调试、架构与算法、高难度编码与长程 Agent。', 'Complex debugging, architecture and algorithms, hard coding and long-horizon agents.'],
          price: ['$4 / $20（Batch 半价）', '$4 / $20 (Batch half price)'],
          context: ['1M / 128K', '1M / 128K'],
          caution: ['价格高；部分生物、网安与 AI 研究请求会路由旧模型；先用 medium，难题再升档。', 'Expensive; some bio, cybersecurity and AI-research requests are routed to older models; start at medium effort and step up for hard problems.'],
        },
        {
          id: 'gpt-6-3-astra', name: 'GPT-6.3 Astra',
          vendor: ['OpenAI', 'OpenAI'], tier: ['顶级专家', 'Top expert'],
          bestFor: ['最难编码与软件工程、深度研究与长程 Agent、音视频专业工作。', 'The hardest coding and software engineering, deep research and long-horizon agents, professional audio and video work.'],
          price: ['约 $8 / $40（公开资料来源核验）', 'About $8 / $40 (verified from public sources)'],
          context: ['1.05M / 128K', '1.05M / 128K'],
          caution: ['价格最高；持久模式为 API beta、分阶段开放；官方价页未直读。', 'Most expensive; persistent mode is an API beta with staged availability; price not read directly from an official page.'],
        },
      ],
    };
    function referenceLang(t) {
      return /[\u3400-\u9fff]/.test(typeof t === 'function' ? t('loading') : '') ? 0 : 1;
    }
    function referenceText(value, lang) {
      return Array.isArray(value) ? value[lang] : value;
    }
    function SavingsEstimator({ t }) {
      const id = useId();
      const [raw, setRaw] = useState({ share: '30', ratio: '10', overhead: '1' });
      const estimate = estimateSavings(raw);
      const errorText = (error) => {
        if (!error) return '';
        if (error.code === 'required') return t('estimateRequired');
        if (error.code === 'number') return t('estimateNumber');
        if (error.field === 'share') return t('estimateShareRange');
        if (error.field === 'ratio') return t('estimateRatioRange');
        return t('estimateOverheadRange');
      };
      const fields = [
        { field: 'share', label: t('estimateShare'), help: t('estimateShareHelp'), ...estimateLimits.share },
        { field: 'ratio', label: t('estimateRatio'), help: t('estimateRatioHelp'), ...estimateLimits.ratio },
        { field: 'overhead', label: t('estimateOverhead'), help: t('estimateOverheadHelp'), ...estimateLimits.overhead },
      ];
      const result = estimate.ok
        ? [
          element('p', { key: 'estimate-main' }, estimate.savedRatio < 0
            ? t('estimateMore', { newPercent: formatOne(estimate.newPercent), extraPercent: formatOne(-estimate.savedPercent) })
            : t('estimateSaved', { newPercent: formatOne(estimate.newPercent), savedPercent: formatOne(estimate.savedPercent) })),
          element('p', { key: 'estimate-basis' }, estimate.savedRatio < 0
            ? t('estimateMoreCost', { newCost: formatOne(estimate.newCost), extraCost: formatOne(-estimate.savedCost) })
            : t('estimateSavedCost', { newCost: formatOne(estimate.newCost), savedCost: formatOne(estimate.savedCost) })),
        ]
        : [element('p', { key: 'estimate-placeholder', className: 'submodel-muted' }, t('estimatePlaceholder'))];
      return element('section', {
        className: 'submodel-estimate', 'data-submodel-estimate': '', 'aria-labelledby': `${id}-title`,
      },
        element('div', { className: 'submodel-estimate-head' },
          element('span', { className: 'submodel-estimate-eyebrow' }, t('estimateEyebrow')),
          element('h4', { id: `${id}-title` }, t('estimateTitle')),
          element('p', { className: 'submodel-estimate-lead' }, t('estimateIntro'))),
        element('div', { className: 'submodel-estimate-fields' },
          fields.map(({ field, label, help, min, max, step }) => {
            const error = estimate.ok ? undefined : estimate.errors.find(item => item.field === field);
            const inputId = `${id}-${field}`;
            const helpId = `${inputId}-help`;
            const errorId = `${inputId}-error`;
            return element('div', { className: 'submodel-field submodel-estimate-field', key: field },
              element('label', { htmlFor: inputId }, label),
              element('input', { id: inputId, type: 'number', inputMode: step === 1 ? 'numeric' : 'decimal',
                'data-submodel-estimate-input': field, min, max, step, required: true,
                'aria-invalid': error ? 'true' : undefined,
                'aria-describedby': error ? `${helpId} ${errorId}` : helpId,
                value: raw[field],
                onChange: event => setRaw(previous => ({ ...previous, [field]: event.target.value })) }),
              element('p', { id: helpId, className: 'submodel-muted' }, help),
              error ? element('p', { id: errorId, className: 'submodel-field-error', 'data-submodel-estimate-error': field },
                errorText(error)) : null);
          })),
        element('div', { className: 'submodel-estimate-result', 'data-submodel-estimate-result': '',
          role: 'status', 'aria-live': 'polite' }, ...result),
        element('p', { className: 'submodel-estimate-formula' }, t('estimateFormula')),
        element('p', { className: 'submodel-estimate-note' }, t('estimateNote')));
    }
    function ModelReference({ t }) {
      const lang = referenceLang(t);
      const copy = MODEL_REFERENCE.copy;
      const say = (key) => referenceText(copy[key], lang);
      const label = (key) => `${say(key)}${lang === 0 ? '：' : ': '}`;
      const modelById = new Map(MODEL_REFERENCE.models.map((model) => [model.id, model]));
      return element('section', {
        className: 'submodel-reference', 'data-submodel-reference': '', 'aria-labelledby': 'submodel-reference-title',
      },
        element('div', { className: 'submodel-reference-head' },
          element('span', { className: 'submodel-reference-eyebrow' }, say('eyebrow')),
          element('h4', { id: 'submodel-reference-title' }, say('title')),
          element('p', { className: 'submodel-reference-lead' }, say('lead')),
          element('p', { className: 'submodel-reference-note' }, say('note'))),
        element('div', { className: 'submodel-reference-subhead' },
          element('h5', null, say('tasksTitle')),
          element('span', null, say('tasksHint'))),
        element('div', { className: 'submodel-reference-tasks' },
          MODEL_REFERENCE.tasks.map((task, index) => element('article', {
            className: 'submodel-ref-task', key: task.id, 'data-reference-task': task.id,
          },
            element('div', { className: 'submodel-ref-task-head' },
              element('span', { className: 'submodel-ref-rank' }, String(index + 1).padStart(2, '0')),
              element('h5', null, referenceText(task.title, lang))),
            element('div', { className: 'submodel-ref-picks' },
              task.models.map((id) => {
                const model = modelById.get(id);
                const valuePick = task.id === 'everyday-coding' && id === 'deepseek-v4-1-flash-1214';
                return element('span', { className: 'submodel-ref-pick', key: id },
                  referenceText(model.name, lang),
                  valuePick ? element('span', { className: 'submodel-ref-star' },
                    lang === 0 ? `（☆${say('valuePick')}）` : ` (☆ ${say('valuePick')})`) : null);
              })),
            element('p', { className: 'submodel-ref-why' },
              element('span', { className: 'submodel-ref-label' }, label('whyLabel')),
              referenceText(task.why, lang)),
            element('p', { className: 'submodel-ref-caution' },
              element('span', { className: 'submodel-ref-label' }, label('cautionLabel')),
              referenceText(task.caution, lang))))),
        element('details', { className: 'submodel-ref-catalog' },
          element('summary', null,
            say('catalogTitle'),
            element('span', { className: 'submodel-muted' }, say('catalogHint'))),
          element('div', { className: 'submodel-ref-models' },
            MODEL_REFERENCE.models.map((model) => element('article', {
              className: 'submodel-ref-model', key: model.id, 'data-reference-model': model.id,
            },
              element('div', { className: 'submodel-ref-model-top' },
                element('h5', null, referenceText(model.name, lang)),
                element('span', { className: 'submodel-ref-badge' }, referenceText(model.tier, lang))),
              element('p', { className: 'submodel-ref-vendor' }, referenceText(model.vendor, lang)),
              element('p', { className: 'submodel-ref-for' }, referenceText(model.bestFor, lang)),
              element('dl', { className: 'submodel-ref-facts' },
                element('dt', null, say('priceLabel')),
                element('dd', null, referenceText(model.price, lang)),
                element('dt', null, say('contextLabel')),
                element('dd', null, referenceText(model.context, lang))),
              element('p', { className: 'submodel-ref-model-caution' },
                label('cautionLabel'), referenceText(model.caution, lang)))))),
        element('p', { className: 'submodel-reference-foot' }, say('footer')));
    }
    const MODEL_SEEN_KEY = 'dsh-submodel:catalog-seen-routes-v1';
    const catalogEvents = [
      'auxiliary-model/changed',
      'llm/adapters-updated',
      'llm/models-updated',
      'settings/document-updated',
      'credentials/record-updated',
      'credentials/reference-updated',
    ];
    let memorySeenRoutes = null;
    const fields = ['modelGroups', 'watchdog', 'autoUpdate', 'autoEnableTeam'];
    const pair = ({ provider, model }) => ({ provider, model });
    const keyOf = (route) => JSON.stringify([route?.provider, route?.model]);
    const hasPair = (route) => Boolean(route?.provider && route?.model);
    const unique = (rows) => {
      const seen = new Set();
      return rows.filter(row => {
        const key = keyOf(row);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };
    const reorder = (rows, index, by) => {
      const next = rows.slice();
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    };
    const canonical = (value) => Array.isArray(value) ? value.map(canonical)
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
    const equal = (left, right) => JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
    const sourceOf = (store) => ({ listen: callback => store.subscribe(callback), read: () => store.getSnapshot() });
    const isReady = (snapshot) => snapshot.status === 'ready' && snapshot.value && Number.isSafeInteger(snapshot.revision);
    function modelCatalogCall(bound) {
      const models = typeof bound?.get === 'function' ? bound.get('remote.models') : undefined;
      if (typeof models?.catalog === 'function') return models.catalog();
      const session = bound?.remote?.session
        ?? (typeof bound?.get === 'function' ? bound.get('remote.session') : undefined);
      if (typeof session?.modelCatalog === 'function') return session.modelCatalog();
      return undefined;
    }
    const text = (name, value, className = 'submodel-muted') => element('p', { className, key: name }, value);
    const button = (label, onClick, disabled, ariaLabel, extra = {}) => element('button', {
      type: 'button', onClick, disabled, ...(ariaLabel === undefined ? {} : { 'aria-label': ariaLabel }), ...extra,
    }, label);
    const didLoad = (result) => result?.ok === true && Array.isArray(result.value?.groups);
    // A stalled catalog request must end in a retryable failure, never in an endless "loading" label.
    const catalogTimeoutMs = 15000;
    const withTimeout = (promise, milliseconds) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('model catalog request timed out')), milliseconds);
      Promise.resolve(promise).then(
        value => { clearTimeout(timer); resolve(value); },
        error => { clearTimeout(timer); reject(error); },
      );
    });
    // One rule set drives inline field errors, field visibility and the save-time check.
    const watchdogLimits = { warnTokens: [1, Number.MAX_SAFE_INTEGER], graceMs: [1000, 600000], maxRetries: [0, 2] };
    const modeFields = { off: [], notify: ['warnTokens'], stop: ['warnTokens', 'graceMs'], retry: ['warnTokens', 'maxRetries'] };
    const modeLabels = { off: 'off', notify: 'notify', stop: 'stop', retry: 'retryMode' };
    const statusTones = {
      saved: 'success', pending: 'attention', review: 'attention', reviewOverlap: 'warning', conflict: 'warning',
      reconnect: 'warning', offline: 'warning', saveFailed: 'danger', invalid: 'danger', transport: 'danger', loadFailed: 'danger',
      grantFailed: 'danger',
    };
    const invalidNumber = (field, raw) => {
      const [minimum, maximum] = watchdogLimits[field];
      const number = field === 'graceMs' && typeof raw !== 'number' ? NaN : Number(raw);
      return raw === '' || !Number.isSafeInteger(number) || number < minimum || number > maximum;
    };
    /** Directory label when the model is known; otherwise the saved route itself, so the user can tell which one it was. */
    const labelOf = (row, catalog) => catalog.get(keyOf(row))?.label ?? `${row.model} · ${row.provider}`;

    /** Number fields that matter for the chosen mode, plus any invalid value that would otherwise block saving unseen. */
    function watchdogFields(value) {
      const shown = new Set(modeFields[value?.mode] ?? []);
      for (const field of Object.keys(watchdogLimits)) if (invalidNumber(field, value?.[field])) shown.add(field);
      return shown;
    }

    /** Overview checks, derived only from the draft, the model directory and the host's subagent authorization. */
    function readinessOf({ groups, catalog, catalogStatus, allowed }) {
      const rows = unique([...groups.executors, ...groups.experts]);
      const unavailable = row => catalogStatus === 'ready' && !catalog.has(keyOf(row));
      const blocked = allowed ? rows.filter(row => !unavailable(row) && !allowed.has(keyOf(row))).length : 0;
      const missing = rows.filter(unavailable).length;
      const issues = [];
      if (groups.executors.length === 0) issues.push({ key: 'needExecutor' });
      if (blocked > 0) issues.push({ key: 'needAccess', count: blocked });
      if (missing > 0) issues.push({ key: 'unavailableSaved', count: missing });
      return issues;
    }

    /** Assumption ranges shared by the estimate function and the three inputs. */
    const estimateLimits = {
      share: { min: 0, max: 100, step: 1 },
      ratio: { min: 0, max: 100, step: 1 },
      overhead: { min: 1, max: 10, step: 0.1 },
    };

    /** Local what-if estimate of the cost after handing part of the work to a cheaper model. Pure and offline. */
    function estimateSavings(input) {
      const errors = [];
      const values = {};
      for (const field of ['share', 'ratio', 'overhead']) {
        const raw = input?.[field];
        const text = String(raw).trim();
        if (text === '') { errors.push({ field, code: 'required' }); continue; }
        const number = Number(text);
        if (!Number.isFinite(number)) { errors.push({ field, code: 'number' }); continue; }
        const { min, max } = estimateLimits[field];
        if (number < min || number > max) { errors.push({ field, code: 'range' }); continue; }
        values[field] = number;
      }
      if (errors.length > 0) return { ok: false, errors };
      const share = values.share / 100;
      const ratio = values.ratio / 100;
      const overhead = values.overhead;
      const newRatio = (1 - share) + share * ratio * overhead;
      const savedRatio = 1 - newRatio;
      return {
        ok: true, newRatio, savedRatio,
        newPercent: newRatio * 100, savedPercent: savedRatio * 100,
        newCost: newRatio * 100, savedCost: savedRatio * 100,
      };
    }

    /** One-decimal display for estimate values; rounds away floating-point noise and never shows "-0.0". */
    const formatOne = (value) => {
      const rounded = Math.round(value * 10) / 10;
      return (rounded === 0 ? 0 : rounded).toFixed(1);
    };

    function directoryOf(catalog) {
      const models = (catalog?.groups ?? []).flatMap((group) => (group.models ?? [])
        .filter(model => typeof model.name === 'string' && model.name.trim())
        .map(model => ({ provider: group.id, model: model.id, name: model.name,
          // The catalog group carries the provider's display name; fall back to its id.
          channel: typeof group.name === 'string' && group.name.trim() ? group.name.trim() : group.id,
          efforts: model.reasoning?.efforts ?? [] })));
      // Always name the owning channel: one model can be served by several routes,
      // and the host's own model lists print the provider beside every model.
      return unique(models).map(model => ({ ...model,
        label: model.channel ? `${model.name} · ${model.channel}` : model.name }));
    }

    function PickModel({ label, placeholder, rows, onPick }) {
      const id = useId();
      return element('div', { className: 'submodel-add' },
        element('label', { htmlFor: id }, label),
        element('select', { id, value: '', 'data-submodel-model-picker': '', disabled: rows.length === 0,
          onChange: event => { if (event.target.value !== '') onPick(rows[Number(event.target.value)]); } },
        element('option', { value: '', disabled: true }, placeholder),
        ...rows.map((row, index) => element('option', { key: keyOf(row), value: String(index) }, row.label))));
    }

    function importedGroups(settings) {
      if (Array.isArray(settings.modelGroups?.executors) && Array.isArray(settings.modelGroups?.experts)) return settings.modelGroups;
      const executor = settings.executor;
      return {
        executors: hasPair(executor) ? [{ ...pair(executor), note: '', reasoningEffort: executor.reasoningEffort ?? 'max' }] : [],
        experts: unique((settings.experts ?? []).filter(hasPair)).map(row => ({
          ...pair(row), reasoningEffort: row.reasoningEffort ?? '',
          note: ([row.model, `${row.provider}/${row.model}`].includes(row.label) ? '' : row.label ?? '').slice(0, 120),
        })),
      };
    }

    function RowEffort({ row, name, update, catalog, translate }) {
      const id = useId();
      const known = catalog.has(keyOf(row));
      const options = catalog.get(keyOf(row))?.efforts ?? [];
      const effort = row.reasoningEffort;
      return element('div', { className: 'submodel-field' }, element('label', { htmlFor: id }, translate('effort')),
        element('select', { id, value: effort, 'aria-label': `${translate('effort')}: ${name}`,
          onChange: event => update({ reasoningEffort: event.target.value }) },
          element('option', { value: '' }, translate('defaultEffort')),
          // Only a model the directory knows can prove its saved effort is gone; until then show the saved value.
          effort && !options.some(option => option.id === effort)
            ? element('option', { value: effort, disabled: known }, known ? translate('previousEffort') : effort) : null,
          ...options.map(option => element('option', { key: option.id, value: option.id }, option.name))));
    }

    function OrderedModels({ group, rows, update, models, catalog, catalogStatus, allowed, grant, translate }) {
      const title = translate(group);
      const executor = group === 'executors';
      const groupRef = useRef(null);
      const available = models.filter(model => !rows.some(row => keyOf(row) === keyOf(model)));
      const placeholder = catalogStatus === 'loading' ? translate('directoryLoading')
        : catalogStatus === 'offline' ? translate('offline')
          : catalogStatus === 'error' ? translate('directoryFailedAll')
            : available.length > 0 ? translate('chooseModel') : translate(models.length > 0 ? 'noMoreModels' : 'noModels');
      // Keyboard users keep their place: after a removal, focus the next row's remove button or the add picker.
      const focusAfterRemove = (index) => requestAnimationFrame(() => {
        const removes = groupRef.current?.querySelectorAll('[data-submodel-remove]') ?? [];
        (removes[Math.min(index, removes.length - 1)] ?? groupRef.current?.querySelector('[data-submodel-model-picker]'))?.focus();
      });
      return element('section', { ref: groupRef, className: 'submodel-group', 'data-submodel-group': group, 'aria-label': title },
        element('div', { className: 'submodel-group-head' }, element('h5', null, title),
          text('help', translate(executor ? 'executorHelp' : 'expertHelp'))),
        rows.length ? element('ol', { className: 'submodel-list' }, ...rows.map((row, index) => {
          const known = catalog.has(keyOf(row));
          const unavailable = !known && catalogStatus === 'ready';
          const name = labelOf(row, catalog);
          const updateRow = fields => update(rows.map((item, position) => position === index ? { ...item, ...fields } : item));
          return element('li', { key: keyOf(row), className: 'submodel-choice', 'data-submodel-primary': index === 0 ? '' : undefined },
            element('div', { className: 'submodel-choice-head' },
              element('span', { className: 'submodel-rank', 'aria-hidden': 'true' }, String(index + 1)),
              element('div', { className: 'submodel-choice-title' },
                element('span', { className: known ? 'submodel-model-name' : 'submodel-model-name submodel-muted' }, name),
                index === 0 ? element('span', { className: 'submodel-chip', 'data-tone': 'accent' }, translate('primary')) : null,
                unavailable ? element('span', { className: 'submodel-chip', 'data-tone': 'warning' }, translate('unavailableChip')) : null,
                !unavailable && allowed && !allowed.has(keyOf(row)) ? element('span', { className: 'submodel-chip', 'data-tone': 'warning',
                  'data-submodel-not-authorized': '' }, translate('notAuthorized')) : null),
              element('div', { className: 'submodel-row-actions' },
                // Boundary moves stay focusable (aria-disabled) so the focused arrow is not lost when its row reaches an end.
                button('↑', () => { if (index > 0) update(reorder(rows, index, -1)); }, undefined, `${translate('up')}: ${name}`,
                  { className: 'submodel-icon-button', title: translate('up'), 'aria-disabled': index === 0 ? 'true' : undefined }),
                button('↓', () => { if (index < rows.length - 1) update(reorder(rows, index, 1)); }, undefined, `${translate('down')}: ${name}`,
                  { className: 'submodel-icon-button', title: translate('down'), 'aria-disabled': index === rows.length - 1 ? 'true' : undefined }),
                button(translate('remove'), () => {
                  update(rows.filter((_item, position) => position !== index));
                  focusAfterRemove(index);
                }, false, `${translate('remove')}: ${name}`, { className: 'submodel-quiet-button', 'data-submodel-remove': '' }))),
            element('div', { className: 'submodel-choice-fields' },
              element('label', { className: 'submodel-field' }, element('span', null, translate('note')),
                element('input', { type: 'text', value: row.note, maxLength: 120, placeholder: translate('noteExample'),
                  'aria-label': `${translate('note')}: ${name}`, onChange: event => updateRow({ note: event.target.value }) })),
              element(RowEffort, { row, name, update: updateRow, catalog, translate })));
        })) : element('p', { className: 'submodel-empty', 'data-tone': executor ? 'warning' : undefined },
          translate(executor ? 'emptyExecutors' : 'emptyExperts')),
        element(PickModel, { label: translate(executor ? 'addExecutor' : 'addExpert'), placeholder, rows: available,
          // Picking a model IS the authorization: allow it for subagents at the same moment,
          // so the user never has to repeat the same choice under Plugins → Subagent.
          onPick: model => {
            update([...rows, { ...pair(model), note: '', reasoningEffort: '' }]);
            void grant([model]);
          } }));
    }

    function ModelFields({ settings, legacyLists, change, models, catalog, catalogStatus, reloadCatalog, allowed, grant, translate }) {
      const groups = importedGroups(settings);
      return element('section', { className: 'submodel-section', 'aria-label': translate('models') },
        element('div', { className: 'submodel-section-head' }, element('h4', null, translate('models')),
          text('order-help', translate('orderHelp'))),
        catalogStatus === 'ready' && models.length === 0
          ? element('div', { className: 'submodel-callout', 'data-tone': 'warning' },
            element('p', null, translate('noModelsHelp')), button(translate('retryCatalog'), reloadCatalog)) : null,
        catalogStatus === 'offline'
          ? element('div', { className: 'submodel-callout', 'data-tone': 'warning' }, element('p', null, translate('offline'))) : null,
        catalogStatus === 'partial' || catalogStatus === 'error'
          ? element('div', { className: 'submodel-callout', 'data-tone': 'warning' },
            element('p', null, translate(catalogStatus === 'error' ? 'directoryFailedAll' : 'directoryFailed')),
            button(translate('retryCatalog'), reloadCatalog)) : null,
        legacyLists ? element('p', { className: 'submodel-callout', 'data-tone': 'warning' }, translate('legacyLists')) : null,
        ...['executors', 'experts'].map(group => element(OrderedModels, { key: group, group, rows: groups[group],
          update: rows => change('modelGroups', { ...groups, [group]: rows }), models, catalog, catalogStatus, allowed, grant, translate })));
    }

    /** The page's focal point: what the saved draft does right now, and what is still missing. */
    function Overview({ groups, mode, issues, accessKnown, accessEnabled, changed, stale, numbersInvalid, catalogStatus, catalog, translate }) {
      const route = (key, rows, emptyKey, required) => element('div', { className: 'submodel-overview-row', key },
        element('dt', null, translate(key)),
        element('dd', rows.length ? null : { 'data-empty': required ? 'required' : 'optional' },
          rows.length ? labelOf(rows[0], catalog) : translate(emptyKey),
          rows.length > 1 ? element('span', { className: 'submodel-overview-more' }, translate('backups', { count: rows.length - 1 })) : null));
      const notes = issues.map(issue => ({ ...issue, tone: issue.key === 'needExecutor' ? 'danger' : 'warning' }));
      if (numbersInvalid) notes.push({ key: 'fixNumbers', tone: 'danger' });
      if (stale) notes.push({ key: 'staleDraft', tone: 'warning' });
      if (!accessKnown && groups.executors.length + groups.experts.length > 0) notes.push({ key: 'authorization', tone: 'info' });
      // Claim readiness only after the model directory and the authorization have actually been checked.
      if (notes.length === 0 && accessKnown && catalogStatus === 'ready') notes.push({ key: changed ? 'readyDraft' : 'readySaved', tone: 'success' });
      return element('section', { className: 'submodel-overview', 'aria-label': translate('overview') },
        element('h4', null, translate('overview')),
        element('dl', null,
          route('routine', groups.executors, 'notChosen', true),
          route('hard', groups.experts, 'optionalNone', false),
          element('div', { className: 'submodel-overview-row', key: 'watchdog' },
            element('dt', null, translate('watchdog')),
            element('dd', mode === 'off' ? { 'data-empty': 'optional' } : null, translate(modeLabels[mode] ?? 'off')))),
        notes.length ? element('ul', { className: 'submodel-checks' },
          ...notes.map(note => element('li', { key: note.key, 'data-tone': note.tone },
            translate(note.key === 'needAccess' && accessEnabled === false ? 'needAccessOff' : note.key,
              note.count === undefined ? undefined : { count: note.count })))) : null);
    }

    function NumberField({ title, field, value, minimum, maximum, step = 1, help, error, onChange }) {
      const id = useId();
      const described = [error ? `${id}-error` : '', help ? `${id}-help` : ''].filter(Boolean).join(' ');
      return element('div', { className: 'submodel-field' }, element('label', { htmlFor: id }, title),
        element('input', { id, type: 'number', inputMode: step === 1 ? 'numeric' : 'decimal',
          'data-submodel-number': field, min: minimum, max: maximum, step, required: true,
          'aria-invalid': error ? 'true' : undefined, 'aria-describedby': described || undefined,
          value: value ?? '', onChange: event => onChange(event.target.value) }),
        error ? element('p', { id: `${id}-error`, className: 'submodel-field-error' }, error) : null,
        help ? element('p', { id: `${id}-help`, className: 'submodel-muted' }, help) : null);
    }

    function graceMilliseconds(seconds) {
      const value = Number(seconds);
      const milliseconds = Math.round(value * 1000);
      return seconds !== '' && value === milliseconds / 1000 && milliseconds >= 1000 && milliseconds <= 600000
        ? milliseconds : seconds;
    }

    function MonitoringFields({ value, grouped, change, translate }) {
      const name = useId();
      const update = (patch) => change('watchdog', { ...value, ...patch });
      const shown = watchdogFields(value);
      const active = value.mode !== 'off';
      const error = (field, key) => invalidNumber(field, value[field]) ? translate(key) : undefined;
      return element('section', { className: 'submodel-section', 'aria-label': translate('watchdog') },
        element('div', { className: 'submodel-section-head' },
          element('h4', null, translate('watchdog'), element('span', { className: 'submodel-chip' }, translate('optional'))),
          text('watchdog-help', translate('watchdogHelp'))),
        element('fieldset', { className: 'submodel-modes', 'data-submodel-mode': value.mode },
          element('legend', null, translate('mode')),
          element('div', { className: 'submodel-mode-grid' }, ...Object.entries(modeLabels).map(([mode, label]) =>
            element('label', { key: mode, className: 'submodel-mode', 'data-checked': value.mode === mode ? '' : undefined },
              element('input', { type: 'radio', name, value: mode, checked: value.mode === mode, onChange: () => update({ mode }) }),
              element('span', { className: 'submodel-mode-text' },
                element('span', { className: 'submodel-mode-title' }, translate(label)),
                element('span', { className: 'submodel-muted' }, translate(`${label}Help`))))))),
        active || shown.size > 0 ? element('div', { className: 'submodel-rules' },
          active ? element('fieldset', null, element('legend', null, translate('tiers')),
            element('div', { className: 'submodel-choices' }, ...['executor', 'expert'].map(tier => element('label', { key: tier },
              element('input', { type: 'checkbox', checked: value.tiers.includes(tier),
                disabled: value.tiers.length === 1 && value.tiers.includes(tier),
                onChange: event => update({ tiers: event.target.checked ? [...value.tiers, tier] : value.tiers.filter(other => other !== tier) }) }),
              translate(`${tier}Tier`))))) : null,
          shown.has('warnTokens') ? element(NumberField, { field: 'usage', title: translate('warnTokens'), value: value.warnTokens,
            minimum: 1, maximum: Number.MAX_SAFE_INTEGER, help: translate('usageHelp'), error: error('warnTokens', 'invalidWarn'),
            onChange: val => update({ warnTokens: val }) }) : null,
          shown.has('graceMs') ? element(NumberField, { field: 'wait', title: translate('graceSeconds'), minimum: 1, maximum: 600, step: 0.001,
            value: typeof value.graceMs === 'number' ? value.graceMs / 1000 : value.graceMs,
            help: value.mode === 'stop' ? translate('manualStop') : undefined, error: error('graceMs', 'invalidGrace'),
            onChange: val => update({ graceMs: graceMilliseconds(val) }) }) : null,
          shown.has('maxRetries') ? element(NumberField, { field: 'switches', title: translate('maxRetries'), value: value.maxRetries,
            minimum: 0, maximum: 2, help: value.mode === 'retry' ? translate(grouped ? 'retryHelp' : 'legacyRetryHelp') : undefined,
            error: error('maxRetries', 'invalidRetries'), onChange: val => update({ maxRetries: val }) }) : null) : null);
    }

    function UpdateFields({ value, change, translate }) {
      const checked = value !== false;
      return element('section', { className: 'submodel-section', 'data-submodel-section': 'autoUpdate', 'aria-label': translate('autoUpdate') },
        element('div', { className: 'submodel-section-head' }, element('h4', null, translate('autoUpdate'))),
        element('label', { className: 'submodel-mode', 'data-checked': checked ? '' : undefined },
          element('input', { type: 'checkbox', checked, 'data-submodel-field': 'autoUpdate',
            onChange: event => change('autoUpdate', event.target.checked) }),
          element('span', { className: 'submodel-mode-text' },
            element('span', { className: 'submodel-mode-title' }, translate('autoUpdateToggle')),
            element('span', { className: 'submodel-muted' }, translate('autoUpdateHelp')))));
    }

    function AutoTeamFields({ value, change, translate }) {
      const checked = value !== false;
      return element('section', { className: 'submodel-section', 'data-submodel-section': 'autoEnableTeam', 'aria-label': translate('autoEnableTeam') },
        element('div', { className: 'submodel-section-head' }, element('h4', null, translate('autoEnableTeam'))),
        element('label', { className: 'submodel-mode', 'data-checked': checked ? '' : undefined },
          element('input', { type: 'checkbox', checked, 'data-submodel-field': 'autoEnableTeam',
            onChange: event => change('autoEnableTeam', event.target.checked) }),
          element('span', { className: 'submodel-mode-text' },
            element('span', { className: 'submodel-mode-title' }, translate('autoEnableTeamToggle')),
            element('span', { className: 'submodel-muted' }, translate('autoEnableTeamHelp')))));
    }

    const STAR_STORAGE_KEY = 'dsh-submodel:star-welcome-seen';
    const STAR_PENDING_KEY = 'dsh-submodel:star-welcome-pending';
    const STAR_EVENT = 'dsh-submodel:star-welcome';
    const STAR_URL = 'https://github.com/angel291592/dsh-submodel';
    let memoryStarSeen = false;
    let memoryStarPending = false;

    function starSeen() {
      if (memoryStarSeen) return true;
      try {
        if (window.localStorage.getItem(STAR_STORAGE_KEY) === '1') {
          memoryStarSeen = true;
          return true;
        }
      } catch { /* 存储不可用时只用本次页面的内存标记。 */ }
      return false;
    }

    function rememberStarSeen() {
      memoryStarSeen = true;
      memoryStarPending = false;
      try {
        window.localStorage.setItem(STAR_STORAGE_KEY, '1');
        window.localStorage.removeItem(STAR_PENDING_KEY);
      } catch { /* 同上。 */ }
    }

    function requestStar() {
      if (starSeen()) return false;
      memoryStarPending = true;
      try {
        window.localStorage.setItem(STAR_PENDING_KEY, '1');
        window.dispatchEvent(new Event(STAR_EVENT));
      } catch { /* 事件不可用时仍由待处理标记兜底。 */ }
      return true;
    }

    function takeStarPending() {
      let pending = memoryStarPending;
      memoryStarPending = false;
      try {
        if (window.localStorage.getItem(STAR_PENDING_KEY) === '1') pending = true;
        window.localStorage.removeItem(STAR_PENDING_KEY);
      } catch { /* 只看内存标记。 */ }
      return pending;
    }

    function starText(t, key) {
      if (typeof t === 'function') {
        try {
          const value = t(key);
          if (typeof value === 'string' && value !== '' && value !== key) return value;
        } catch { /* 回退到本地文案。 */ }
      }
      let language = 'en';
      try {
        const lang = (typeof document !== 'undefined' && document.documentElement?.lang) ||
          (typeof navigator !== 'undefined' && navigator.language) || '';
        if (String(lang).toLowerCase().startsWith('zh')) language = 'zh';
      } catch { /* 默认英文。 */ }
      return dictionaries[language]?.[key] ?? dictionaries.en[key] ?? key;
    }

    function StarDialog({ t, onClose }) {
      const titleId = useId();
      const bodyId = useId();
      const primary = useRef(null);
      useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [onClose]);
      useEffect(() => { try { primary.current?.focus?.(); } catch { /* 忽略焦点失败。 */ } }, []);
      const openStar = () => {
        try { window.open(STAR_URL, '_blank', 'noopener,noreferrer'); } catch { /* 忽略弹窗拦截。 */ }
        onClose();
      };
      return element('div', { className: 'submodel-star-scrim', role: 'presentation',
        onMouseDown: event => { if (event.target === event.currentTarget) onClose(); } },
        element('div', { className: 'submodel-star-card', role: 'dialog', 'aria-modal': 'true',
          'aria-labelledby': titleId, 'aria-describedby': bodyId },
          element('div', { className: 'submodel-star-badge', 'aria-hidden': 'true' }, '★'),
          element('h3', { id: titleId, className: 'submodel-star-title' }, starText(t, 'starTitle')),
          element('p', { id: bodyId, className: 'submodel-star-body' }, starText(t, 'starBody')),
          element('div', { className: 'submodel-star-actions' },
            element('button', { type: 'button', className: 'submodel-star-later', onClick: onClose }, starText(t, 'starLater')),
            element('button', { type: 'button', className: 'submodel-star-action', ref: primary, onClick: openStar }, starText(t, 'starAction')))));
    }

    function StarHost({ t }) {
      const [open, setOpen] = useState(false);
      useEffect(() => {
        if (takeStarPending()) { setOpen(true); return undefined; }
        if (starSeen()) return undefined;
        let alive = true;
        let timer;
        const show = () => {
          if (!alive || starSeen()) return;
          if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
          memoryStarPending = false;
          try { window.localStorage.removeItem(STAR_PENDING_KEY); } catch { /* 忽略存储失败。 */ }
          setOpen(true);
        };
        window.addEventListener(STAR_EVENT, show);
        timer = setTimeout(show, 1200);
        return () => {
          alive = false;
          if (timer !== undefined) clearTimeout(timer);
          window.removeEventListener(STAR_EVENT, show);
        };
      }, []);
      if (!open) return null;
      const close = () => { setOpen(false); rememberStarSeen(); };
      return element('div', { className: 'submodel-star-root' },
        element('style', null, starStyle),
        element(StarDialog, { t, onClose: close }));
    }

    function StarActivation() {
      useEffect(() => { requestStar(); }, []);
      return null;
    }

    function loadSeenRoutes() {
      if (memorySeenRoutes !== null) return new Set(memorySeenRoutes);
      try {
        const raw = window.localStorage.getItem(MODEL_SEEN_KEY);
        if (raw === null) return null;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed) || parsed.some(entry => typeof entry !== 'string')) return null;
        memorySeenRoutes = parsed;
        return new Set(parsed);
      } catch { return null; }
    }

    function saveSeenRoutes(seen) {
      memorySeenRoutes = [...seen];
      try { window.localStorage.setItem(MODEL_SEEN_KEY, JSON.stringify(memorySeenRoutes)); } catch { /* 存储不可用时保留本页基线。 */ }
    }

    function configuredRouteKeys(snapshot) {
      if (!isReady(snapshot)) return new Set();
      const groups = importedGroups(snapshot.value ?? {});
      return new Set([...groups.executors, ...groups.experts].filter(hasPair).map(keyOf));
    }

    function noticeText(t, key, params) {
      let template;
      if (typeof t === 'function') {
        try {
          const value = params === undefined ? t(key) : t(key, params);
          if (typeof value === 'string' && value !== '' && value !== key) template = value;
        } catch { /* 回退到本地文案。 */ }
      }
      if (template === undefined) template = starText(undefined, key);
      if (params) for (const [name, value] of Object.entries(params)) template = template.split(`{${name}}`).join(String(value));
      return template;
    }

    function makeModelNotice({ form, generation, getRemote, catalogCall, openSettings }) {
      const formSource = sourceOf(form);
      const generationSource = sourceOf(generation);
      return function ModelNoticeHost({ t }) {
        const saved = useSyncExternalStore(formSource.listen, formSource.read);
        const epoch = useSyncExternalStore(generationSource.listen, generationSource.read);
        const [notice, setNotice] = useState(null);
        const pendingRef = useRef([]);
        const routesRef = useRef(null);
        const initializedRef = useRef(false);

        function showRoutes(routes) {
          setNotice(routes.length > 0 ? { routes } : null);
        }

        function rememberRoutes(routes) {
          if (routes.length === 0) return;
          const next = new Set(loadSeenRoutes() ?? []);
          let changed = false;
          for (const row of routes) {
            const key = keyOf(row);
            if (next.has(key)) continue;
            next.add(key);
            changed = true;
          }
          if (changed) saveSeenRoutes(next);
        }

        function ingestRoutes(rows, snapshot) {
          routesRef.current = rows;
          if (!initializedRef.current) {
            if (!isReady(snapshot)) return;
            const seen = loadSeenRoutes();
            const configured = configuredRouteKeys(snapshot);
            initializedRef.current = true;
            if (seen === null && configured.size === 0) {
              // First install with no saved models: record the current catalog silently.
              saveSeenRoutes(new Set(rows.map(keyOf)));
              return;
            }
            const known = seen ?? new Set();
            rememberRoutes(rows.filter(row => configured.has(keyOf(row))));
            const additions = unique(rows.filter(row => !known.has(keyOf(row)) && !configured.has(keyOf(row))));
            if (additions.length === 0) return;
            pendingRef.current = unique([...pendingRef.current, ...additions]);
            showRoutes(pendingRef.current);
            return;
          }
          const seen = loadSeenRoutes() ?? new Set();
          const configured = configuredRouteKeys(snapshot);
          const fresh = unique(rows.filter(row => !seen.has(keyOf(row))));
          if (fresh.length === 0) return;
          // Models already saved in the active groups never need a notice; remember them at once.
          rememberRoutes(fresh.filter(row => configured.has(keyOf(row))));
          const additions = fresh.filter(row => !configured.has(keyOf(row)));
          if (additions.length === 0) return;
          pendingRef.current = unique([...pendingRef.current, ...additions]);
          showRoutes(pendingRef.current);
        }

        function reconcileSnapshot(snapshot) {
          if (!initializedRef.current || !isReady(snapshot) || pendingRef.current.length === 0) return;
          const configured = configuredRouteKeys(snapshot);
          const resolved = pendingRef.current.filter(row => configured.has(keyOf(row)));
          rememberRoutes(resolved);
          const remaining = pendingRef.current.filter(row => !configured.has(keyOf(row)));
          if (remaining.length === pendingRef.current.length) return;
          pendingRef.current = remaining;
          showRoutes(remaining);
        }

        useEffect(() => {
          if (!initializedRef.current) {
            if (routesRef.current && saved && saved.status !== 'loading') ingestRoutes(routesRef.current, saved);
          } else {
            reconcileSnapshot(saved);
          }
        }, [saved]);

        useEffect(() => {
          if (!epoch) return undefined;
          let cancelled = false;
          let requestId = 0;
          let timer;
          const remote = getRemote?.();
          const refresh = () => {
            if (cancelled || generationSource.read() !== epoch) return;
            const mine = ++requestId;
            const accept = (result) => {
              if (cancelled || generationSource.read() !== epoch || mine !== requestId) return;
              // A partial catalog (one channel failed to load) must not be recorded as "seen":
              // its missing models would otherwise look brand new when that channel recovers.
              if (didLoad(result) && !result.value.failures?.length) ingestRoutes(directoryOf(result.value), formSource.read());
            };
            Promise.resolve().then(() => {
              const pending = catalogCall();
              if (pending === undefined) throw new Error('model catalog is unavailable');
              return withTimeout(pending, catalogTimeoutMs);
            }).then(accept, () => {});
          };
          const schedule = () => {
            if (cancelled) return;
            if (timer !== undefined) clearTimeout(timer);
            timer = setTimeout(() => { timer = undefined; refresh(); }, 300);
          };
          const offs = [];
          for (const name of catalogEvents) {
            try {
              const off = remote?.$on?.(name, schedule);
              if (typeof off === 'function') offs.push(off);
            } catch { /* 宿主旧版本可能没有该事件。 */ }
          }
          refresh();
          return () => {
            cancelled = true;
            if (timer !== undefined) clearTimeout(timer);
            for (const off of offs) { try { off(); } catch { /* 忽略清理失败。 */ } }
          };
        }, [epoch]);

        if (!notice || notice.routes.length === 0) return null;
        const languageZh = /[\u3400-\u9fff]/.test(noticeText(t, 'newModelTitle'));
        const names = notice.routes.slice(0, 3).map(row => row.label || `${row.model} · ${row.provider}`).join(languageZh ? '、' : ', ');
        const line = noticeText(t, notice.routes.length > 3 ? 'newModelMore' : 'newModelList', {
          names, count: notice.routes.length - 3,
        });
        const dismiss = () => {
          rememberRoutes(pendingRef.current);
          pendingRef.current = [];
          setNotice(null);
        };
        const go = () => {
          let opened;
          try { opened = openSettings?.(); } catch { opened = false; }
          if (opened !== false) dismiss();
        };
        return element('aside', { className: 'submodel-notice-root', role: 'status', 'aria-live': 'polite', 'data-submodel-new-model': '' },
          element('style', null, noticeStyle),
          element('p', { className: 'submodel-notice-title' }, noticeText(t, 'newModelTitle')),
          element('p', { className: 'submodel-notice-body' }, noticeText(t, 'newModelBody')),
          element('p', { className: 'submodel-notice-list' }, line),
          element('div', { className: 'submodel-notice-actions' },
            element('button', { type: 'button', className: 'submodel-notice-later', onClick: dismiss }, noticeText(t, 'newModelLater')),
            element('button', { type: 'button', className: 'submodel-notice-go', onClick: go }, noticeText(t, 'newModelGo'))));
      };
    }

    function makeEditor({ form, authForm, mirror, generation, getRemote, catalogCall }) {
      const snapshotSource = sourceOf(form);
      const authSource = sourceOf(authForm);
      const mirrorSource = sourceOf(mirror);
      const generationSource = sourceOf(generation);
      return function Editor({ t: translate }) {
        const saved = useSyncExternalStore(snapshotSource.listen, snapshotSource.read);
        const authorization = useSyncExternalStore(authSource.listen, authSource.read);
        const mirrorState = useSyncExternalStore(mirrorSource.listen, mirrorSource.read);
        const epoch = useSyncExternalStore(generationSource.listen, generationSource.read);
        const [catalogState, setCatalogState] = useState({ status: 'loading' });
        const [catalogAttempt, setCatalogAttempt] = useState(0);
        const [draft, setDraft] = useState(null);
        const [feedback, setFeedback] = useState('');
        const [saving, setSaving] = useState(false);
        const active = useRef(false);
        const busy = useRef(false);
        useEffect(() => {
          active.current = true;
          return () => { active.current = false; };
        }, []);
        useEffect(() => {
          if (!epoch) { setCatalogState({ status: 'offline' }); return undefined; }
          let cancelled = false;
          const remote = getRemote();
          const refresh = () => {
            if (cancelled || generationSource.read() !== epoch) return;
            setCatalogState({ status: 'loading' });
            const accept = (result) => {
              if (cancelled || generationSource.read() !== epoch) return;
              setCatalogState(didLoad(result) ? { status: result.value.failures?.length ? 'partial' : 'ready', value: result.value }
                : { status: 'error' });
            };
            Promise.resolve().then(() => {
              const pending = catalogCall();
              if (pending === undefined) throw new Error('model catalog is unavailable');
              return withTimeout(pending, catalogTimeoutMs);
            })
              .then(accept, () => accept(undefined));
          };
          const off = remote.$on?.('llm/adapters-updated', refresh);
          let offModels;
          try { offModels = remote.$on?.('llm/models-updated', refresh); } catch {}
          refresh();
          return () => {
            cancelled = true;
            off?.();
            offModels?.();
          };
        }, [epoch, catalogAttempt]);
        // A success note pins the save bar so it stays in view; let it go once it has been read.
        useEffect(() => {
          if (feedback !== 'saved') return undefined;
          const timer = setTimeout(() => setFeedback(current => (current === 'saved' ? '' : current)), 4000);
          return () => clearTimeout(timer);
        }, [feedback]);

        // A newer connection does not invalidate the page: the settings mirror refreshes itself
        // and a draft is only held back until the user reviews it against the fresh values.
        const draftFromOlderConnection = draft !== null && draft.epoch !== epoch;
        const ready = isReady(saved);
        const isStale = ready && draft !== null && (saved.revision !== draft.revision || draftFromOlderConnection);
        const canEdit = ready && saved.writable && Boolean(epoch) && !mirrorState.error;
        const settings = { ...saved.value, ...draft?.changes };
        const models = directoryOf(catalogState.value);
        const catalog = new Map(models.map(model => [keyOf(model), model]));
        const allowed = isReady(authorization)
          ? new Set((authorization.value.enabled ? authorization.value.allowedModels ?? [] : []).map(keyOf)) : undefined;
        // Selecting a model IS the authorization. The host's subagent allowlist is written at the
        // same moment a model is added, again after a save for the saved set, and once when this
        // page opens for routes chosen before automatic authorization existed. A refused write
        // keeps the warning chip visible instead of pretending the model can be delegated to.
        const grantedSignature = useRef('');
        async function grant(rows) {
          const wanted = unique(rows.filter(hasPair).map(pair));
          if (wanted.length === 0 || typeof authForm?.mutate !== 'function') return false;
          for (let attempt = 0; attempt < 2; attempt += 1) {
            const current = authSource.read();
            if (!isReady(current) || !current.writable) return false;
            const value = current.value ?? {};
            const existing = Array.isArray(value.allowedModels) ? value.allowedModels.filter(hasPair).map(pair) : [];
            const missing = wanted.filter(row => !existing.some(item => keyOf(item) === keyOf(row)));
            if (missing.length === 0 && value.enabled === true) return true;
            const operations = [{ op: 'set', path: ['allowedModels'], value: [...existing, ...missing] }];
            // An allowlist is inert while model selection is off, so enable it in the same write;
            // otherwise the authorization would look done and still be ignored.
            if (value.enabled !== true) operations.push({ op: 'set', path: ['enabled'], value: true });
            try {
              if (await authForm.mutate(operations, current.revision)) return true;
            } catch { /* Retry once with a freshly read revision, then let the chip report it. */ }
          }
          return false;
        }
        // Repair routes chosen before this existed: opening the page once is enough, and the same
        // pair of revisions is never attempted again.
        useEffect(() => {
          if (!isReady(saved) || !isReady(authorization) || !saved.writable) return;
          const signature = `${saved.revision}:${authorization.revision}`;
          if (grantedSignature.current === signature) return;
          grantedSignature.current = signature;
          const groups = importedGroups(saved.value);
          void grant([...groups.executors, ...groups.experts]).then(granted => {
            if (granted === false && active.current) setFeedback('grantFailed');
          });
        }, [saved, authorization]);
        const reload = () => globalThis.location.reload();
        const reloadCatalog = () => setCatalogAttempt(previous => previous + 1);
        const changed = draft !== null && Object.keys(draft.changes).length > 0;

        function edit(field, value) {
          if (!canEdit || busy.current) return;
          if (feedback !== 'conflict') setFeedback('');
          setDraft(old => {
            const base = old ?? { revision: saved.revision, epoch, source: saved.value, changes: {} };
            const changes = { ...base.changes };
            if (equal(value, base.source[field])) delete changes[field];
            else changes[field] = structuredClone(value);
            return Object.keys(changes).length > 0 ? { ...base, changes } : null;
          });
        }

        function review() {
          const current = snapshotSource.read();
          if (draft === null || !isReady(current) || !current.writable) return;
          const changes = { ...draft.changes };
          let overlap = false;
          if (changes.modelGroups) {
            const previous = importedGroups(draft.source);
            const savedGroups = importedGroups(current.value);
            const draftGroups = { ...changes.modelGroups };
            for (const group of ['executors', 'experts']) {
              if (equal(draftGroups[group], previous[group])) draftGroups[group] = savedGroups[group];
              else if (!equal(savedGroups[group], previous[group]) && !equal(savedGroups[group], draftGroups[group])) overlap = true;
            }
            changes.modelGroups = draftGroups;
          }
          for (const field of fields) {
            if (equal(changes[field], current.value[field])) delete changes[field];
            else if (field === 'watchdog' && changes.watchdog && !equal(draft.source.watchdog, current.value.watchdog)) overlap = true;
            else if ((field === 'autoUpdate' || field === 'autoEnableTeam') && Object.hasOwn(changes, field) &&
              !equal(draft.source[field], current.value[field])) overlap = true;
          }
          const changed = Object.keys(changes).length > 0;
          setDraft(changed ? { ...draft, changes, source: current.value, revision: current.revision, epoch } : null);
          setFeedback(changed ? (overlap ? 'reviewOverlap' : 'review') : 'noChanges');
        }

        async function save(event) {
          event.preventDefault();
          if (!canEdit || !changed || busy.current) return;
          const before = snapshotSource.read();
          if (before.revision !== draft.revision) { setFeedback('conflict'); return; }
          if (!isReady(before) || !before.writable) return;
          const patch = structuredClone(draft.changes);
          if (patch.watchdog) {
            for (const field of Object.keys(watchdogLimits)) {
              const raw = patch.watchdog[field];
              if (invalidNumber(field, raw)) {
                setFeedback('invalid');
                event.currentTarget.querySelector('[aria-invalid="true"]')?.focus();
                return;
              }
              patch.watchdog[field] = Number(raw);
            }
          }
          const operations = fields.filter(field => Object.hasOwn(patch, field))
            .map(field => ({ op: 'set', path: [field], value: patch[field] }));
          const currentConnection = () => active.current;
          busy.current = true;
          setSaving(true);
          setFeedback('');
          try {
            const success = await form.mutate(operations, draft.revision);
            if (!currentConnection()) return;
            const after = snapshotSource.read();
            if (success && isReady(after) && operations.every(op => equal(after.value[op.path[0]], op.value))) {
              setDraft(null);
              setFeedback('saved');
              // The saved set is what the next delegation actually uses, so allow all of it too;
              // this also repairs a save made before automatic authorization existed.
              const savedGroups = importedGroups(after.value);
              void grant([...savedGroups.executors, ...savedGroups.experts]).then(granted => {
                if (granted === false && active.current) setFeedback('grantFailed');
              });
            } else if (after.revision !== draft.revision) setFeedback('conflict');
            else setFeedback(mirrorSource.read().error ? 'transport' : 'saveFailed');
          } catch {
            if (currentConnection()) setFeedback('transport');
          } finally {
            busy.current = false;
            if (active.current) setSaving(false);
          }
        }

        const problem = !epoch ? (ready ? 'offline' : 'loading') : mirrorState.error ? 'loadFailed'
          : saved.status === 'unavailable' ? 'unavailable' : !ready ? 'loading' : !saved.writable ? 'readOnly' : '';
        const staleKind = draftFromOlderConnection ? 'reconnect' : 'conflict';
        const status = problem || (saving ? 'saving' : isStale ? staleKind : feedback || (changed ? 'pending' : ''));
        // Problems and unreviewed drafts stay at the top of the page; the save bar is the second copy.
        // Before the first loaded snapshot the page renders its own state box, so no banner is needed.
        const banner = ready ? problem || (isStale && canEdit ? staleKind : '') : '';
        const availableModels = ['loading', 'error', 'offline'].includes(catalogState.status) ? [] : models;
        const groups = importedGroups(settings);
        const numbersInvalid = Boolean(settings.watchdog)
          && Object.keys(watchdogLimits).some(field => invalidNumber(field, settings.watchdog[field]));
        const feedbackLine = element('p', { className: 'submodel-feedback', role: banner ? undefined : 'status',
          'data-tone': status && status !== banner ? statusTones[status] ?? 'neutral' : undefined },
          status && status !== banner ? translate(status) : '');
        const recovery = problem === 'loadFailed' || problem === 'transport'
          ? button(translate('retry'), reload, saving) : null;
        const staleAction = isStale && canEdit ? button(translate('retain'), review, saving) : null;
        const bannerLine = banner ? element('div', { className: 'submodel-banner', role: 'alert',
          'data-tone': statusTones[banner] ?? 'warning' },
          element('p', null, translate(banner)), banner === staleKind ? staleAction : recovery) : null;
        return element('section', { className: 'submodel-settings', 'data-submodel-settings': '' }, element('style', null, style),
          ready ? element('form', { onSubmit: save, noValidate: true, 'aria-busy': saving },
            bannerLine,
            element('fieldset', { disabled: !canEdit || saving, className: 'submodel-models', 'data-locked': canEdit ? undefined : '' },
              element(Overview, { groups, mode: settings.watchdog?.mode ?? 'off', changed, stale: isStale, numbersInvalid,
                catalogStatus: catalogState.status, catalog, translate, accessKnown: allowed !== undefined,
                accessEnabled: isReady(authorization) ? authorization.value.enabled === true : undefined,
                issues: readinessOf({ groups, catalog, catalogStatus: catalogState.status, allowed }) }),
              element(ModelFields, { settings, legacyLists: !saved.value.modelGroups?.executors &&
                (saved.value.fallbacks?.length > 0 || saved.value.watchdog?.mode === 'retry'),
                change: edit, models: availableModels, catalog, catalogStatus: catalogState.status, reloadCatalog, allowed, grant, translate }),
              element(MonitoringFields, { value: settings.watchdog, grouped: Boolean(settings.modelGroups?.executors), change: edit, translate }),
              element(AutoTeamFields, { value: settings.autoEnableTeam, change: edit, translate }),
              element(UpdateFields, { value: settings.autoUpdate, change: edit, translate })),
            element('div', { className: 'submodel-savebar',
              'data-pinned': changed || saving || isStale || banner !== '' || feedback !== '' ? '' : undefined },
              feedbackLine,
            element('div', { className: 'submodel-savebar-actions' },
                recovery,
                staleAction,
                changed ? button(translate('discard'), () => { setDraft(null); setFeedback(''); }, saving) : null,
                element('button', { type: 'submit', className: 'submodel-save', disabled: !canEdit || !changed || isStale || saving },
                  translate('save')))))
            : element('div', { className: 'submodel-state' }, feedbackLine, recovery),
          element(SavingsEstimator, { t: translate }),
          element(ModelReference, { t: translate }));
      };
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(namespace, dictionaries));
        const listeners = new Set();
        let Editor;
        const readEditor = () => Editor;
        const subscribe = (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        };
        const updateEditor = (component) => {
          Editor = component;
          for (const listener of listeners) listener();
        };
        const noticeListeners = new Set();
        let ModelNotice;
        const readNotice = () => ModelNotice;
        const subscribeNotice = (listener) => {
          noticeListeners.add(listener);
          return () => noticeListeners.delete(listener);
        };
        const updateNotice = (component) => {
          ModelNotice = component;
          for (const listener of noticeListeners) listener();
        };
        const openSettings = () => {
          const serviceOf = (name) => (typeof ctx.get === 'function' ? ctx.get(name) : ctx[name]);
          const navigation = serviceOf('pluginNavigation');
          if (typeof navigation?.openBundle === 'function') {
            try { navigation.openBundle('dsh-submodel'); return true; } catch { /* 回退到插件列表。 */ }
          }
          const layout = serviceOf('layout');
          if (typeof layout?.selectPanel === 'function') {
            try { layout.selectPanel('plugins'); return true; } catch { /* 交给旧宿主。 */ }
          }
          return false;
        };
        ctx.inject(['configForms', 'connection', 'remote', 'remote.session'], (bound) => {
          const forms = bound.configForms;
          const { generation } = bound.connection;
          // The generation is read by the editor itself: a replaced connection refreshes the
          // settings mirror in place, so the page keeps working instead of demanding a reload.
          updateEditor(makeEditor({
            form: forms.get('submodel'), authForm: forms.get('subagent-model-selection-settings'),
            mirror: forms.describe(), generation, getRemote: () => bound.remote,
            catalogCall: () => modelCatalogCall(bound),
          }));
          updateNotice(makeModelNotice({
            form: forms.get('submodel'), generation, getRemote: () => bound.remote,
            catalogCall: () => modelCatalogCall(bound), openSettings,
          }));
          return () => {
            updateEditor(undefined);
            updateNotice(undefined);
          };
        });
        function Panel({ t: translate, view }) {
          const Settings = useSyncExternalStore(subscribe, readEditor);
          if (view !== 'page') return null;
          return Settings ? element(Settings, { t: translate }) : element('section', {
            className: 'submodel-settings', 'data-submodel-settings': '',
          }, element('p', { role: 'status' }, translate('unavailable')));
        }
        function ModelNoticeSlot({ t }) {
          const Notice = useSyncExternalStore(subscribeNotice, readNotice);
          return Notice ? element(Notice, { t }) : null;
        }
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config', id: 'submodel-settings', key: 'dsh-submodel', locale: namespace,
        }, Panel));
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'submodel-star-welcome', locale: namespace,
        }, StarHost));
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'submodel-new-model', locale: namespace,
        }, ModelNoticeSlot));
        ctx.slots.inject('plugins.bundle.activation', () => ctx.slots.register({
          name: 'plugins.bundle.activation', key: 'dsh-submodel',
        }, StarActivation));
      },
    };
  },
});
