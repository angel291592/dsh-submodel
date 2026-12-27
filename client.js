window.__ModuleLoader__.load({
  id: 'dsh-submodel',
  factory(require) {
    const { createElement: element, useEffect, useId, useRef, useState, useSyncExternalStore } = require('react');
    const namespace = 'submodel.settings';
    const dictionaries = {
      en: {
        title: 'Delegation settings', loading: 'Loading settings…', unavailable: 'Settings are unavailable in this profile.',
        intro: 'When the main model hands work to a subagent, it picks from these groups in order and reads your notes. Saved changes apply to new conversations.',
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
        models: 'Delegation models', orderHelp: 'Put your usual choice first. The main model sees this order and your notes, and can choose a different starting model for the task.',
        executors: 'Cost-effective models', experts: 'Expert models',
        executorHelp: 'For routine work such as reading files and checking results.', expertHelp: 'For difficult decisions and problems that need stronger reasoning.',
        primary: 'Usual starting point',
        emptyExecutors: 'No cost-effective model yet. Pick one below so the main model can hand off everyday tasks.',
        emptyExperts: 'No expert model yet. This group can stay empty; add one when difficult problems should go to a stronger model.',
        chooseModel: 'Choose a model', addExecutor: 'Add a cost-effective model', addExpert: 'Add an expert model',
        note: 'Use for', noteExample: 'For example, coding first',
        effort: 'Reasoning effort', defaultEffort: 'Model default', previousEffort: 'Saved effort (currently unavailable)',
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
        starTitle: 'We would appreciate your support',
        starBody: 'If this plugin is helpful to you, a star on GitHub supports the creator in continuing to improve it. It only takes a moment.',
        starAction: 'Star on GitHub', starLater: 'Maybe later',
      },
      zh: {
        title: '派活设置', loading: '正在加载设置', unavailable: '当前配置环境没有可用的设置页。',
        intro: '主模型把任务交给子代理时，会按这里的分组和顺序挑选模型，并参考你写的用途备注。保存后对新会话生效。',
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
        models: '派活模型', orderHelp: '常用模型排在第一位。主模型会看到顺序和备注，也可以按任务选择从哪一位开始。',
        executors: '性价比模型', experts: '专家模型',
        executorHelp: '适合查资料、读文件和验证结果等日常任务。', expertHelp: '适合棘手的判断和需要更强推理的任务。',
        primary: '通常从这里开始',
        emptyExecutors: '还没有性价比模型。从下面选一个，主模型就能把日常任务交给它。',
        emptyExperts: '还没有专家模型。这一组可以留空；想让棘手问题升级给更强的模型时再添加。',
        chooseModel: '选择模型', addExecutor: '添加性价比模型', addExpert: '添加专家模型',
        note: '用途备注', noteExample: '例如：代码优先',
        effort: '默认推理强度', defaultEffort: '模型默认', previousEffort: '已保存档位（当前不可用）',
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
        starTitle: '希望得到您的支持',
        starBody: '如果这个插件对您有帮助，欢迎到 GitHub 点个星，以便创作者持续优化。只需一小会儿。',
        starAction: '去 GitHub 点星', starLater: '以后再说',
      },
    };
    const style = `
      .submodel-settings {container-type:inline-size;display:grid;gap:20px;min-width:0;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:1.5}
      .submodel-settings [hidden] {display:none}
      .submodel-settings :is(h3,h4,h5,p,dl,dd,ol,ul) {margin:0;overflow-wrap:anywhere}
      .submodel-settings :is(ol,ul) {padding:0;list-style:none}
      .submodel-settings fieldset {margin:0;padding:0;border:0;min-width:0}
      .submodel-settings legend {padding:0;margin-bottom:8px;font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-secondary)}
      .submodel-header {display:grid;gap:4px}
      .submodel-header h3 {font-size:16px;line-height:24px;font-weight:600}
      .submodel-intro {max-width:72ch;color:var(--dsw-alias-label-secondary);line-height:22px;text-wrap:pretty}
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
      @container (max-width:600px) {
        .submodel-overview dl {grid-template-columns:minmax(0,1fr);gap:2px}
        .submodel-overview dd {margin-bottom:8px}
        .submodel-choice-fields,.submodel-mode-grid {grid-template-columns:minmax(0,1fr)}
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
    const fields = ['modelGroups', 'watchdog', 'autoUpdate'];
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
            else if (field === 'autoUpdate' && Object.hasOwn(changes, 'autoUpdate') &&
              !equal(draft.source.autoUpdate, current.value.autoUpdate)) overlap = true;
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
          element('header', { className: 'submodel-header' },
            element('h3', null, translate('title')),
            element('p', { className: 'submodel-intro' }, translate('intro'))),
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
            : element('div', { className: 'submodel-state' }, feedbackLine, recovery));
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
          return () => {
            updateEditor(undefined);
          };
        });
        function Panel({ t: translate, view }) {
          const Settings = useSyncExternalStore(subscribe, readEditor);
          if (view !== 'page') return null;
          return Settings ? element(Settings, { t: translate }) : element('section', {
            className: 'submodel-settings', 'data-submodel-settings': '',
          }, element('h3', null, translate('title')), element('p', { role: 'status' }, translate('unavailable')));
        }
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config', id: 'submodel-settings', key: 'dsh-submodel', locale: namespace,
        }, Panel));
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'submodel-star-welcome', locale: namespace,
        }, StarHost));
        ctx.slots.inject('plugins.bundle.activation', () => ctx.slots.register({
          name: 'plugins.bundle.activation', key: 'dsh-submodel',
        }, StarActivation));
      },
    };
  },
});
