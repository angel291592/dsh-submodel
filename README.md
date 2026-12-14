# dsh-submodel

**给 DeepSeek Harness（DSH）的多模型路由插件：让套餐有备选，让模型各做擅长的事。**

有多个 AI 订阅或 API 套餐，不用每次都手动换模型。`dsh-submodel` 帮 DSH 给子任务选模型：常用的排前面，其他渠道留作备选；再给每个模型写一句用途，让擅长前端、后端、分析和写作的模型在同一套流程里各展所长。

| 你想解决什么 | 可以怎么用 |
|---|---|
| **多套餐接力**：一个套餐触发了 5 小时用量限制 | 把同一模型的不同渠道，或可替代的不同模型排进同一组。开启「失败后换下一位」后，符合条件的限流等失败会尝试同组下一位，详见[切换条件](#用量提醒与自动换模型)。不读取套餐余额或重置时间，也不按时轮换。 |
| **按特长派活**：前端和后端不想用同一个模型 | 给模型 A 写「前端界面与交互」，给模型 B 写「后端业务逻辑与架构」；办公也可以区分「资料归类」和「报告终稿」。主模型参考你写的备注选人，不是固定规则。 |
| **把贵模型用在值得的地方**：想少花钱，又不想让判断变弱 | 跑测试、检索、提取资料等容易核对的工作交给性价比模型；架构判断、关键代码和最终写作由主模型把关，必要时再找另一位专家给第二意见。 |

**中文** | [English](README.en.md)

安装只要一行：`dsh plugin --profile <你的 profile> add dsh-submodel`

![dsh-submodel：按特长给 DSH 子任务选模型，失败符合条件时尝试同组的下一渠道或模型](https://raw.githubusercontent.com/angel291592/dsh-submodel/main/assets/hero.svg)

[![npm version](https://img.shields.io/npm/v/dsh-submodel.svg)](https://www.npmjs.com/package/dsh-submodel)
[![npm downloads](https://img.shields.io/npm/dm/dsh-submodel.svg)](https://www.npmjs.com/package/dsh-submodel)
[![license](https://img.shields.io/npm/l/dsh-submodel.svg)](https://github.com/angel291592/dsh-submodel/blob/main/LICENSE)
[![DSH >=0.2.2-rc.5](https://img.shields.io/badge/DSH-0.2.2--rc.5%20%E8%B5%B7-4d6bfe.svg)](https://github.com/angel291592/dsh-submodel)
[![ci](https://github.com/angel291592/dsh-submodel/actions/workflows/ci.yml/badge.svg)](https://github.com/angel291592/dsh-submodel/actions/workflows/ci.yml)
[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com/p/angel291592/dsh-submodel/)

**1.2.3** · 兼容 DSH 0.3.0：修掉每轮崩溃并补齐静默失灵点 · [完整变更](CHANGELOG.md)

## 它适合谁

- **买了多个 AI 套餐**：希望在各渠道自己的限额内用好手头订阅，主选暂时不可用时有按顺序尝试的备用渠道。它是子任务的**失败回退**（也叫降级链），不是套餐额度管理器或通用 API 网关，不会切换主会话的模型。
- **希望不同任务用不同模型**：你知道哪些模型更适合前端、后端、架构、分析或写作，希望把这些特长组合起来，而不是用一个模型包办。只配置性价比组，也可以用它派可核对的日常工作。

**费用能省多少？** 对比「全部交给贵模型」，省多少取决于能交出去多少、两边单价，以及分工新增的请求。以按量计费作一个**假设算例，不是实测**：原来花 100 元，其中 90 元的工作改用单价仅为原来十分之一的模型，计费用量不变，这部分变成 9 元，总计 19 元，少 81%。这个算例不含订阅固定费和新增的派活、重试开销；实际以账单为准。

<details>
<summary>目录</summary>

- [它适合谁](#它适合谁)
- [安装](#安装)
- [配置（选模型即授权）](#配置选模型即授权)
- [用量提醒与自动换模型](#用量提醒与自动换模型)
- [它怎么判断该谁干（0.2.0 起按路由）](#它怎么判断该谁干020-起按路由)
- [团队队形自检（可选，0.3.0+）](#团队队形自检可选030)
- [与官方插件的边界](#与官方插件的边界)
- [兼容性](#兼容性)
- [故障排查](#故障排查)
- [已知限制](#已知限制)
- [回滚](#回滚)
- [开发与验证](#开发与验证)
- [参与贡献](#参与贡献)
- [发版（维护者）](#发版维护者)

</details>

## 安装

```bash
dsh plugin --profile <你的 profile> add dsh-submodel   # 1. 安装
dsh --profile <你的 profile>                            # 2. 启动（装完插件需重启 profile）
# 3. 打开「插件 → 派活模型设置」。渠道先在 DSH 配好，再在这里选模型。
```

把常用模型和备选按顺序放进「性价比模型」或「专家模型」，写好用途备注。想让备选在失败后接手，到 **用量提醒 → 失败后换下一位**，勾选需要接力的组，并把「最多换几次模型」设为大于 0。保存设置并新开会话；选中的模型会自动加入「子代理」允许列表。

> 如果它帮你在常规任务上省下了 token，欢迎给仓库点一个 star——这是让更多人看到它最直接的方式。
> 也欢迎在 [Discussions](https://github.com/angel291592/dsh-submodel/discussions) 里贴出你的派活配置。

## 配置（选模型即授权）

在 **插件 → 派活模型设置** 里选中的模型，就是派活能用的全部模型：添加或保存时会自动写入宿主「子代理」的允许列表，不需要再单独授权。

| 层 | 管什么 | 缺失的后果 |
|---|---|---|
| ① 宿主授权 | 允许新会话把工作派给哪些模型；插件会自动维护 | 手写 YAML 却没写这一行时，新会话仍派不出去 |
| ② 插件配置 | 选择默认执行模型和可用的专家模型；也是显式点名的允许集合 | 没有默认执行模型时，强主脑无法自动选定日常委派目标；列表外的模型会被拒绝 |

### ① 宿主授权（自动写入）

DSH 原生 `subagent` 默认只允许子代理沿用父会话的路由；要让子代理切到执行/专家路由，宿主授权必须包含它们。插件会自动做这一步：添加模型、保存设置、打开设置页时，把两组列表里的模型并入允许列表（列表为空时同笔启用模型选择）。你通常不需要手动维护。

需要手写配置（没有设置页面，或自己管理 profile 补丁）时，再自己加这一行：

- **界面**：在「插件」中打开 **子代理** 的设置，启用模型选择，并将执行、专家和备选模型逐一加入允许列表。
- **或手写 profile 补丁 YAML**（`~/.dsh/profiles/<你的 profile>/cordis.patch.yml`；该文件默认是空数组
  `[]`，把下面的条目追加进数组即可）：

```yaml
- id: subagent-model-selection-settings
  config:
    enabled: true
    allowedModels:
      - provider: your-provider
        model: your-model
      - provider: your-provider
        model: your-strong-model
      - provider: your-other-provider
        model: your-backup-model
```

注意：`enabled: true` 时 `allowedModels` 不能为空；宿主授权**只对新会话生效**，写完要新开会话（或重启 profile）。宿主的 `list_subagent_models` 列出的是授权范围，可能多于插件配置里可点名的模型——派活只认插件里配置的那些。

### ② 插件配置

**设置页**：在 **插件 → 派活模型设置** 打开详情。页面最上方的「派活一览」随编辑实时显示日常任务和棘手问题各自先交给哪个模型，并逐条列出还缺什么，例如还没添加性价比模型、有几个已选模型还没授权。两组都可添加模型、调整顺序并写用途备注，例如「代码优先」。每组第一位是通常的起点，主模型也可根据备注选其他项。保存后，这些模型会自动加入「子代理」允许列表。用量提醒只显示所选模式用得到的参数，超出范围的数值会就地标出。另一页先保存时，本页会保留草稿；读取最新设置并核对后再保存。连接中断或刷新后页面会自己恢复，不必重新载入；若刷新时正好有未保存的草稿，页面顶部会提示先「读取最新设置并核对草稿」再保存。

![插件 → 派活模型设置：顶部「派活一览」实时显示日常任务与棘手问题各由哪个模型承担、还缺什么；截图中模型与渠道名已模糊处理](https://raw.githubusercontent.com/angel291592/dsh-submodel/main/assets/screenshot-settings.png)

![派活模型：两组模型各自排序、写用途备注、设默认推理强度；截图中模型与渠道名已模糊处理](https://raw.githubusercontent.com/angel291592/dsh-submodel/main/assets/screenshot-models.png)

**首次配置向导**：顶层主代理尚未设置执行模型且 `autoConfigure` 开启时，可调用 `configure_submodel`。向导一次询问执行与专家模型，并把选中的模型一并写入插件设置与「子代理」授权；哪一处没写成，结果里会直接说明。保存执行模型后，向导入口随即隐藏。

**无设置页时**：在 profile 补丁中添加或更新如下 `submodel` 条目。已有字段一并保留。没有可回答提问卡的客户端时，向导会说明手动配置的两个条目。

```yaml
- id: submodel
  config:
    modelGroups:
      executors:
        - { provider: your-provider, model: your-model, note: 代码优先 }
        - { provider: your-other-provider, model: your-backup-model }
      experts:
        - { provider: your-provider, model: your-strong-model, note: 架构判断 }
```

注意：profile 补丁对某一条目的 `config` 是**整段替换**——没写的字段回落到默认值（见下表），
不会和内置默认值逐字段合并。

完整字段：

| 字段 | 默认值 | 说明 |
|---|---|---|
| `enabled` | `true` | 总开关；`false` 时只注册一个空段，不装任何工具/guard |
| `autoConfigure` | `true` | 是否在首次配置时注册 `configure_submodel` 向导（顶层主代理且 `executor` 未配置才可见）；关掉后完全手动配置 |
| `preset` | `standard` | 只对这个 composition 生效 |
| `teamFit.enabled` | `false` | 团队队形自检段开关（0.3.0+）：需总开关 `enabled` 同时为 `true`、并启用官方 Agent Teams；只对目标 preset 的顶层主代理显示，详见下文。默认关闭 = 回滚态 |
| `modelGroups` | `legacy`（沿用旧配置） | `executors` 与 `experts` 是两组有序列表，每项 `{provider, model, note?, reasoningEffort?}`。组内不能重复；每个模型都可设默认推理强度：委派未点名档位或自动改派落到该模型时使用，留空交给模型，调用点名的档位优先 |
| `executor`、`experts` | 未配置 | 仅在未保存两组列表时使用。旧执行模型省略 `reasoningEffort` 时沿用 `max`，设为 `""` 时用模型默认 |
| `economyRoutes` | `[]` | 额外声明「便宜路由」，每项 `{provider?, model}`：本次请求命中任一项即算 Flash（economize）模式。`provider` 省略时只按 `model` 匹配；**非空时旧的 flash 后缀规则不再生效** |
| `texts.economize` / `texts.boss` / `texts.child` | 空 | 非空时整段替换内置正文（替换后不再插值） |
| `toolName` | `list_subagent_models` | 策略段的能力门控工具名 |
| `order` | `2850` | 策略段在系统提示词里的顺序 |
| `guardNativeSubagent` | `true` | 非完整 `provider`/`model` 对是否直接拒绝；完整对始终要求落在两组派活列表内（关掉也不会放行列表外模型） |
| `fallbacks` | `[]` | 仅旧配置使用。每项 `{primary: {provider, model}, alternatives: [...]}`；首次保存组列表后改用组内顺序。旧备选链也属于可点名集合（看护改派用） |
| `watchdog.mode` | `off` | `off` 关闭，`notify` 提醒收尾，`stop` 宽限后提示手动停止，`retry` 在符合条件时改派 |
| `watchdog.tiers` | `[expert]` | 选择 `expert`（专家）和／或 `executor`（执行） |
| `watchdog.warnTokens` | `100000` | 已报告的累计 token 阈值（正整数） |
| `watchdog.graceMs` | `60000` | 成功发出收尾提醒后等待的时间，范围 `1000`–`600000` 毫秒 |
| `watchdog.maxRetries` | `1` | 每笔任务最多自动改派 `0`–`2` 次 |

## 用量提醒与自动换模型

**套餐限流会自动切换吗？** 可以尝试下一渠道，但前提是开启了「失败后换下一位」、选中了对应的模型组，并且这次子任务的失败符合下面的条件。例如 5 小时额度用完后，只有渠道返回可重试的限流、且用完原渠道的重试次数，才可能触发改派。插件不查询套餐用量，也不会为了等额度恢复而定时切回。

**用量提醒**默认关闭，只观察经 `delegate_task` 启动的、属于选定组的本机子任务。用量按模型报告值累计，单次请求可能超过提醒值。宿主把漏报和明确报零都记成零，所以两者都按未知处理。「提醒后再等」在页面用秒表示，时间到后只提示你手动停止，不会代你停止任务。

**失败后尝试下一位模型**开启后，只有原模型耗尽宿主的有限重试（默认首次失败后再试 5 次，实际少于 5 次则不换），整个任务用量已知且低于提醒值，并且没有部分结果、工具调用、人工停止或续聊，才会尝试同一组的下一位。从选中的位置往后，不回头、不跳过不可用或未授权项。切换后的模型使用它自己配置的默认档位（未配置则由模型决定），不继承原模型的档位。当前设置与会话记录都须允许下一位。它可以来自其他渠道，该渠道会收到任务，也可能收取费用。关闭用量提醒会撤销等待中的动作，已经被宿主受理的子任务照常收尾。

整组累计用量要求每次请求都提供可核实的样本。某次漏报或报零时，即使稍后请求报告了用量，自动换模型也会停止。已有配置在保存两组模型前保持原行为。保存组列表后请把希望保留的旧备选添加到对应组。一个渠道与模型的组合若同时在两组，显式点名按专家组处理。

## 它怎么判断该谁干（0.2.0 起按路由）

两种模式，判定只看**本次请求的路由**（`provider` + `model`），不再要求模型名带特定后缀：

1. 本次请求的模型命中「性价比模型」组（旧配置下匹配 `executor`）→ **Flash（`economize`）模式**；
2. 命中配置的 **`economyRoutes`** 任一条 → **Flash（`economize`）模式**（有多条便宜路由时用）；
3. `economyRoutes` 为空时保留旧版兼容：模型名以 `flash` 结尾 → **Flash（`economize`）模式**；
4. 其余 → **强主脑（`boss`）模式**。

内置正文与行为：

- **Flash 模式**：默认自己干；普通子任务用 `delegate_task`（不传 provider/model，子代继承当前路由）；
  只有问题足够复杂或超出执行上限时才升级，按专家组顺序和用途备注点名。
- **强主脑模式**：理解、判断和写作自己来。可验证的执行块默认派给性价比组首位，也可以按用途备注点名其他模型。成串取证（连读多文件/反复检索）、提交前校验链、评测跑批、构建、CI、部署等收尾执行同样默认下放，长输出留在子代；连续 4 步以上的「跑命令→读输出→再检索」循环先打包再派。最终验证由主脑裁决，执行由子代代跑。
- **第二意见**：复核本身不是升级理由（避免每次评审都升级）；复核默认交给普通子代理，只有**被复核的东西本身够复杂**（架构、跨模块契约、不可逆变更）时才按用途备注点名专家组里的另一个模型，主脑比对两边理由后自己裁决。
- **子代**：硬边界——`delegate_task` / `subagent` / `subagent_fork` / `workflow` / `spawn_teammate`
  一律不可用，防止递归派活。
- **`delegate_task`**：参数与原生 `subagent` 相同（`description`、`prompt`，以及可选的
  `provider` / `model` / `reasoning_effort`；`provider` 与 `model` 必须**成对**传，只给一个会立即失败）。
  调用未点名 `reasoning_effort` 时，用该模型在两组列表里配置的默认档位（未配置则由模型决定）。
  经 `ctx.tools.execute` 发起真正的原生调用，宿主的 allowlist / 预检 / 权限照旧生效。
  启动成功时原样返回 `{kind: 'activation', name}`。`name` 可用于查看或发信。结果由宿主在子任务结束后通知。
  子代理的 `name` 由插件按**模型 + 渠道**拼成（例如 `deepseek-v4-1-flash-opencode-go2`；点号、空格、括号都会归一成连字符），
  所以子代理列表的灰色小字里直接看得出是哪个模型、走的哪条渠道。`delegate_task` 不再接受调用方指定名字——
  标题已经说明了这次在干什么，那行留给路由信息。宿主要求同一父会话内子代名字唯一，插件派活前会先读一遍已有子代、
  直接取下一个空号（`-1`、`-2`…），所以同一个模型可以连着派很多个；名字超出宿主 32 位上限时自动让位。
  不确定有哪些可用路由时先调 `list_subagent_models`；它列的是宿主授权范围，可能多于插件配置里可点名的模型——派活只认插件里配置的那些。

两个典型用法：

```json
// 1) 强主脑 → 执行路由：不传 provider/model，自动补 executor
{ "description": "跑通测试", "prompt": "<完整任务说明：目标、约束、已试过的方案>" }
```

```json
// 2) 升级 → 专家路由：provider/model 成对，且必须已经配置在插件里（列表外会被拒绝）
{ "description": "复核状态机", "prompt": "<完整任务说明>", "provider": "your-provider", "model": "your-model" }
```

![收到「派一个子代理整理测试文件」的任务后，主脑先做团队队形自检，再派子代理执行并把结果汇总成表；截图中的模型名与侧栏已做处理](https://raw.githubusercontent.com/angel291592/dsh-submodel/main/assets/screenshot-demo.png)

## 团队队形自检（可选，0.3.0+）

这是给**启用了 Agent Teams 的用户**的附加提示词段，默认关闭。打开后，顶层主代理在每轮实际任务
开始前先判断「能不能并行、开几个队友、每个用什么模型」，并把结论用下面三个行首连续报给你：

```
可并行性：
串行点：
决定：
```

- **问候不触发**；普通追问、进度查询和重试沿用已经给出的决定，只有任务范围或可改动文件范围变化才重判。
- **串行**时第三行固定为「决定：本次串行，不用任务板」：任务板新增 0 项、启动队友 0 个；串行＝编排与验收由主代理统一负责，其中的执行命令（全量验证、跑批、构建、部署）仍默认派执行档。
- **并行**时写「决定：并行 N 个队友」，并在同一行写清每块工作、负责人、写域（只读也注明）、具体模型、
  验收方法和依赖；只有能拆成 2–4 个互不争写、可独立验收的块时才并行。
- 并行时任务板记录每块的 `write_scopes` 与 `blocked_by`；共享文件的修改、集成、提交和最终验证的裁决由主代理独占，验证的执行默认派执行档。
- 模型分配沿用本包已有的模型路由（见上一节）：普通执行块走 `delegate_task`；独立审查使用全新上下文；
  升级专家仍按「问题复杂度 / 执行瓶颈」判据，不因审查或风险标签直接跳档。

**前提与开关**：需要同时满足 ① 官方 Agent Teams 已启用；② 本包 `enabled: true`（默认）；
③ `teamFit.enabled: true`（默认 `false`）。只对目标 `preset`（默认 `standard`）的**顶层主代理**生效；
子代理与其他 composition 不显示；普通用户 fork 出来的会话（只带 `parentSession`）仍按主脑处理。

```yaml
# 只追加这一项；profile 补丁会整段替换 config，已有字段必须一起保留。
- id: submodel
  config:
    teamFit:
      enabled: true
```

> 上面只示范新增字段。若你已有 `executor` / `experts` 等配置，请在同一 `config` 块里一并保留——
> profile 补丁是**整段替换**，不会逐字段合并。

**回滚**：把 `teamFit.enabled` 设为 `false` 并重启 profile 即可完全关闭（不必卸载插件）；
总开关 `enabled: false` 同样有效。团队关闭或服务查询失败时，这段正文自动隐藏，不影响其他提示词。

## 与官方插件的边界

| 能力 | 提供方 |
|---|---|
| 查看、发信、等待、停止 | 宿主提供 `list_agents`、`send_message`、`wait_agent` 和可选的 `interrupt_agent` |
| 派活规则、`delegate_task`、设置页面和向导、用量看护 | 本包 |
| 选模授权与任务板 | 宿主存储，授权列表由本包在保存模型时写入；任务板由 Agent Teams 开关控制 |

`list_agents` 返回整棵子代理树。`send_message` 确认投递，任务结果会另行送达。`wait_agent` 等待收件箱输入或完成通知，正常超时后可继续处理别的工作。`interrupt_agent` 在标准预设默认关闭，可按宿主指南启用；也可以在「子代理」面板停止任务。中断被受理后，以任务结束记录为准。

## 兼容性

自 1.0.0 起遵循[语义化版本](https://semver.org/lang/zh-CN/)：1.x 内保持已保存的配置和既有用法兼容。

| DSH 版本 | 验证状态 |
|---|---|
| `0.2.2-rc.5` | 安装版命令行开启隔离 Web 已验证设置页、派活和控制工具。桌面试装、npm 下载版命令行待验收 |
| `0.2.3-alpha.2`（桌面 nightly 当时最新） | 已逐项核对本包用到的宿主与浏览器端接口均存在；隔离 CLI 安装并启动 Web 成功。设置页交互与真实派活尚未在 GUI 里实测 |
| `0.3.0-rc.2` | 按安装版源码逐项对齐并补齐新旧两条兼容分支（section 字段、本步工具可见性、向导门控、嵌套委派、看护改派、设置页模型目录）；离线门禁全绿，升级后的真实 GUI 新会话实测待确认 |
| `>0.2.2-rc.5` 的其他版本（含 0.3.x 及以后） | 声明兼容且**不设上限**，新版本默认放行、安装；未逐版验证，若日后宿主接口有破坏性变更再按实测收紧 |
| `0.2.2-rc.1`–`rc.4` | 低于最低支持版本：可安装 `dsh-submodel@0.3.0`，或升级 DSH |

## 故障排查

| 现象 | 处理方法 |
|---|---|
| 没有可用的派活执行目标 | 到插件详情选择执行模型，或使用首次配置向导 |
| 当前会话无权使用所选模型 | 在「子代理」设置允许该模型，再新开会话 |
| 派活被拒：模型不在派活模型列表 | 先到 **插件 → 派活模型设置** 把它加进两组列表；只加进「子代理」授权不够 |
| 模型列表加载失败 | 在设置页点「重试加载模型」。已保存但暂时不可用的选择可以保留或删除 |
| 派活报「Delegation was refused」 | 冒号后面的原句就是宿主给出的原因。若提到 `does not support reasoning effort`，说明档位名不在该模型支持的列表里：省略这个参数，或改用「可用模型」里列出的档位 id |
| 顶部提示「连接已刷新」 | 刷新时正好有未保存的草稿。点「读取最新设置并核对草稿」，核对后就能保存；页面不用重新载入 |
| 顶部提示「与后台的连接已断开」 | DSH 正在自动重连，连上后页面自己恢复；一直不恢复时重启 DSH 桌面端 |
| 看不到向导 | 向导只在目标预设的顶层主代理、执行模型未配置且原生选模工具可用时出现 |
| 没有可用的设置页或提问卡 | 按「配置（选模型即授权）」通过 profile 补丁设置 |

## 已知限制

- 策略范围由 `preset` 指定。门禁读的是**装载时冻结的配置快照**：设置页保存后，已在线会话不生效，要新开会话（与宿主选模授权只影响新会话一致）。
- 宿主的 `list_subagent_models` 列出的是授权范围，可能大于插件里可点名的模型；派活只认插件配置。
- 第二意见是提示词引导，不是强制机制：默认不把「要不要复核」当成升级理由，只有被复核内容本身够复杂时才点名专家模型；它降低同源盲区，但不保证发现所有错误。
- `texts.*` 可保留自定义提示。升级前请核对其中使用的旧控制工具名。
- 队形自检为模型提供提示，模型决定是否执行和开多少队友。

## 回滚

```bash
dsh plugin --profile <你的 profile> remove dsh-submodel
```

插件停用或移除后，宿主的授权不会自动撤销。需要回退时，在「子代理」设置恢复原来的授权列表。若同时更换了旧插件，先停用新插件，再恢复备份的旧入口和 profile 配置，重启并开新会话确认只剩一个派活策略。

只关团队队形自检、保留其他功能：把 `teamFit.enabled` 设为 `false` 并重启 profile（不必卸载插件）。

## 开发与验证

```bash
npm install                                     # 安装开发依赖（schemastery）
node tests/unit/flash-routing-fixture.mjs ./lib # 纯函数 + 生命周期回归
python -m unittest discover -s tests/unit       # Python 驱动（包根执行）
node tests/unit/public-profile-smoke.mjs        # 干净用户配置的确定性冒烟
```

需要在隔离环境里验证插件、又不打断日常开发用的 DSH Desktop 时，可以使用仓库里的 Docker 测试环境（容器内运行真实 DSH Web，插件来自当前仓库，测试配置与会话保存在独立数据卷）：

```powershell
pwsh scripts/dsh-docker.ps1 up      # 启动隔离的 DSH Web，按输出的本机链接在浏览器打开
pwsh scripts/dsh-docker.ps1 refresh # 改完插件后重建测试容器（保留测试配置与会话）
pwsh scripts/dsh-docker.ps1 verify  # 离线自检：确认插件能在真实 DSH Web 中加载
```

详见 [tests/docker/README.md](tests/docker/README.md)。

当前验证计数（CI 在每次 push / PR 跑同一组命令，见 `.github/workflows/ci.yml`）：

<!-- 验证计数：fixture / Python / smoke 三处数字集中在这里；实测有出入时只改本表。 -->

| 检查 | 结果 |
|---|---|
| fixture | **175** 条断言，`failed: 0` |
| Python 驱动 | **7** 个用例 `OK` |
| 公共 profile 冒烟 | **9** 条断言，`failed: 0` |

隔离 Web 验证使用本地模拟模型，覆盖保存与重开、冲突草稿、目录恢复、亮暗主题和键盘操作；连接刷新后的自动恢复、断线与目录请求超时另用 DOM 层验证（jsdom + React 真实渲染 `client.js`，以桩服务代替宿主）覆盖；也检查了官方控制工具和用量看护。真实 Desktop 配置与付费模型的组合未由这些检查验证。队形自检约束的是提示词，不保证模型逐字复述。

## 收录授权

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

## 参与贡献

- 提 issue / PR 前先看[贡献指南](CONTRIBUTING.md)（English: [CONTRIBUTING.en.md](CONTRIBUTING.en.md)）：
  要跑的三条测试、提交格式、以及不该带进仓库的东西都写在那里。
- 安全问题请走私密渠道（[安全政策](SECURITY.md)），不要开公开 issue。
- 参与本项目即视为同意[行为准则](CODE_OF_CONDUCT.md)。

## 发版（维护者）

### 统一维护与同步发布

本仓库是插件的唯一维护入口。功能、修复和打包文档都在这里更新。本机可以在隔离的 DSH
配置环境中先试装候选包。每次插件更新验证通过后，维护者必须同步发布对应的开源版本，补齐
变更记录、Git 标签和 npm 发布包。本机日常使用同一个经过验证的发布版本。

渠道、模型选择、预算参数和密钥由用户保存在自己的 DSH 配置或凭据存储。公开示例使用占位值。
推送前核对待发布提交、`npm pack --dry-run` 的文件清单和实际入包内容。将真实渠道与模型映射、
本机路径、配置备份、凭据和运行记录排除在 Git 和发布包之外。`reference/` 里的本机参考资料和
`docs/plans/` 里的私有计划留在本机。单独调整个人配置无需为插件发版。

### 发布步骤

发布走 GitHub Actions + npm **Trusted Publishing（OIDC）**，本机与仓库都不保存 npm 令牌：

1. 审阅 `package.json` 的版本和 [CHANGELOG.md](CHANGELOG.md) 的对应条目。运行 `pwsh scripts/release.ps1 <版本> -FromIndex`，从暂存内容生成**仅本地**的候选包。脚本不改版本、不提交、不打标签。
2. 核对包文件清单、`tarball-sha256`（整个压缩包）和 `pack-content-sha256`（每个文件的内容），在隔离环境和有回退准备的桌面环境试装同一候选包。
3. 获准发布后，在干净的 `main` 上准备已审阅的提交，运行 `pwsh scripts/release.ps1 <版本> -ExpectedContentSha256 <包内容摘要> -Publish`。脚本核对候选包后，推送已审阅的提交和包含摘要的注解标签。
4. [发布工作流](.github/workflows/release.yml) 从该提交重打包，检查同一内容摘要，再发布检查过的文件。随后从 npm 下载精确版本复核，并同步 GitHub Release。

首次接入需在 npm 包设置里一次性配置 Trusted Publisher（仓库 `angel291592/dsh-submodel`、
工作流 `release.yml`，并允许 Direct publish），之后发版不再需要 npm 密码 / 动态码 / 令牌。

---

友情链接：[LINUX DO](https://linux.do/)（中文开发者社区）
