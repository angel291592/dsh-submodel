# Changelog

本包是作者自建路由插件策略层的公版化产物；公开名定为 `dsh-submodel`。

## 1.6.0（2027-01-01）

**安装本插件后自动开启官方智能体团队，并在任务开场让用户看见这是 Submodel 提供的服务；设置页可关闭自动开启，且与宿主团队默认开关双向同步。**

### 新增与变更

- **安装后自动开启智能体团队**（`lib/config.js`、`lib/index.js`、`lib/team-default.js`）：新增实时配置字段 `autoEnableTeam`（默认 `true`）。插件启用且宿主提供官方 Agent Teams 与设置服务时，启动对账会把宿主 `agent-team.defaultEnabled` 打开，让之后新建的顶层会话默认启用智能体团队；已有或恢复的会话保持各自原有选择，插件不直接切换任何会话。首次对账优先尊重用户已有的明确选择（本插件补丁中显式设置的值优先于宿主补丁中的显式值，二者都没有时按安装默认开启）；总开关 `enabled: false` 且本插件未显式设置该项时不会改动宿主开关。旧宿主或缺少对应服务时安静跳过，不影响派活与自动更新。
- **设置页新增「自动开启智能体团队」开关**（`client.js`）：默认勾选并显示说明「推荐打开，主脑会根据任务判断是否需要分配团队以及如何分配，会为95%以上的任务降低token消耗和减少幻觉」（用户指定的推荐文案，不构成实测承诺）；保存支持实时生效与冲突草稿检查。关闭后不再自动开启此后新建的会话，并同步关闭宿主默认开关；重新打开同理。设置页开关与宿主 Agent Teams 菜单的默认开关双向同步；极短时间内的连续切换以最后一次用户操作为准，一侧写入失败不会空转，下一次变更仍可恢复同步。
- **队形自检升级为「智能体团队队形自动管理」**（`lib/team-fit.js`、`README.md`、`README.en.md`、`docs/plugin-detail.md`）：提示词标题更名为「智能体团队队形自动管理」，可见前缀和示例统一以「队形自检：Submodel评估团队协作方法中」开头，每次新实际任务、实质性新事实导致重判时都会让用户看到该提示来自 Submodel；原有串行/并行判断、任务板和模型分配规则不变。中英文 README、插件详情与贡献指南同步更新功能名称、配置说明、开关行为、回滚方法与测试命令；历史版本的 CHANGELOG 保留当时名称。

### 修复

- **真实宿主非实时配置热重载后的同步失效**：在真实 `0.4.0-rc.2` 隔离 Web 中发现，修改非实时字段触发宿主配置热重载时，旧实现每次重新挂载都会新建 `MessageChannel`，新端口继承了宿主的 HMR 事务上下文，随后写回宿主被拒（`HMR transactions cannot be nested`），表现为宿主关掉团队默认开关后本插件设置没有跟着变。现在改为每个进程只保留一个干净上下文的消息端口并跨插件实例复用；若模块首次安装就发生在 HMR 事务内，则通过宿主 HMR 服务的 `AsyncLocalStorage.exit` 创建干净上下文（宿主不提供时安全退回普通创建）。端口在挂好监听后 `unref`，不阻止进程退出；卸载时取消订阅与重试定时器，不留下活动的插件回调。新增两条回归断言覆盖配置热重载与运行期首次安装。
- **发布门禁同步**（`scripts/verify-package.mjs`、`.github/workflows/ci.yml`、`.github/workflows/release.yml`）：打包白名单加入 `lib/team-default.js`，发布包的精确文件数由 17 更新为 18；CI 与发布前自动门禁都执行新的团队默认值同步测试。

### 验证

- `npm test` 退出 0（版本 1.6.0）：fixture **227** 条断言 `failed: 0`；团队默认值同步 **24** 条断言 `failed: 0`（覆盖新装默认开启、明确选择优先、双向同步、写入竞态、冷启动宿主晚到、写入失败恢复、旧版补丁、协议能力缺失、配置热重载与运行期首次安装）；公共 profile 冒烟 **10** 条断言 `failed: 0`；Python 驱动 **7** 个用例 `OK`。
- **DSH 兼容性（2027-01-01）**：npm `@deepseek-ai/dsh` 的 `latest`、`next` 均为 `0.4.0-rc.2`（`alpha` 为 `0.4.1-alpha.1`），与本机 DSH Desktop 实际版本及仓库默认测试版本一致。使用本机已有的真实 `0.4.0-rc.2` 测试镜像挂载本仓库执行隔离 `verify` 通过：安装本仓库 1.6.0，配置合成含本插件，安装版本与源码一致，源码语法检查通过，Web 启动提供 `dsh-submodel/client.js`（Docker CLI 按标签 inspect 异常，按同一镜像 ID 运行；直接重建镜像时拉取 Dockerfile 前端元数据遇外部 `EOF`，未把重建计作通过）。
- **真实宿主隔离 Web 交互（不调用真实模型）**：在本机真实 `0.4.0-rc.2` Desktop 程序、独立临时 `DSH_HOME` 的隔离 Web 中，验证全新根会话默认团队开启；在宿主新会话菜单关闭团队默认开关后，本插件设置同步变为未勾选且刷新后仍呈现真实值；本插件设置页重新打开保存后，宿主默认开关同步变回开启；随后让隔离环境触发一次非实时字段的配置热重载，再重复上述宿主关闭→本插件同步→本插件打开→宿主恢复的往返，全部通过且页面无脚本报错。测试使用本地模拟模型配置，只点击了团队开关与确认框，未发送真实模型请求、未消耗模型额度，也未验证真实模型是否逐字输出新的可见前缀。
- 未验证项：线上自动更新下载全程、Docker 镜像重新构建（外部元数据拉取失败）、真实模型派活与看护改派；这些既有边界不在本次改动范围内。

### 回滚

- 只恢复旧提示词与界面：把 `teamFit.enabled` 设为 `false` 可单独关闭提示词段；把 `autoEnableTeam` 设为 `false` 或在设置页关闭开关，会同时关闭宿主默认开启但不会退出已启用团队的会话。需要恢复 1.5.1 行为时，回退 `client.js`、`lib/config.js`、`lib/index.js`、`lib/team-fit.js`、`README.md`、`README.en.md`、`docs/plugin-detail.md`、测试与工作流文件并删除 `lib/team-default.js`；本次无数据迁移或持久化结构变更，已写入宿主 `agent-team.defaultEnabled` 的值可在宿主菜单或补丁中恢复。

## 1.5.1（2026-12-30）

**修复：把 Submodel 里每个模型的推理强度从“主模型看不见的默认值”变成“主模型可见的推荐值”。默认采用推荐档位；只有给出具体明确的理由，调用方才可以显式调整。**

### 修复

- **推荐档位对主模型可见**（`lib/policy.js`、`lib/delegation.js`）：事故复盘发现，主模型在历史会话中 21 次调用 `delegate_task` 时显式传了 `reasoning_effort: "low"`；旧版只用配置档位填补“没传档位”的调用，且策略正文与工具说明没有逐个列出模型配置的推理档位。现在策略正文（Flash 与强主脑两种模式、分组与旧版配置）和 `delegate_task` 的说明、参数说明都会列出每个已配置模型的推荐档位；留空或未配置则明确标为“不设推荐”。主模型因此先看到用户设置，再决定是否采用或偏离。
- **省略即推荐，偏离须说明理由**（`lib/policy.js`、`lib/delegation.js`）：省略 `reasoning_effort`（或传 `default` 等占位词）时，显式点名执行/专家、强主脑默认执行模型、Flash 继承当前路由，以及旧版配置的专家路由，都会自动采用该模型的推荐值。调用方显式传入不同档位时保留该档位，但必须同时用 `reasoning_effort_reason` 写明具体理由，空值或没有理由会被直接拒绝且不会发起委派。该理由字段只用于校验，不会传给宿主原生 `subagent`。模型配置留空时允许自由选择或交给模型默认。宿主拒绝不支持的档位时，错误提示会区分“推荐值不在支持列表”与“调用方显式档位不受支持”。主代理自身档位与配置 schema 不变；自动改派到下一个模型时使用目标模型自己的推荐档位。
- **设置页与文档**（`client.js`、`README.md`、`README.en.md`）：设置项名称由「默认推理强度」改为「推荐推理强度」，说明文字写明默认采用推荐值、只有具体明确的理由才调整；中英文 README 的配置字段、`delegate_task` 行为与故障排查同步更新。`autoUpdate` 默认保持开启，本机配置也保持自动更新开启。

### 验证

- `npm test` 退出 0（版本 1.5.1）：fixture **226** 条断言 `failed: 0`，新增覆盖：DeepSeek `max` 与 GPT `high`/`max` 省略档位自动采用推荐值；显式 `low` 等不同档位保留并标记偏离；无理由、空白理由或非字符串理由拒绝且不调用宿主；同档位或带理由的偏离正常放行且剥离理由字段；模型留空可自由选择；旧版配置与两组重合时的推荐查找；策略正文与工具说明逐项展示推荐档位并写入偏离规则；原生参数定义不被改写。
- 公共 profile 冒烟 **10** 条断言 `failed: 0`；Python 驱动 **7** 个用例 `OK`。
- DSH 兼容性：2026-12-30 查到 npm `latest`/`next` 均为 `0.4.0-rc.2`；隔离 `scripts/dsh-docker.ps1 verify -DshVersion 0.4.0-rc.2` 通过，真实宿主安装本仓库 1.5.1，配置合成含本插件、安装版本与源码一致、源码语法检查通过、Web 启动提供 `dsh-submodel/client.js`。默认测试版本同步为 `0.4.0-rc.2`。未消耗真实模型额度重跑派活或界面交互；真实宿主里新委派默认拿到推荐档位与无理由偏离被拒的行为由 fixture 覆盖，尚未在重启后的桌面端实测。

### 回滚

- 回退 `lib/policy.js`、`lib/delegation.js`、`client.js`、`README.md`、`README.en.md`、`tests/unit/flash-routing-fixture.mjs` 到 1.5.0（提交 `37faae0`）即可恢复旧的「调用方档位优先、配置仅填空」行为；无配置 schema、数据迁移或状态结构变化，已保存的 `modelGroups.reasoningEffort` 无需修改。

## 1.5.0（2026-12-29）

**把「能省多少」从固定折扣改为可核算的假设，并新增本地省钱估算、首次试跑清单与两篇实际场景教程。**

### 新增与变更

- **本地省钱估算**（`client.js`、`locale/zh.json`、`locale/en.json`）：设置页「模型选型参考」上方新增估算器。输入交给性价比模型的工作占比 s（0–100）、两边单价之比 r（0–100）和额外开销系数 k（1–10），按「新费用 = 原费用 × [(1 − s) + s × r × k]」即时计算；默认值为 30/10/1，以假设基数 100 货币单位展示新费用、节省或增加的比例与金额。非法输入逐项标红并显示原因，负节省改述为「反而增加」。组件只使用本地 React 状态，不联网、不读取账单、价格或凭据，不写入配置，刷新后回到默认值。
- **文案与上手路径**（`README.md`、`README.en.md`、`docs/plugin-detail.md`、`locale/zh.json`、`locale/en.json`、`package.json`、`tests/unit/flash-routing-fixture.mjs`）：去掉「最高可省 70%」一类未实测的固定折扣，改为节省随用量、单价和分工变化，并附标明假设的按量计费算例（原费用 100 元、90% 工作改由单价十分之一的模型执行且计费用量不变 → 新费用 19 元、少 81%，不含订阅固定费和新增派活/重试开销）；补首次试跑清单，链接两篇 GitHub Discussions 教程（#9 日常活交给性价比模型、#8 限流或超时后按顺序换到同组备用模型）；更新中文搜索词、插件英文简介与关键词，方便按省钱、降本、降级、备选、failover 理解与检索。测试中的旧「70% 折扣」断言替换为诚实表述、新关键词与估算器断言，保留选模说明、降级链和参考页来源的既有断言。

### 验证

- `npm test` 退出 0（版本 1.5.0）：fixture **218** 条断言 `failed: 0`，公共 profile 冒烟 10 条 `failed: 0`，Python 7 个用例 `OK`。
- **隔离真实 Web 界面验证**（本机已安装的真实 DSH `0.4.0-rc.1`，独立 `DSH_HOME`，不触碰日常 Desktop profile，不调用真实模型）：1440×900 与 390×844 下估算器均完整渲染、无横向溢出、无脚本报错；默认 30/10/1 显示原费用 100 单位时新费用约 73.0%、节省约 27.0%；50/20/2 显示 70.0%/30.0%；30/40/10 显示「反而增加约 90.0%」且不出现负节省；overhead 填 10.1 显示「请输入 1 到 10 之间的数」并进入修正提示，单价留空显示「请填写」；刷新后输入回到 30/10/1，且估算器不在任何表单内、输入框无 name 属性，不会随设置保存。截图与一次性脚本在已忽略的 `tests/_scratch/`。
- Docker `verify`（`0.4.0-rc.1`）本次未通过：构建测试镜像时拉取 Dockerfile 前端元数据超时（连接 `registry-1.docker.io:443` 失败），未能重建镜像；不把该入口计作通过，本版兼容性证据以上述隔离真实宿主 Web 验证为准。上一版 1.4.0 的 Docker `verify` 历史通过记录保留在 README 兼容性表。

### 回滚

- 本次未改动配置 schema、分组/排序/备注、路由、授权、看护与自动更新逻辑；如遇界面异常可回退 1.4.1。估算器纯前端且不落盘，无需数据迁移。

## 1.4.1（2026-12-28）

**去掉设置页重复的标题与介绍，补齐安装弹窗首图与三步上手说明。**

### 修复与变更

- **设置页去重**（`client.js`、`locale/zh.json`、`locale/en.json`、`docs/plugin-detail.md`）：插件设置槽位不再自绘标题和介绍，只保留宿主机插件详情页顶部的一份内置简介；原先位于设置页的自定义标题与介绍已删除，下方介绍独有的「主模型会按分组、顺序和用途备注挑人」说明并入顶部中英文简介，并保留选模提示、保存后对新会话生效与换渠道可能计费的事实边界。未改动宿主顶部内容、路由、授权、提醒、看护或自动更新逻辑。
- **推广素材与上手路径**（`assets/screenshot-result.png`、`screenshots.json`、`README.md`、`README.en.md`、`docs/plugin-detail.md`）：市场详情/安装弹窗的截图声明把结果图放在首位，展示「选好模型 → 新会话发子任务 → 在子智能体面板看到实际执行模型」；中英文 README 与插件详情补三步首次使用说明。演示图来自隔离示例环境的真实宿主界面，使用可公开的占位模型、渠道与示例任务，不含真实账号、密钥或本机路径，也不宣称已复现限流接力。

### 验证

- `npm test` 退出 0（版本 1.4.1）：fixture **209** 条断言 `failed: 0`（现含「插件介绍：顶部中英简介合并主模型选模说明，设置页不再自绘第二段」），公共 profile 冒烟 10 条 `failed: 0`，Python 7 个用例 `OK`。
- 使用本机已安装的真实 DSH `0.4.0-rc.1`（发版前核对 npm `latest` 仍为 `0.4.0-rc.1`），在独立 `DSH_HOME` 启动隔离 Web 并加载本仓库 1.4.1：插件页版本显示 1.4.1，顶部只有宿主渲染的一份插件简介且已包含「主模型会按你设置的分组、顺序和用途备注挑人」；设置槽位不再出现第二份标题/介绍；1440×900 与 390×844 下均无横向溢出，插件脚本无报错。该隔离演示环境的模型目录未恢复，页面出现「暂无可选模型」提示，不影响本次标题/介绍去重判断。
- Docker `verify` 重建镜像未通过：BuildKit 无法从本机网络拉取 Dockerfile 前端元数据；降级传统构建后，容器内 npm 安装超过 10 分钟，按非功能卡点止损，未取得该入口的通过结果，也不把它计作通过。1.4.0 的 Docker 隔离验证历史记录保留在下方。
- 安装弹窗首图素材为 1600×1040 PNG，来自隔离示例环境的真实宿主界面截图与脱敏拼接：实际演示中先由示例专家模型派发，再由示例日常性价比模型执行并返回，面板与过程记录可核对；模型、渠道、工作区均为示例，不含真实账号、密钥或本机路径。

### 回滚

- 本次未改动配置结构、路由、授权、提醒、看护、自动更新或分发方式；回退本版本即恢复旧版设置页标题与介绍，素材首图随仓库回退。

## 1.4.0（2026-12-28）

**新增模型目录提醒、更新插件名称与介绍、写清降级链的好处，并在设置页底部加入模型选型参考。**

### 新增与变更

- **新增模型提醒**（`client.js`）：插件启用后监听宿主模型目录与凭据相关事件（`llm/models-updated`、`llm/adapters-updated`、`settings/document-updated`、`credentials/record-updated`、`credentials/reference-updated`、`auxiliary-model/changed`），发现目录新增且尚未配置到性价比组或专家组的模型时，在页面右下角提示「检测到您新增了模型」，列出最多 3 个模型名并说明其余数量，提供「去设置」与「暂不需要」。点「去设置」通过宿主可选导航服务 `pluginNavigation.openBundle('dsh-submodel')` 打开本插件设置页，服务不可用时回退到宿主插件面板；「暂不需要」关闭当前提醒。已见模型基线记录在当前浏览器本地存储，不收集或上传信息；只有用户关闭提醒或新模型已在配置中时才记为已见，未确认就刷新仍会再次提示；模型目录部分渠道加载失败时不会建立或更新基线，避免旧模型在恢复后被误报；从旧版本首次升级且已有配置时，只提醒一次当前已接入但尚未配置的模型；全新空配置不打扰首次设置。
- **插件名称与介绍**（`locale/zh.json`、`locale/en.json`、`docs/plugin-detail.md`、`README.md`、`README.en.md`、`lib/index.js`、`lib/delegation.js`、`tests/docker/README.md`）：插件名由「派活模型设置 / Subagent model settings」改为「submodel自动选模型派活 / Submodel auto-routing」；介绍开头改写为核心优点（不同子模型按特长分工、降低高价模型损耗、专家负责规划与审核、可配置降级链，并说明实际节省随用量、单价和分工变化）。同步更新派活被拒时的设置路径提示与测试环境说明。README 与插件详情补充「可配置降级链：模型重试用尽后遇到符合条件的失败，自动切换同组备用模型，帮助长程任务不中断」。
- **模型选型参考页**（`client.js`、`locale/zh.json`、`locale/en.json`、`docs/plugin-detail.md`、`README.md`、`README.en.md`）：设置页底部新增「模型选型参考」，数据截至 2026-12-28，经用户审核后接入；按常用程度列出 9 类任务（低成本批量、日常编码、中文写作、长文档、翻译、多模态、深度研究、硬核调试、数学推理）的推荐模型，并附 20 款主流模型的价格、上下文、输出限制与使用提醒；任务卡排在模型一览之前，默认折叠模型一览，窄屏自动改单列，页面空间不足时在参考区内部滚动，不撑破插件设置页。明确标注「仅供参考，您个人的体验才是唯一标准」，并说明价格、规格与可用地区可能变化；价格来源统一表述为「公开资料来源核验」。

### 验证

- `npm test` 退出 0：fixture **209** 条断言 `failed: 0`（新增首次升级提醒、空配置静默建立基线、仅已配置模型不提示、增量提醒、未确认刷新后再次提示、暂不需要后不再重复、目录部分渠道失败不建基线且恢复后不误报、点击去设置调用导航并关闭、新文案与降级链介绍存在、参考页 20 款模型与 9 类任务齐全且顺序符合审核意见、中英文渲染与推荐性价比标记等断言），公共 profile 冒烟 10 条 `failed: 0`，Python 7 个用例 `OK`。
- 一次性 jsdom + React 验证台覆盖过 9 个模型提醒场景（旧版本升级首次提示、全新空配置静默、新增未配置模型提示、仅配置或批量新增、去设置调用 `openBundle('dsh-submodel')` 并关闭、导航缺失回退、关闭与刷新不重复）；独立审查后发现的未确认刷新、部分渠道加载失败等行为已补入常驻 fixture，最终状态以 `npm test` 的 209 条断言为准。
- 隔离容器 `0.4.0-rc.1` 离线自检 `verify` 通过：真实宿主安装本仓库 1.4.0，配置合成、版本与源码一致、语法检查、Web 启动提供客户端模块且无本插件报错；npm `latest` 与 `next` 均为该版本。本机 DSH 0.4.0-rc.1 安装包中已核对所需事件与 `pluginNavigation.openBundle` 接口存在。
- **隔离真实 Web 界面验证**（`0.4.0-rc.1` 容器，全新临时数据卷，不触碰本机 Desktop profile）：使用仅容器内生效的测试渠道与假模型，不调用真实模型；页面右下角真实渲染提醒（标题、正文、新增模型名、「暂不需要」「去设置」按钮均在视口内），点「去设置」后打开「插件 → submodel自动选模型派活」设置页、设置面板挂载且新模型已出现在可选列表中、提醒关闭、无脚本报错；点「暂不需要」后提醒关闭，刷新页面不再重复出现，已见基线保留在本地存储。安装的假模型在补齐测试凭据前不会进入模型目录，补齐后目录与提醒均正常；该凭据只写入隔离容器。最终版本复验设置页：新名称与新介绍（含降级链）真实渲染；参考页默认折叠，展开后 9 类任务和 20 款模型齐全，价格来源使用「公开资料来源核验」措辞，1440px 与 390px 宽度下均无页面横向溢出、卡片自动分列，无脚本报错。独立审查修复提醒逻辑后，在刷新后的隔离容器中重跑真实提醒流程：提醒出现时本地存储只记旧基线，未提前写入新模型；点「去设置」关闭提示并打开设置页，点「暂不需要」后才把新模型写入已见基线，刷新后不再提示；重载期间控制台有瞬态 WebSocket 重连日志，不影响验证结果。英文数据与推荐性价比标记由离线渲染用例覆盖，未在真实界面切换语言复验。
- **未验证**：未调用真实模型，未逐一覆盖所有宿主主题，未在线上等待一次真实新版本自动下载安装全程。

### 回滚

- 本次未改动配置结构、路由、守卫、看护与自动更新逻辑；如遇界面异常可回退 1.3.3。提醒的已见基线仅存于当前浏览器本地存储的 `dsh-submodel:catalog-seen-routes-v1` 键，清除后可按升级规则重新触发。

## 1.3.3（2026-12-27）

**调整首次点星卡片的邀请文案。** 去掉「觉得好用吗」式提问，改为更委婉的支持邀请，避免让用户觉得被追问评价。

### 变更

- **点星卡片文案**（`client.js`）：中文标题改为「希望得到您的支持」，正文改为「如果这个插件对您有帮助，欢迎到 GitHub 点个星，以便创作者持续优化。只需一小会儿。」；英文标题与正文同步改为支持邀请语气。按钮文字、触发时机、每个浏览器只弹一次、关闭方式与不收集信息的行为均不变。
- **文档**：中英文 README 顶部摘要同步到 1.3.3。

### 验证

- `npm test` 退出 0：fixture **198** 条断言 `failed: 0`（点星文案断言同步更新：旧提问不再出现、中文新文案存在、英文为支持邀请），Python 7 个用例 `OK`，公共 profile 冒烟 10 条断言 `failed: 0`。
- 发布包：17 个文件、`pack-content-sha256` 在本地候选、注解 tag 与 npm registry 三处一致；未重跑隔离容器与真实 Web 交互（本次只改界面文案，渲染、触发与关闭逻辑未动，由离线断言覆盖），未消耗模型额度。

## 1.3.2（2026-12-27）

**适配 DSH 0.4.0-rc.1、加入后台自动更新，并在安装或更新后邀请点星。** 修复新宿主上看护改派收不到请求失败的问题；默认通过宿主的插件管理器自动检查并安装稳定新版本；首次打开 DSH 时弹出一次可关闭的 GitHub 点星卡片。

### 新增

- **后台自动更新**（`lib/auto-update.js`、`lib/index.js`、`lib/config.js`、`client.js`）：新增配置项 `autoUpdate`，默认 `true`，设置页新增「自动更新」开关；该字段按宿主设置服务要求标记为可实时保存的 volatile 字段，在设置页关闭并保存后立即生效（下一轮不访问 registry、不安装），重新开启也无须重启。开启后插件启动约 30 秒检查一次，之后每 6 小时检查一次，发现新版本后直接调用宿主插件管理器的更新接口安装；检查或安装失败按 1 分钟起步、最长 30 分钟的指数退避重试。只跟随 npm `latest` 标签的稳定正式版（`x.y.z`），跳过预发布、已弃用、与当前 DSH 不兼容或不是 bundle 的版本。安装结果若立即生效或需要重启都会记录日志并停止本实例的后续检查；若宿主没有更新接口、插件不是通过插件管理器安装（`not-updatable`）或当前版本不是稳定版，则安静跳过或停止，不影响派活功能。自动更新与派活总开关 `enabled` 相互独立；关闭后仍可在插件页手动更新。所有定时器在插件卸载时清理，不向宿主之外发送数据，也不需要额外令牌。
- **首次点星提示**（`client.js`）：通过宿主的全局浮层与插件启用引导挂载点，在安装或更新并启用后首次打开 DSH 时弹出一次欢迎卡片（延迟约 1.2 秒）。点「去 GitHub 点星」在新标签页打开项目主页，点「以后再说」、点关闭、按 Esc 或点遮罩都关闭弹窗；是否已经提示只记在当前浏览器的本地存储（不可用时退化为本次页面内只提示一次），不上传任何信息，也不阻塞其他界面。文案中英双语，颜色使用宿主主题变量并适配亮暗主题。

### 修复

- **DSH 0.4.0-rc.1 看护改派兼容**（`lib/watchdog.js`）：0.4 起请求终态改由 `agent/request-finish` 事件承载，旧的 `agent/request-error` 不再触发，导致看护收不到失败信息而无法按原逻辑改派。现在同时保留旧事件监听，并新增 `agent/request-finish` 监听：只在终态原因 `reason.kind === 'error'` 时记录失败（含 `config.provider`、`reason.failure`、`retryPolicy`），成功、取消、超限等终态一律忽略；其余派活、守卫、看护逻辑未改。

### 为什么

DSH Desktop 更新到 0.4.0-rc.1 后，看护的失败记录依赖旧事件，若不处理会静默失效。用户此前每次更新都需要手动到插件页点更新，希望像其他插件一样能自动保持最新；同时安装其他插件时出现过 GitHub 点星邀请，希望本插件也提供同样的一次性邀请。自动更新只使用宿主公开接口并保守地只装稳定正式版，避免在后台引入预发布回归；点星提示做成只出现一次且随时可关闭，不打扰日常使用。

### DSH 0.4.0-rc.1 兼容性核对

- **版本**：`npm view @deepseek-ai/dsh dist-tags --json` 返回 `latest: 0.3.0-rc.5`、`next: 0.4.0-rc.1`、`alpha: 0.4.0-alpha.3`；本机 DSH Desktop 实际运行 `0.4.0-rc.1`（`next` 通道）。按“npm `latest` 为主、兼顾本机版本”的要求，本次同时验证 `0.4.0-rc.1` 与 `0.3.0-rc.5`。`engines.dsh` 仍为 `>=0.2.2-rc.5`，不设上界。
- **源码核对**：对比 0.3.0-rc.5 与 0.4.0-rc.1 的宿主接口，本插件用到的 `pluginManager`（含 `listVersions`、`updateBundle` 及版本列表/更新结果类型）、设置、子代理、工具与槽位均保留；破坏性变化是请求错误事件迁移到 `agent/request-finish`，已按上节修复。插件管理器接口同时用于更新：`listVersions(name, options?, signal?)` 返回 `{status:'listed', installed, registry, versions:[{version, tags, prerelease, deprecated?, bundle, incompatible?}]}` 或 `{status:'refused', problem}`；`updateBundle(name, version, {requestId, registry?})` 返回 `{from, to, step, result:{application}}`，与实现逐项对齐。
- **默认测试版本对齐**：`scripts/dsh-docker.ps1`、`tests/docker/Dockerfile` 与 `tests/docker/README.md` 的默认 DSH 版本更新为 `0.4.0-rc.1`；`0.3.0-rc.5` 的旧验证记录保留。

### 验证

- 语法检查：`node --check lib/auto-update.js`、`node --check lib/watchdog.js`、`node --check lib/index.js`、`node --check lib/config.js`、`node --check client.js` 均退出 0（随离线测试执行）。
- 离线门禁：`node tests/unit/flash-routing-fixture.mjs ./lib` → **198** 条检查，`failed: 0`（新增自动更新的版本筛选、稳定正式版过滤、退避重试、立即生效/需重启/失败/不支持接口等分支，以及设置页实时开关/查询完成前关闭的分支；另有设置页自动更新开关、点星弹窗的本地去重与中英文文案回退）；`node tests/unit/public-profile-smoke.mjs` → **10** 条断言，`failed: 0`；`python -m unittest discover -s tests/unit -v` → **7** 个用例 `OK`；`npm test` 退出码 0（版本号更新为 1.3.2 并修复 volatile 字段后复跑仍全绿）。
- **隔离容器验证**：`pwsh scripts/dsh-docker.ps1 verify -DshVersion 0.4.0-rc.1` 与 `verify -DshVersion 0.3.0-rc.5` 均通过：真实宿主安装本仓库 1.3.2，配置合成含本插件、版本与源码一致、源码语法检查通过、Web 启动提供本插件客户端模块且启动日志无本插件报错。
- **隔离真实 Web 界面验证**（`0.4.0-rc.1` 容器，全新临时数据卷，不触碰本机 Desktop profile；仅验证界面与宿主设置接口，未调用模型）：首次打开页面真实渲染出点星弹窗（标题、正文、「以后再说」「去 GitHub 点星」），点击「去 GitHub 点星」关闭弹窗、写入本地已提示标记并实测发出 `https://github.com/angel291592/dsh-submodel` 请求，刷新后不再弹出；新会话点「以后再说」同样关闭且只弹一次。插件设置页真实渲染「自动更新」区块，默认勾选；点击关闭并保存，宿主设置接口返回成功，刷新后仍为关闭；重新开启并保存，刷新后仍为开启，页面无脚本报错。首次实测曾发现 `autoUpdate` 未标记 volatile 导致宿主拒绝保存（`Config field "autoUpdate" is not volatile`），已修复并复测通过。
- **发布包门禁**：`scripts/verify-package.mjs` 的候选版本更新为 `1.3.2`，白名单加入 `lib/auto-update.js`（共 17 个文件），并核对清单、内容摘要与隐私路径检查。
- **未验证**：未在真实用户环境中等待一次线上新版本自动安装全流程（测试用注入的时钟与替身覆盖各分支）；真实模型派活与看护改派未在本轮重新消耗额度验证，0.4 兼容性基于宿主源码与接口类型核对、离线回归、隔离启动与真实 Web 界面检查。点星弹窗与设置页在隔离 Chromium 浏览器中完成真实交互，未逐一覆盖所有桌面端主题与系统自带 WebView 差异。

### 回滚

- 只关自动更新：在设置页关闭「自动更新」并保存即生效；也可把 `autoUpdate` 设为 `false` 后重启 profile。点星提示不提供配置项，关闭或点星后不会再次出现，清除浏览器本地存储可按需重新触发。
- 不移动既有 tag；降回 1.3.1 会失去 0.4 看护兼容与自动更新，不建议。

## 1.3.1（2026-12-19）

**修复 1.3.0 更新后团队队形自检在用户侧几乎“消失”的回归。** 现在每次新的实际任务都会在动手前先给一行可见的「队形自检：…」，同时保留 1.3.0 的按事实重判、不按轮次重复检查。

### 修复

- **问题与根因**：1.3.0 删除旧版固定三行后，把汇报规则改成「只有实际组建团队或协作方式发生实质变化时，才简要说明……简单任务与未改变决定的轮次不汇报队形，当前串行且未组建团队时无需说明串行分工」。本机只读核查更新后 50 个活跃会话文件（12 个顶层会话，其余为按设计不显示该段的子代理）；真正进入模型请求的顶层会话系统提示词全都含新版自检段、Agent Teams 均为开启，却没有任何会话输出旧三行；普通串行/先调研场景完全静默，实际调用 `team_task_create` 3–8 次的会话也只以“我会并行核对……”“我会让几位子代理分别核对……”等普通句子带过。这是提示词汇报规则过度收缩造成的可见性回归，不是插件未加载或 DSH 0.3.0-rc.4 不兼容。
- **一行可见自检**（`lib/team-fit.js`）：每次收到新的实际任务，在首次面向用户的回复开头、执行该任务前，单独输出一行以「队形自检：」开头的话，用一句话写清当下协作选择和已知依据，如「队形自检：先调研再定分工，目前还不清楚改动范围」「队形自检：本轮串行，主要修改同一文件」「队形自检：部分并行，接口和文案可分开核对，最终集成串行」。问候、致谢和纯闲聊不触发；同一目标的普通跟进、进度查询和重试本身不重复汇报，也不据此重新判断；同一会话新增的独立实际任务按新任务再次输出。
- **不提前编造分工**：开场只写已经知道的决定和依据，不预填负责人、写域和验收方式；真正组建团队并行时再把它们写入共享任务板（串行委派给单个执行档不建任务板）。不绑定固定块数，不恢复「可并行性/串行点/决定」固定三行模板。
- **重判仍按实质新事实触发**：补充澄清、调查或执行带来影响剩余工作可拆分性、依赖或并行收益的新事实时重新判断；决定发生实质变化时再输出一行「队形自检：……」，包括暂缓→确定分工、串行↔并行/部分并行、从并行收缩为串行，并说明新决定和原因；收缩时说明发现的依赖或冲突。没有实质变化就沿用原决定，不按轮次或固定阶段重复检查。
- **专家复核**：用户要求安排专家复核。计划阶段由独立专家模型只读审查，采纳 3 项：开场不预填负责人/写域/验收以免编造；按任务目标而非消息触发、恢复重判边界；补足真实行为验证要求。最终差异另由独立专家模型只读复核，其两项阻断项均已修正：明确任务板只用于实际组队并行派工、串行单人委派不建板；更正发布说明对抽验终止时机、注入证据来源和未验证项的表述。旧截图已标注为旧版格式示意；复核通过，未见新的发布阻断。
- **其余不变**：`teamFit.enabled` 默认 `true`、旧宿主缺少排序接口时只跳过本段、配置结构、路由/守卫/看护与发布通道未改。

### 验证

- 语法检查：`node --check lib/team-fit.js`、`node --check tests/unit/flash-routing-fixture.mjs` → 退出码 0。
- `node tests/unit/flash-routing-fixture.mjs ./lib` → **180** 条断言，`failed: 0`（新增 1 条可见自检断言：每次新任务开场有可见 `队形自检：`、普通跟进/重试不重复、新事实重判、不编造分工、旧静默句不再存在）。
- `node tests/unit/public-profile-smoke.mjs` → **10** 条断言，`failed: 0`；`python -m unittest discover -s tests/unit -v` → **7** 个用例 `OK`；`npm test` 退出码 0。
- `pwsh scripts/dsh-docker.ps1 verify -DshVersion 0.3.0-rc.4` → 退出码 0：真实 `@deepseek-ai/dsh@0.3.0-rc.4` 隔离环境安装本仓库 1.3.1，版本与源码一致、源码语法检查通过、配置合成含本插件、Web 启动提供客户端模块且无本插件报错（全新临时 `DSH_HOME`，不触碰本机 profile）。
- **隔离真实模型 Web 抽验（经用户明确授权，仅使用最低成本已配置路由，共 3 条消息）**：在临时隔离的 DSH `0.3.0-rc.4` Web 容器中安装本仓库 1.3.1（全新 `DSH_HOME`，不触碰日常 Desktop profile 与会话；测试结束已删除测试容器与数据卷）。会话日志确认 `agentPreset=standard`、`team/mode=true`，系统提示词含 1.3.1 新版自检段。① 新实际任务「列出三个常见 HTTP 状态码及含义」→ 首条可见回复以「队形自检：这是一道简单的单步事实题，不调用工具，由我直接串行回答。」开头，随后给出列表；② 同任务追问「继续，再补充一个状态码」→ 回复只补充 301 状态码，没有重复队形自检；③ 同会话新增独立任务「帮我看看这个项目现在有没有明显问题，我还没确定要改什么」→ 首条可见文本以「队形自检：本轮先做只读调查，等看清项目结构、技术栈和当前状态后，再决定是否需要分工并行排查。」开头，先于后续工具调用。③ 的压缩会话显示首条可见自检（seq=34）早于首个工具调用（seq=35）；该轮随后继续进行了多步工具探索（含在隔离容器临时目录的一次文件写入），测试方在其完成前停止，存档无该轮 `turn/end`，因此仅用于核验首条可见文本及其早于工具调用的时机，不作为任务完成验收。此次抽验未覆盖所有模型，也未验证长对话中“新事实导致重判”的实际模型执行。
- **验证范围与边界**：离线断言验证提示词正文包含可见自检要求；隔离 Docker `verify` 验证 1.3.1 在真实 `0.3.0-rc.4` 宿主中的安装、配置合成、源码一致、语法与 Web 启动；系统提示词实际注入由上述隔离 Web 会话存档确认（`system/message` 含 1.3.1 新段，`agentPreset=standard`、`team/mode=true`）。真实模型 Web 抽验确认至少一个真实模型在真实 Web 会话中按预期显示首条自检、同任务追问不重复、新任务再次显示；队形自检仍是提示词引导，不保证任意模型每次都逐字遵守，长对话中新事实触发重判质量仍需后续观察。
- **抽验版本说明**：上述真实模型 Web 抽验运行于专家差异复核前的 1.3.1 工作副本；其后仅修正任务板适用于实际组队并行、串行单人委派不建板，以及“按下段”改指“后文的重新判断规则”等措辞清晰度，未改变首行可见自检的触发条件；最终文字未重复真实模型对话，离线断言与差异复核覆盖最终文本。

### 回滚

- 单独关闭自检：`teamFit.enabled: false` 并重启 profile；其余派活功能保留。
- 不移动既有 tag；降回 1.3.0 会恢复“几乎不展示自检”的旧提示词，不建议，除非需要精确回退该行为。

### 0.3.0-rc.5 兼容性复核（2026-12-24，未发新包）

DSH Desktop 更新到 `0.3.0-rc.5` 后复核本包：1.3.1 的运行时代码无需改动，也不新发 npm 版本或 Git 标签；本次只把仓库验证基线与文档对齐。

- **版本**：`npm view @deepseek-ai/dsh dist-tags --json` 当时返回 `latest: 0.3.0-rc.4`、`next: 0.3.0-rc.5`、`alpha: 0.4.0-alpha.1`；本机 DSH Desktop 实际运行 `0.3.0-rc.5`，其安装包内 `@deepseek-ai/dsh` 同为 rc.5，Desktop profile 已安装 `dsh-submodel@1.3.1`。`engines.dsh` 仍为 `>=0.2.2-rc.5`。
- **源码比对**：将 npm 安装的 rc.4 宿主（388 个 `@deepseek-ai/*` 包）与本机 rc.5 安装包（391 个，额外 3 个仅桌面端包）逐文件 SHA-256 比对。`dsh-agent`、`dsh-agent-loop`、`dsh-agent-team`、`dsh-tool-agent-team`、`dsh-tools`、`dsh-system-prompt`、`dsh-tool-subagent`、`dsh-subagent`、`dsh-tool-subagent-control`、`dsh-session-projection`、`dsh-settings`、`dsh-llm`、`dsh-agent-preset-registry`、`dsh-agent-preset`、`dsh-tool-registry-native`、`dsh-tool-registry-ptc`、`dsh-client-ui-settings` 等宿主侧运行时代码逐文件一致；设置页所用的 `dsh-client-ui-plugin-manager`、`dsh-client-remote-connection` 仅 CSS 类名哈希轮换。其余真实改动为版本号或构建号、`dsh-tool-pwsh` 的参数声明、`dsh-client-ui-tool` 终端卡片对后台任务标记的识别，以及读出声、共享浏览、调试器、电脑操作原生组件等无关可选功能，未触及本插件调用面，无需新增接口分支。
- **默认测试版本对齐**：`scripts/dsh-docker.ps1`、`tests/docker/Dockerfile` 与 `tests/docker/README.md` 的默认 DSH 版本由 `0.3.0-rc.4` 更新为 `0.3.0-rc.5`。`0.3.0-rc.4` 的既有验证记录保留；`0.4.0-alpha.1` 属 alpha 通道，本轮未验证也不宣称兼容。
- **离线门禁**：`node tests/unit/flash-routing-fixture.mjs ./lib` → **180** 条断言，`failed: 0`；`node tests/unit/public-profile-smoke.mjs` → **10** 条断言，`failed: 0`；`python -m unittest discover -s tests/unit -v` → **7** 个用例 `OK`；`npm test` 退出码 0。
- **隔离自检**：`pwsh scripts/dsh-docker.ps1 verify -DshVersion 0.3.0-rc.5` 退出码 0：真实 `@deepseek-ai/dsh@0.3.0-rc.5` 环境安装本仓库 1.3.1，依次确认 `verify: DSH 0.3.0-rc.5 (expected 0.3.0-rc.5)`、`dsh-submodel installed (version: 1.3.1)`、`composed config includes dsh-submodel row`、`installed plugin version 1.3.1 matches source`、`source syntax checks passed`、`Web boot succeeded and includes dsh-submodel/client.js`、`verify: PASS`；使用全新临时 `DSH_HOME`，未触碰日常 Desktop profile，临时容器与数据卷已清理，rc.5 镜像保留供复用。
- **运行中的 rc.5 Desktop**：已启用 `dsh-submodel@1.3.1`，当前会话可见 `delegate_task` 与 `list_subagent_models`，系统提示已含 1.3.1 的团队队形自检段。
- **未验证**：真实模型消费型派活、看护自动改派与设置页保存交互未在 rc.5 重跑；`npm latest` 仍是 rc.4；旧版 `0.2.2-rc.5` 仍无本机复现环境。

## 1.3.0（2026-12-19）

**团队队形自检默认开启，并改为先看事实再决定协作、随新发现调整分工。** 新用户安装后不必先找配置入口才能用上这项能力；模型也不必在还没读过项目时就把整个任务的队形定死，更不用每次开场都交一份固定三行汇报。

### 变更

- **轻量初判，不猜未知信息**（`lib/team-fit.js`）：收到实际任务时，信息充分就直接选串行或并行；需求还模糊、工作量或依赖不清楚，就先做必要的澄清或调查，不猜边界、分工；已经明确相互独立的调查可以直接并行。问候仍不触发。
- **新事实可以重判剩余工作**：需求澄清、调查或执行中获得的新事实，只要足以改变剩余工作的可拆分性、依赖关系或并行收益，就重新判断并按需调整。用户需求没变、但 AI 通过调研发现多个独立根因、共享核心接口或工作量远小于预期，也可以调整。只调整受影响的剩余工作，不重做已完成的工作，有效的已开始工作可继续；发现写入冲突先让受影响的冲突工作停止写入，再调整。没有实质变化就沿用原决定，不按轮次或固定阶段重复检查，普通跟进、进度查询和重试不重判。
- **按剩余工作选择协作**：至少两个可独立推进、分别验证的工作块，且并行收益明显高于沟通、调用与集成成本时才组建团队；可以部分并行、部分串行，不为使用团队而拆分任务。同一文件或契约上的连续修改、只能做一次的全量验证或真实跑批、写域切不开、须先裁决预算或线上操作、协调成本不低于收益时，受约束的工作串行。串行仍由主脑负责编排与验收、不建共享任务板，执行命令仍默认派执行档；并行仍只启动就绪队友并记录验收条件、负责人、`write_scopes`、`blocked_by`。
- **汇报随价值出现**：删去「首次必须连续输出三行」「串行固定原样句」的硬要求。只有实际组建团队或协作方式发生实质变化时，才简要说明依据、分工和必要依赖；简单任务与未改变决定的轮次不汇报队形，当前串行且未组建团队时无需说明串行分工。从并行收缩为串行时说明发现的依赖或冲突。
- **原有模型与边界纪律不变**：模型分配沿用本会话模型路由；执行块用 `delegate_task`，独立审查使用全新上下文与执行档，复杂判断或执行瓶颈才升级；派工时写明边界，子代不得 commit/push，共享修改、集成、提交与最终验证裁决归主脑，最终验证执行默认派执行档。
- **默认开启，可单独回滚**（`lib/config.js:75`）：`teamFit.enabled` 默认从 `false` 改为 `true`；未写 `teamFit` 或只写空对象的配置从此默认启用，已显式写 `false` 的配置保持关闭。其他默认值不变；`watchdog.mode` 仍是 `off`（提醒、停止、改派是主动干预且有成本，本次未改）。
- **旧宿主排序接口保护**（`lib/index.js:134–178`）：默认开启后，缺少 `systemPrompt.getSectionOrder`、查询顺序抛错或取不到有限数值 `TEAM_POLICY` 顺序的旧宿主不再会在注册段时抛错；只告警并跳过团队自检段，其余策略、工具与守卫照常安装。
- **版本与发布门禁对齐**：`package.json` 与 `scripts/verify-package.mjs` 的候选期望版本更新为 `1.3.0`，中英文 README、当前验证计数与 Docker 示例同步；仍只分发原有 16 个文件。

### 为什么

旧规则把判断绑在「第一次收到实际任务、动手或调工具前」，并要求「只有任务范围或写域改变才重判」。但第一次判断时往往信息最少；实际常见的是用户从始至终没有改需求，AI 却在调研后发现多个独立问题、共享契约或更小的工作量，这些新事实本应允许调整剩余工作的协作方式。固定三行和每次重判又会把模型注意力引向填格式或编造分工，因此改为按当前事实轻量判断、只在新事实改变剩余工作的收益或约束时重判，让汇报跟着实际决策出现。拒绝新增评分表、进度百分比、强制评估节点、专用调度智能体或持久化队形状态机，避免为流程制造幻觉与成本。

### DSH 0.3.0-rc.4 兼容性核对

- **版本**：`npm view @deepseek-ai/dsh dist-tags --json` 的 `latest` / `next` 均为 `0.3.0-rc.4`；本机 Desktop 包与安装目录内 `@deepseek-ai/dsh` 也均为 `0.3.0-rc.4`。`engines.dsh` 仍为 `>=0.2.2-rc.5`。
- **源码比对**：从 npm 解包 `0.3.0-rc.3` 与 `0.3.0-rc.4` 的 17 个直接相关宿主包（agent-team、tool-agent-team、tools、system-prompt、tool-subagent、subagent、tool-subagent-control、session-projection、llm、client-ui-settings、agent、agent-preset-registry、settings、tool-registry-ptc、tool-registry-native、client-ui-plugin-manager、agent-preset），逐文件 SHA-256 比对：运行时代码完全一致，只有 `package.json` 的版本/依赖版本引用变化。rc.3 → rc.4 本插件无需新增接口适配。
- **默认测试版本对齐**：Docker 脚本、Dockerfile 与 Docker 测试说明的默认 DSH 版本从 rc.3 更新为 rc.4。1.2.3 下的 rc.3 复核记录仍保留在本文件历史段。

### 验证

- `node --check lib/team-fit.js`、`node --check lib/config.js`、`node --check lib/index.js`、`node --check tests/unit/flash-routing-fixture.mjs`、`node --check tests/unit/public-profile-smoke.mjs` → 全部退出 0。
- `node tests/unit/flash-routing-fixture.mjs ./lib` → **179** 条断言，`failed: 0`（新增/更新：默认 true、空对象沿用默认、显式 false 保留；新动态正文与不再强制固定三行；缺排序 API、顺序缺失/非有限数值时不抛且仅跳过自检段并告警）。
- `node tests/unit/public-profile-smoke.mjs` → **10** 条断言，`failed: 0`（干净配置默认注册策略段与自检段 601；显式关闭只注册策略段）。
- `python -m unittest discover -s tests/unit -v` → **7** 个用例 `OK`；`npm test` 退出码 0。
- `pwsh scripts/dsh-docker.ps1 verify -DshVersion 0.3.0-rc.4` → 退出码 0：镜像 `dsh-submodel-test:0.3.0-rc.4` 内安装真实 `@deepseek-ai/dsh@0.3.0-rc.4`，日志依次确认 `verify: DSH 0.3.0-rc.4 (expected 0.3.0-rc.4)`、`dsh-submodel installed (version: 1.3.0)`、`composed config includes dsh-submodel row`、`installed plugin version 1.3.0 matches source`、`source syntax checks passed`、`Web boot succeeded and includes dsh-submodel/client.js`、`verify: PASS`。使用全新临时 `DSH_HOME`，未触碰本机 Desktop profile。

### 已知限制与回滚

- 团队队形自检是提示词引导，不保证模型每次都正确重判、逐字复述或按预期选择队形；它不新增调度器或强制拦截。
- 本次未执行真实模型消费型对话来对照新旧提示词；交付的确定性证据覆盖配置默认、注册顺序、正文内容、宿主门控与隔离加载。真实效果建议在新会话中观察：初始信息不足时先调研、发现独立工作后可转并行、发现共享接口后收缩、简单查询不产生队形汇报。
- 回滚：把 `teamFit.enabled` 设为 `false` 并重启 profile 可只关团队自检；总开关 `enabled: false` 关闭整套策略。降级到 1.2.3 也可恢复旧的关闭默认，但不会包含本版的动态提示词与旧宿主排序保护。

## 1.2.3（2026-12-14）

**修掉在 DSH 0.3.0 上每轮报错的问题，并补齐 0.3.0 下的静默失灵点。** 同时保留 0.2.2-rc.5 起的旧版行为：按宿主接口是否存在分支，不按版本号判定；保存格式、配置项、默认范围与门外权限逻辑均不变。

### 变更

- **每轮崩溃修复**：`system-prompt/assemble` 替换自有段时改为保留宿主 section 的全部字段（`{ ...section, text, interpolate: false }`），不再丢弃 0.3.0 必需的 `order` 等字段；旧版 section 没有 `order` 时也不会凭空添加 `undefined` 键。
- **本步工具可见性兼容**：同时支持旧版 `toolSet` 与 0.3.0 `toolStep.declares(definition)`；策略正文里的控制工具使用指引，以及团队队形自检在无 `agentTeams` 服务时的回退判断，在 0.3.0 不再恒空。
- **自动配置向导门控**：`configure_submodel` 改为安装期判断 executor 是否已配置——0.3.0 已移除 `register(tool, { when })`，executor 已配置的会话不再注册该工具；旧版仍保留 `when` 动态隐藏。执行内的复查与 `REOPEN` 提示不变。
- **嵌套委派与 `delegate_task`**：按存在性透传 `toolStep` 或 `toolSet`（不同时传、不凭空造键）；`delegate_task` 沿用原生 `subagent` 的 `host` 声明（旧版无此字段时不添加）；未授权路由识别同时兼容旧文案与 0.3.0 新文案；读取子代名字目录优先用 `sessionProjections.getProjections`，旧宿主回退 `snapshot`。
- **看护兼容**：`sessionProjections` 读取兼容 `getProjections` / `snapshot`；`routeRecorded` 优先读 `subagentModelSelection.allowedRoutes()`，旧宿主回退 `stateOf`；`validRetry` 的工具核对在 `tools.executable` 缺失时回退 `tools.get('subagent', parent)`；0.3.0 上「失败后自动换下一位」不再静默退化成只提示人工。
- **设置页模型目录**：优先经 `remote.models.catalog()` 取模型目录，旧宿主没有该接口时回退 `remote.session.modelCatalog()`（不把新 namespace 加进静态 inject）；同时订阅 `llm/models-updated` 与 `llm/adapters-updated` 两种刷新事件。

### 为什么

DSH 0.3.0 升级了系统提示词组装、工具步骤准入、工具注册参数、批量执行输入、投影读取、选模授权与设置页模型目录等宿主接口；插件不读取 DSH 包版本，只能按接口存在性分别兼容新旧宿主，同一份代码才能同时服务 `0.2.2-rc.5` 起的旧版与 `0.3.0-rc.2` 新版。保存格式、配置结构与既有行为边界不在本次改动范围内。

### 验证

- `node --check lib/index.js`、`node --check lib/delegation.js`、`node --check lib/watchdog.js`、`node --check client.js` → 全部退出 0
- `node tests/unit/flash-routing-fixture.mjs ./lib` → **175** 条断言，`failed: 0`（新增：宿主 section 字段保真与旧版无 `order` 加键守护、新旧 `toolSet`/`toolStep` 渲染与控制工具指引、executor 已配置时不注册向导、`buildNestedCall` 的 `toolStep` 透传、`delegate_task` 的 `host` 透传、新旧未授权文案转译、新宿主看护改派、`teamFit` 的 `toolStep` 判定、设置页模型目录新旧回退）
- `node tests/unit/public-profile-smoke.mjs` → **9** 条断言，`failed: 0`
- `python -m unittest discover -s tests/unit` → **7** 个用例 `OK`

### 已知限制与回滚

- 自动配置向导的同会话边界：① 0.3.0 上「创建会话时未配置 executor、之后在同一会话内配置完成」时，`configure_submodel` 仍留在该会话工具表，但调用 `execute` 会返回 `REOPEN` 提示；② 旧版上「创建会话时已配置、之后清空 executor」不会在本会话重新出现向导。两种情况的新会话都正确。
- 真实 0.3.0-rc.2 GUI：已按安装版 0.3.0-rc.2 源码逐项对齐并补齐兼容分支，离线门禁全绿；升级后的新会话真实 GUI 实测待确认。
- 真实 0.2.2-rc.5 宿主本机不可复现，旧版路径由离线断言覆盖。
- 回滚注意：降回 1.2.2 仅适用于旧版 DSH；0.3.0 用户不能降回 1.2.2，须留在 1.2.3 或更新版本。

### 0.3.0-rc.3 兼容性复核（2026-12-17，未发新包）

DSH 更新到 `0.3.0-rc.3` 后复核本包：1.2.3 的运行时代码无需改动，也不新发 npm 版本或 Git 标签；本次只把仓库验证基线与文档对齐。

- **版本与接口核对**：npm `latest` / `next` 均为 `0.3.0-rc.3`，本机 DSH Desktop 与仓库 Docker 默认测试版本同步到 `0.3.0-rc.3`；`engines.dsh: >=0.2.2-rc.5` 与 `@deepseek-ai/schemastery` peer 范围不变。官方升级指南四项（聊天预设工具、电脑操作技能、`ui-cua` 默认开关、源码构建清理）均不涉及本包。对 45 个相关宿主包做 `rc.2` → `rc.3` 文件级比对：本包使用的核心接口未变；与调用相关的向后兼容变化只有 `userQuestions.ask` 新增可选 `timeoutMs`（不传仍走原路径）、原生工具注册表新增可选 `allow`、工作目录上下文新增可选 `required`。`@deepseek-ai/schemastery` 3.19.0–3.20.1、`@deepseek-ai/cordis` 4.2.0–4.2.1 的运行时代码一致，仅清单版本或依赖范围变化。
- **离线门禁**：`node tests/unit/flash-routing-fixture.mjs ./lib` → **175** 条断言，`failed: 0`；`node tests/unit/public-profile-smoke.mjs` → **9** 条断言，`failed: 0`；`python -m unittest discover -s tests/unit -v` → **7** 个用例 `OK`；`npm test` 退出码 0。
- **隔离自检**：`pwsh scripts/dsh-docker.ps1 verify -DshVersion 0.3.0-rc.3` 通过：安装真实 `@deepseek-ai/dsh@0.3.0-rc.3` 与本仓库 1.2.3；`verify: DSH 0.3.0-rc.3 (expected 0.3.0-rc.3)`、配置合成含 `dsh-submodel` 行、插件版本与源码一致、语法检查通过、`verify: Web boot succeeded and includes dsh-submodel/client.js`、`PASS`。使用全新临时 `DSH_HOME`，未触碰本机 Desktop profile。
- **本机真实 Desktop**：运行中的 `0.3.0-rc.3` 已启用 `dsh-submodel@1.2.3`（profile 安装件与仓库源码一致）；`Config.listConfigs` 识别 `include:submodel`（`status: schema`），客户端槽位 `plugins.bundle.config` 的 `submodel-settings` 挂载为 `active: true`，当前会话可见 `delegate_task` 与 `list_subagent_models` 工具。
- **未验证**：真实模型调用下的派活子代启动、看护自动改派、设置页保存交互未在该版重跑；由接口比对与既有离线断言覆盖，不宣称完整端到端已验。旧版 `0.2.2-rc.5` 仍无本机复现环境。

## 1.2.2（2026-12-14）

**同一个模型可以连派任意多个子代。** 修掉一个会把委派逼上旁路的缺陷：以前同一个「渠道 + 模型」连派到第 4 个子代就必然被宿主以重名拒绝，而且这条会话之后再也派不出去。只改命名逻辑（`lib/policy.js`、`lib/delegation.js`），保存格式、配置项与路由行为都不变。

### 变更

- **派活前先取空号**：`delegate_task` 在执行前读一次父会话的子代目录（宿主登记的 `subagentCatalog` 投影），把已经用掉的名字放进占用集，再用 `freeChildName` 直接取下一个空号。扫号上限按占用规模推算（占用集里最多有 N 个属于本路由家族，扫 N+1 个号必然有空号），不再写死只试 `-1`、`-2`。
- **并发与投影落后兜底**：插件自己再记一份本次进程里交出去的名字，每轮挑号前并入占用集；万一还是撞上（别人抢先占了同一个号），按宿主原文再跳两个号。
- **读不到目录就退回老路**：`sessionProjections` 不可用、投影未注册或测试替身里没有该服务时，`takenChildNames` 返回空集合，委派照常进行，宿主的撞名拒绝仍是最后一道防线——读投影失败不会让派活失败。

### 为什么

1.1.1 把子代名字改成「模型 + 渠道」后，名字只由路由决定；而宿主要求同一父会话内子代名字唯一（`dsh-subagent` 的 `SiblingNameReservations`），撞名只追加 `-1`、`-2` 共试三次。于是同一个「渠道 + 模型」的第 4 个子代起，`delegate_task` 在这条会话里**永久失败**。

真实会话实测（2026-12-14，72 个子代）：`delegate_task` 调用 27 次只成功 3 次，其余 24 次全部是 `DUPLICATE_AGENT_NAME`；主模型拿不到可改的名字（`delegate_task` 从 1.1.1 起就把 `name` 参数藏了，而拒绝提示写着「choose another name」），于是改用原生 `subagent` 自己起名，绕过插件派活——那 69 个子代因此没有模型看护，列表灰字也不再是「模型 + 渠道」。

**A colliding child name no longer caps delegation at three children per route.** The plugin now reads the parent session's `subagentCatalog` projection before each call and takes the next free name, with an in-memory fallback for stale projections and the previous retry as the last line of defence. Saved settings, routing, and configuration are unchanged.

### 验证

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **169** 条断言，`failed: 0`（新增：`freeChildName` 跳号与 32 位上限、已占用目录时直接取空号且只调用一次、读不到目录时退回基础名、同一路由连派 20 个全部成功且互不重名）
- `node tests/unit/public-profile-smoke.mjs` → **8** 条断言，`failed: 0`
- `python -m unittest discover -s tests/unit` → **7** 个用例 `OK`
- 真实宿主端到端：待装 1.2.2 后新开会话验证（同一路由连派 4 个以上，确认灰字依次为 `…-3`、`…-4`）。

### 已知限制与回滚

- 占用集来自父会话目录；若投影落后于刚刚创建的子代，靠内存记录与撞名重试补位，极端并发下仍可能多花一两次失败。
- 回滚 = 降回 1.2.1 并重启 profile；已派出的子代名字不会改回去。

## 1.2.1（2026-12-12）

**多个套餐有备选，不同任务用不同模型。** 这次更新的是插件介绍和上手指南，派活、自动换模型和已保存的设置都不变。

- **多渠道接力**：把常用模型和备选按顺序排在同一组。开启「失败后换下一位」后，符合条件的限流等失败会尝试下一位。插件不读取套餐额度或重置时间，也不切换主会话模型。
- **按特长分工**：用「前端界面」「后端逻辑」「报告写作」等备注帮主模型选人；把容易核对的日常工作交给性价比模型，复杂判断留给主模型或请专家协助。
- 中英文介绍增加了配置步骤和按量计费算例，说明什么情况下能省钱，以及为什么实际账单因人而异。

**Give your AI plans a backup and pick models by strength.** This is a documentation and discovery update. Delegation, fallback behavior, and saved settings are unchanged. The [English guide](https://github.com/angel291592/dsh-submodel/blob/v1.2.1/README.en.md) explains setup, limitations, and a worked cost example.

## 1.2.0（2026-12-11）

**选中模型即授权，派活也只能点名配置内的模型。** 设置页添加/保存模型时自动写入宿主「子代理」允许列表；原生 `subagent` 与 `delegate_task` 的显式点名都必须落在插件配置的两组列表内（含旧备选链）。首次配置向导不再单独询问授权。

### 变更

- **选模型即授权**：在「插件 → 派活模型设置」添加模型、保存设置、以及打开设置页补存量时，插件把两组列表里的路由合并进宿主 `subagent-model-selection-settings.allowedModels`；允许列表为空时同笔启用模型选择。写入失败显示黄标提示，下次打开页面自动补；三处触发用 `saved.revision:authorization.revision` 去重，不会反复写。
- **显式点名硬门禁**：`delegate_task` 与原生 `subagent` 的显式 `provider`/`model` 对，必须落在插件配置的允许集合内，否则拒绝并给出修复路径（Plugins → Subagent model settings）。允许集合＝两组列表；legacy 配置＝`executor` + `experts`；另加 `fallbacks[].alternatives`（看护改派用）。`economyRoutes` 只是「算不算 Flash 模式」的判定，不算可点名目标。
- **`guardNativeSubagent` 语义收窄**：它只控制「非完整 pair 是否拒绝」；完整 pair 的门禁无开关，关掉它也不能点名列表外模型。
- **向导不再单独问授权**：`configure_submodel` 只问执行与专家两题，选中后直接写入偏好与授权；两处各自保留修订号护栏与冲突报告。
- **策略正文与 AI 指引**：内置模板补一句「只能从列表里点名模型」；legacy 配置下措辞随「只渲染专家组」调整；`list_subagent_models` 的说明写明它可能大于可点名列表。
- 文档同步：README 中英、插件详情、界面文案改为「选模型即授权」，断言计数按实测回填。

### 为什么

此前插件配置只是软策略：宿主白名单里有的模型，即使没在插件里配置，也能被显式点名成功——这正是要堵的洞。用户要的是「我在这里选了哪些模型，AI 就只能从这里面点名」，而不是两套授权各自为政、还要第二遍确认。

### 已知限制与迁移

- 门禁读的是装载期冻结的配置快照：设置页保存后，**已在线会话不生效，要新开会话**（与宿主授权只影响新会话一致）。
- `list_subagent_models` 是宿主授权范围的视图，可能大于插件里可点名的模型；以插件配置为准。
- 回滚 = 降回 1.1.1 并重启 profile；已写入的宿主授权不会自动撤销。

### 验证

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **165** 条断言，`failed: 0`（新增：允许集合与 `routeInConfiguration`、`delegate_task` 配置外拒绝/配置内放行/不点名不受影响、原生 guard 配置内放行/配置外拒绝/`guardNativeSubagent:false` 仍拒；改写：向导两问与一次写入、授权与偏好冲突各自报告、两条原有用例补配置内路由）
- `python -m unittest discover -s tests/unit` → **7** 个用例 `OK`
- `node tests/unit/public-profile-smoke.mjs` → **8** 条断言，`failed: 0`
- 真实宿主端到端（新会话）：未确认；本机 profile 升级 1.2.0 后按 README 验证。

## 1.1.1（2026-12-10）

**子代理名字改成「模型 + 渠道」，直接显示在列表的灰色小字里。** 只改 `lib/policy.js`、`lib/delegation.js` 与文档；保存格式、配置项与派活路由行为都不变。

### 变更

- **子代 `name` 从「前缀 + 模型短标签」改成 `模型-渠道`**，例如 `deepseek-v4-1-flash-opencode-go2`。列表里那行灰字就是名字，标题是任务描述——所以名字直接给出「哪个模型、走哪条渠道」，不再带 `gather-logs`、`agent-2` 这类前缀。
- **`delegate_task` 不再暴露 `name` 参数**：名字完全由插件决定，调用方即使传了也不会生效。这样也不会出现「前缀太长把模型挤掉」或「前缀与模型混在一起看不清」的问题。
- **长度让位规则**（宿主硬限 1–32 位、小写字母/数字/连字符、字母开头、不得为 `lead`，实测中文/空格/括号都会被拒）：① 模型全名 + 渠道全名 → ② 模型全名 + 渠道末段（`opencode-go2` → `go2`）→ ③ 截短模型名 + 渠道末段。点号、下划线、空格、括号一律归一成连字符。
- **撞名重试**：同名子代会被宿主拒绝（会话恢复、插件重载、重复派同一模型都会撞），名字末尾追加 `-1`、`-2` 重试，最多两次；用尽后把宿主原文抛出来。
- 路由信息完全拿不到时，退回 `agent-<n>`（序号本身已区分，不再追加尾号）。

### 为什么

1.1.0 把模型标签加在名字末尾，但名字前面还留着调用方给的前缀（`title-check-flash`）：真跑起来发现，标题已经说明了这次在干什么，那一行再塞任务名就是重复，模型反而被挤到后半段看不清。名字只留「模型 + 渠道」信息密度最高。

### 验证

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **157** 条断言，`failed: 0`（命名用例重写：全名与渠道刚好 32 位、渠道压成末段、截短模型但保住渠道末段、重试尾号、缺失路由兜底、数字/中文/括号归一、`lead` 保留名；集成用例断言实际发出去的 `name` 等于路由拼出来的名字，且对外 schema 不再有 `name`）
- `python -m unittest discover -s tests/unit` → **7** 个用例 `OK`
- `node tests/unit/public-profile-smoke.mjs` → **8** 条断言，`failed: 0`
- 真实宿主验证宿主对该字段的判据（非 mock）：`probe (x)-1` 被拒，原文 `agent name "probe (x)-1" is invalid; use 1-32 lower-case letters, digits, or hyphens starting with a letter, other than "lead"` —— 这就是「点号/空格/括号归一成连字符 + 32 位让位」的依据。

## 1.1.0（2026-12-10）

**子代理名字里带上模型标签：列表里一眼看得出是哪个模型在干活。** 只改 `lib/policy.js`、`lib/delegation.js` 与文档，保存格式与配置项不变，派活路由行为不变（按语义化版本，新增能力走 minor）。

### 变更

- **子代 `name` 拼成 `<调用方给的名字或 agent-N>-<模型标签>`**，例如 `gather-logs-flash`、`agent-2-opus`。标签从该次子代实际路由的模型 id 推出：优先取档位词（`flash`/`pro`/`opus`/`sol`…），否则退回首段家族名（`glm-4.6` → `glm`），路由未知时为 `inherit`。
- **不传 `name` 时由插件自己发序号**（`agent-1-…`、`agent-2-…`），不与宿主的 `agent-N` 计数混用；自动名被占用时换下一个序号重试（最多两次）。调用方自己给的名字撞名时不重试——换了序号也还是同一个名字，照常把宿主的原文报出来。
- `delegate_task` 的 `name` 参数说明改写：原文那句「省略时默认 agent-1、agent-2」已不成立，现在会追加模型标签、自动名形如 `agent-<n>-<模型>`。
- README 中英「`delegate_task`」一节补一句命名规则；首屏版本条与断言数同步到本版。

### 为什么

子代理列表只显示名字。派给便宜模型的活和主脑自己的活，在列表里长得一模一样——用户看不出「它在干活」，也看不出这次省在哪儿。把模型标签钉进名字是最低成本的可见化：不新增界面、不改路由、不占 token。

### 验证

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **158** 条断言，`failed: 0`（新增 4 条：`modelTag` 的档位词/家族名/未知路由、`childDisplayName` 的追加与去重/序号补位/保留名/非法字符/32 字符上限、`createDelegateTool` 实际发出去的 `name` 带标签且序号自增、自动名撞名重试与调用方给定名撞名不重试）
- `python -m unittest discover -s tests/unit` → **7** 个用例 `OK`
- `node tests/unit/public-profile-smoke.mjs` → **8** 条断言，`failed: 0`
- 真实宿主验证命名的格式约束（在作者本机运行中的 DSH 里直接起子代理，非 mock）：
  - `name: "probe-flash-1"` → 启动成功；
  - `name: "agent-1-flash"`（即本版自动名形状）→ 启动成功；
  - 同一个名字再起一次 → 宿主拒绝并回 `agent name "agent-1-flash" is already used by another subagent you created; choose another name`，这就是本版加「撞名换序号重试」的直接依据。
  - 未做到的：没有在隔离实例里跑一次端到端真实派活来肉眼确认列表显示（需要独立 profile + 真实模型调用）；本版对新名称只依赖上面的格式验证与 fixture 的契约断言。

## 1.0.2（2026-12-09）

**修「派活被拒却看不出原因」：把宿主的真实理由带出来，并认下“填空式”档位写法。** 只改 `lib/policy.js` 与 `lib/delegation.js`，保存格式与配置项不变。

### 修复

- **派活失败不再被通用话术盖住。** 此前任何宿主拒绝都会被替换成 `Delegation was refused. Check model availability and permission in the subagent settings.`，模型和人都误以为是“模型不可用 / 没授权”，于是反复换写法重试。现在错误里直接带出宿主原文（例如 `provider "…" model "…" does not support reasoning effort "medium"`）。
- **推理档位被拒时追加修复指引**：省略 `reasoning_effort` 使用模型默认，或用 `list_subagent_models` 为该模型列出的档位 id。
- **`reasoning_effort` 写成 `default` / `(default)` 时按“未指定”处理。** 模型容易把目录里的 `max (default)` 读成档位名 `default`，而没有任何渠道声明过这个档位，原样转给宿主必然被拒。
- `delegate_task` 的工具描述补一句：档位只能用 `list_subagent_models` 列出的 id，省略即用模型默认。

### 证据（作者本机两个会话的原始日志）

- `reseek-lead-main`：116 次派活中，`medium` **17 次全部失败**、`default` **2 次全部失败**；未传档位 87 次、`low` 7 次、`high` 3 次**全部成功**。失败时的调用形如 `provider=opencode-go3, model=deepseek-v4.1-flash, reasoning_effort=default`。
- `reseek-kb-wiki`：同样规律（`default` 4 次、`medium` 1 次失败，`low`/`high` 成功）。
- 根因在渠道声明：opencode 路由只声明 `off/low/high/max`，没有 `medium`，也没有 `default`。

### 验证

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **154** 条断言，`failed: 0`（新增 2 条：`default`/`(default)` 归一到未指定并按配置默认档回落；档位被拒时错误里保留宿主原文且带 `hint:` 指引）
- `python -m unittest discover -s tests/unit` → **7** 个用例 `OK`
- `node tests/unit/public-profile-smoke.mjs` → **8** 条断言，`failed: 0`

## 1.0.1（2026-12-09）

**修「设置页看起来卡死」：连接刷新后不再要求重新载入页面。** 只改 `client.js` 的设置页响应逻辑与中英文案，保存格式与派活行为不变，已保存配置无需迁移。

### 修复

- **连接刷新不再锁死设置页。** 宿主重启、网络抖动、休眠唤醒后 DSH 会自动重连，设置页此前一遇到连接代次变化就把整页控件变灰，并且再也不恢复，唯一的原因提示还落在页面最底部的保存区（不在吸底条件里），用户从顶部只看到「模型列表一直加载中 + 全都点不了」。现在页面跟着新连接自己恢复，模型目录重新读取，不需要重新载入页面。
- **「连接已更换，请重新加载页面」这条要求取消。** 草稿仍然受保护：连接刷新时若有未保存草稿，页面顶部出现提示条，核对（「读取最新设置并核对草稿」）前不允许保存，避免把旧连接上写的草稿直接写进刷新后的设置。
- **断线与加载中不再混为一谈。** 与后台断开时顶部显示「与后台的连接已断开，正在重新连接…」，模型下拉显示同一句，而不是继续写「正在加载模型列表…」；断线期间编辑区禁用属于预期。
- **模型列表请求加 15 秒超时兜底**：请求挂住会落到「模型列表加载失败 + 重试加载模型」，不再无限转圈。
- 状态提示位置上移：问题类提示（断线、加载失败、只读、草稿待核对）改为页面顶部的粘性提示条，保存区仍保留同一份状态与操作；底部保存区在出现问题提示时也会吸底。

### 验证

- DOM 层验证台（jsdom + React 19 真实渲染本包 `client.js`，以桩服务代替宿主与远端）：**23** 条断言全部通过，覆盖正常打开、连接刷新（无草稿／有草稿／刷新后才打开设置页）、断线未恢复、目录请求挂住、正常保存、草稿冲突、首次加载中与只读配置。修复前同一组断言 **13/23** 通过，其中「刷新后才打开设置页」精确复现本机症状（永远停在「正在加载模型列表」，且没有任何可见原因）。
- `node tests/unit/flash-routing-fixture.mjs ./lib` → **152** 条断言，`failed: 0`
- `python -m unittest discover -s tests/unit` → **7** 个用例 `OK`
- `node tests/unit/public-profile-smoke.mjs` → **8** 条断言，`failed: 0`
- 隔离真实实例（独立 `DSH_HOME`、独立端口，不触碰作者本机日常 profile）：客户端包进入 boot 清单、`settings/describe` 提供 `submodel` 段（共 24 个命名空间）、`session/modelCatalog` 可用；断开再恢复连接后宿主自己重新发起 `settings/describe`——这正是「页面无需重新载入就能恢复」所依赖的前提。

## 1.0.0（2026-12-06）

**首个正式版：设置页改版，先看懂、再动手。** 从这一版起按[语义化版本](https://semver.org/lang/zh-CN/)承诺兼容：1.x 内不会弄坏已保存的配置和既有用法，需要破坏兼容的改动只会出现在 2.0.0。派活行为与 0.4.6 完全一致，这一版只改插件设置页的呈现与引导（`client.js`）；保存、冲突处理与模型目录读取不变。

### 变更

- 页面顶部新增「派活一览」：随编辑实时显示日常任务和棘手问题各自先交给哪个模型、后面还有几个备选、用量提醒处于哪种模式，并逐条列出还缺什么——还没添加性价比模型、有几个已选模型还没在「子代理」里授权（子代理里根本没启用模型选择时单独说明）、有几个已保存的模型当前不可用、有数值填错、草稿待核对。只有模型列表和授权都核对过、且没有缺项时才提示已就绪。
- 模型卡片重排：序号、「模型名 · 渠道」和状态标签（「通常从这里开始」「需另行授权」「当前不可用」）放在同一行，用途备注与推理强度并排；上移/下移改为箭头按钮，移除按钮弱化；每组底部是虚线的「+ 添加…模型」入口，空组会说明该做什么。用键盘移动到首尾或移除一行后，焦点留在原位或移到下一行，不会丢。
- 模型列表的几种状态分开说明：全部加载失败、部分加载失败、确实没有可选模型，都提供「重试加载模型」。列表还没加载完时，已保存的模型显示其模型与渠道 id，已保存的推理强度照原样显示，不再误标为「当前不可用」。旧版备选列表的提示讲清：保存后会被这里的分组顺序替换。
- 用量提醒改为四个带说明的单选卡片（关闭 / 提醒收尾 / 提醒后提示我停止 / 失败后换下一位）；选了非「关闭」的模式才出现「应用于」和该模式实际用到的数值。「失败后换下一位」按实际条件说明：原模型重试用尽、失败前还没产出内容、用量没到提醒值时才改派；填 0 表示只提醒、不换模型。数值超出范围时就地标出允许范围；被隐藏的数值若填错也会露出来，不会暗中挡住保存。
- 保存区：有未保存的修改、正在保存或有结果提示时吸附在页面滚动区底部，「已保存」4 秒后自动收起；状态前带颜色圆点，失败提示文字本身也变色；保存按钮改用宿主主按钮样式。保存时改用页面自己的数值校验：超出范围会提示并把光标移到第一个填错的格子，不再弹浏览器自带气泡。草稿与别处的修改冲突时，提示直接指向「读取最新设置并核对草稿」，不再写容易被理解成刷新页面的「重新加载」。
- 视觉对齐宿主插件详情页：标题降为分区级，颜色、主按钮与焦点框只用宿主主题变量，亮暗主题自动切换；只读时输入区变淡；容器变窄时改为单列。

### 验证

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **152** 条断言，`failed: 0`（新增 7 条：各提醒模式只显示用到的数值、填错的数值不被隐藏、一览的缺项提示与计数、目录未就绪或授权未知时不误报、中英文案键一致、页面引用的文案键都存在）
- `python -m unittest discover -s tests/unit` → **7** 个用例 `OK`
- `node tests/unit/public-profile-smoke.mjs` → **8** 条断言，`failed: 0`
- 独立界面/交互审查一轮（只读代码审查，未实际渲染）：18 条意见采纳 15 条并已修正；未采纳 3 条——秒数输入不了小数（React 对数字输入框做宽松比较，输入「1.」不会被改写，不成立）、放弃草稿加确认或撤销、备注再加写法说明（按钮与示例已足够，不增加复杂度）。
- 打成预览包装进作者本机的桌面 DSH 实际查看，界面正常；派活相关代码与已发布版本逐字节一致，只有设置页和文档不同。

### 发布（2026-12-06）

- npm：[dsh-submodel@1.0.0](https://www.npmjs.com/package/dsh-submodel/v/1.0.0)（MIT；16 个文件，content-sha256 `7808a89c…`），`latest` 指向 1.0.0。
- GitHub Release：[v1.0.0](https://github.com/angel291592/dsh-submodel/releases/tag/v1.0.0)
- 流程：`scripts/release.ps1 1.0.0` 本地打包门禁 → `-ExpectedContentSha256 7808a89c… -Publish` 推审定提交与注解 tag → release 工作流经 npm Trusted Publishing（OIDC）发布，并从 registry 下载复核同一内容摘要后同步 Release；推送触发的 ci 与 release 工作流均成功。
- 发布后本机复核：`npm pack dsh-submodel@1.0.0` 下载的 tarball 经 `scripts/verify-package.mjs` 复核，`pack-content-sha256` 与 tag 注解一致（16 个文件）。作者桌面 DSH 已改为从 npm 安装 1.0.0，安装件与审定候选逐字节一致。

## 0.4.6（2026-12-03）

**门面与分享层再补一版，功能与 0.4.5 完全一致。** 这一版只改 README、包描述与插件详情页文案，插件代码零改动；发版是为了让 npm 页面、DSH 插件市场详情页与社区索引拿到新的定位文案。

### 变更

- README 中英首屏重写：标语改为「杂活省在便宜模型上，判断力一点不省」；新增「哪些活派给谁」三行表、五条价值、用量数据（作者本机一次专家会话分析里低脑力步骤约占六成 token）、可核查信任状与一行安装命令。
- 「它怎么判断该谁干」新增「第二意见」规则：复核本身不是升级理由，只有被复核内容本身够复杂（架构、跨模块契约、不可逆变更）时才点名专家组里的另一个模型。
- 「已知限制」补诚实边界：第二意见是提示词引导、不是强制机制，降低同源盲区但不保证发现所有错误。
- `package.json` description 改为「按能力派活」版本（中英）。
- `docs/plugin-detail.md` 首段补价值说明（中英）。
- 策略正文、代码与测试零改动；仍不含任何 provider/model 名。

### 验证

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **145** 条断言，`failed: 0`
- `python -m unittest discover -s tests/unit` → **7** 个用例 `OK`
- `node tests/unit/public-profile-smoke.mjs` → **8** 条断言，`failed: 0`
- `npm pack --dry-run` 清单与 Git 树一致（16 个文件），无生命周期脚本

### 发布（2026-12-03）

- npm：[dsh-submodel@0.4.6](https://www.npmjs.com/package/dsh-submodel/v/0.4.6)（MIT；16 个文件，content-sha256 `286852905…`）
- GitHub Release：[v0.4.6](https://github.com/angel291592/dsh-submodel/releases/tag/v0.4.6)
- 流程：`scripts/release.ps1 0.4.6` 本地打包门禁 → `-ExpectedContentSha256 286852905… -Publish` 推审定提交与注解 tag → release 工作流经 npm Trusted Publishing（OIDC）发布，并从 registry 下载复核同一内容摘要后同步 Release。
- 发布后本机复核：`npm pack dsh-submodel@0.4.6` 下载的 tarball 汇总 `pack-content-sha256` 与 tag 注解一致（16 个文件）。
- 发布期间修复：本机到 `registry.npmjs.org` 的 IPv6 路由超时，`release.ps1` 的 npm 可用性预检改用 `npm view`（不进包内容，包摘要不变；提交 `5150616`）。

## 0.4.5（2026-12-03）

**强主脑的收尾执行默认下放给执行档。** 依据本机专家会话的用量分析（低脑力步骤约占六成 token，最大头是专家自己逐步读文件/检索，其次才是批量命令），调整 boss 模板与团队自检段的内置正文：判断与裁决留在主脑，成串的取证和收尾执行交给执行档。

### 变更

- boss 模板（`lib/policy.js`）：委派清单加入成串取证（连读多文件/反复检索先打包成一个取证子任务）、提交前校验链（lint、密钥扫描、回归测试、diff 核对）、离线评测跑批、构建、CI、部署或 docker/ssh 操作，长输出留在子代；新增触发信号「预计连续 4 步以上『跑命令→读输出→再检索』的循环，先停下来打包委派」；并明确官方协作指引「review the final diff and run relevant tests」的分工——diff 主脑亲自审，测试由执行子代代跑、主脑核对交回的输出与结论。
- 团队自检段（`lib/team-fit.js`）：串行重定义为「编排与验收由主脑统一负责、不建共享任务板；其中的执行命令（全量验证、真实跑批、构建、部署）仍默认派执行档——串行不等于主脑亲自敲命令」；「共享文件、集成、提交和最终验证由主脑独占」改为「裁决由主脑独占；最终验证的执行默认派执行档，主脑收回结论与关键行后拍板」。
- README 中英同步上述三处行为描述。内置正文不含任何具体 provider/model 名，与路由解耦的约束不变；fixture 不锁提示词正文，常驻断言数不变（145）。

### 验证

- 渲染断言（一次性脚本）：新句全部渲染、`{{executorRoute}}` 插值正常、旧句已移除、模式判定与自检段门控不变 → 20 条 PASS。
- `node tests/unit/flash-routing-fixture.mjs ./lib` → **145 条断言，`failed: 0`**
- `python -m unittest discover -s tests/unit` → **7 个用例 `OK`**
- `node tests/unit/public-profile-smoke.mjs` → **8 条断言，`failed: 0`**
- `node --check lib/policy.js`、`node --check lib/team-fit.js` → 通过
- **未验证**：真实专家会话对新正文的实际遵循度（路由与队形正文约束的是提示词，不保证逐字执行）。

### 发布（2026-12-03）

- npm：[dsh-submodel@0.4.5](https://www.npmjs.com/package/dsh-submodel/v/0.4.5)（MIT；16 个文件，content-sha256 `bef4a046…`）
- GitHub Release：[v0.4.5](https://github.com/angel291592/dsh-submodel/releases/tag/v0.4.5)
- 流程：`scripts/release.ps1 0.4.5` 本地打包门禁 → `-ExpectedContentSha256 bef4a046… -Publish` 推审定提交与注解 tag → release 工作流经 npm Trusted Publishing（OIDC）发布，并从 registry 下载复核同一内容摘要后同步 Release（工作流约 2 分 25 秒，全程成功）。
- 发布后本机复核：`npm pack dsh-submodel@0.4.5` 下载的 tarball 解包汇总 `pack-content-sha256` 与 tag 注解一致（16 个文件）。

## 0.4.4（2026-12-02）

**首次配置完成后多一句 star 邀请。** 功能与 0.4.3 一致，只改配置向导的完成文案。

### 变更

- `configure_submodel` 成功保存后，结果末尾附一行仓库链接与 star 邀请；失败、冲突、拒绝授权与重开等路径都不出现这一行。
- 新增 1 条常驻检查（fixture 144 → 145）：成功路径带链接，重开与失败路径不带。

### 验证

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **145 条断言，`failed: 0`**
- `python -m unittest discover -s tests/unit` → **7 个用例 `OK`**
- `node tests/unit/public-profile-smoke.mjs` → **8 条断言，`failed: 0`**

### 发布（2026-12-02）

- npm：[dsh-submodel@0.4.4](https://www.npmjs.com/package/dsh-submodel/v/0.4.4)（MIT；16 个文件，content-sha256 `fc539b0f…`）
- GitHub Release：[v0.4.4](https://github.com/angel291592/dsh-submodel/releases/tag/v0.4.4)
- 流程：`scripts/release.ps1 0.4.4` 本地打包门禁 → `-ExpectedContentSha256 fc539b0f… -Publish` 推审定提交与注解 tag → release 工作流经 npm Trusted Publishing（OIDC）发布，并从 registry 下载复核同一内容摘要后同步 Release。

## 0.4.3（2026-12-02）

**门面与分享层补齐，功能与 0.4.2 完全一致。** 这一版只改文档、截图与素材，插件代码零改动；发版是为了让
npm 页面与 DSH 插件市场的详情页拿到新的 README、截图和项目链接。

### 文档

- README 中英首屏新增「它适合谁」、目录、CI 与 DSH 生态收录徽章，并补上 Star 与分享入口；
  插图改用仓库相对路径，图片在 GitHub 页面可直接显示。
- `docs/plugin-detail.md` 增加项目主页、更新日志与问题反馈入口，插件详情页可直达仓库与 issue。

### 截图与素材

- 新增设置页截图（两组模型列表、用途备注、默认推理强度）与一次真实派活过程的截图，截图中的模型名已打码。
- 新增 `assets/social-preview.png`（1280×640 社交预览）与 `assets/icon-180.png`（180×180 市场图标）。
  社交预览图需在仓库设置里手动上传后才会生效。

### 验证

- 本次没有代码改动；发布门禁按仓库既有流程执行：三项常驻测试、私密检查、包内容摘要复核。

### 发布（2026-12-02）

- npm：[dsh-submodel@0.4.3](https://www.npmjs.com/package/dsh-submodel/v/0.4.3)（MIT；16 个文件，
  content-sha256 `2b7f89d638dbd55ac45223a35f9f0adf4455fd5c6c142442f680512e9c438232`）
- GitHub Release：[v0.4.3](https://github.com/angel291592/dsh-submodel/releases/tag/v0.4.3)
- 流程：`scripts/release.ps1 0.4.3` 本地打包门禁 → `-ExpectedContentSha256 2b7f89d6… -Publish` 推审定提交与
  注解 tag → release 工作流经 npm Trusted Publishing（OIDC）发布。npm 侧的发布在本次变为**异步处理**
  （日志提示「being processed and may take a few minutes」），registry 实际可取得耗时约 7 分半，
  超过了当时步骤里 10×15 秒的等待窗口，因此工作流在「从 registry 复核同一内容摘要」处失败、
  GitHub Release 同步被跳过。两件事已在传播完成后手动补齐：从 registry 下载 0.4.3 复核
  `pack-content-sha256` 与本地审阅候选一致，并按 CHANGELOG 的 0.4.3 段补建 Release。
  同一轮把 release 工作流的等待窗口放宽到覆盖异步处理（40×20 秒），避免下一次发版重复踩到。

## 0.4.2（2026-11-25）

**设置页模型列表始终标出所属渠道。** 此前只有当不同渠道的模型显示名相同时才追加渠道名；模型名不重复的用户
（例如每个渠道各配一个模型）完全看不到渠道，无法判断某一行属于哪个渠道。本机恰好有同名模型跨渠道，所以看起来
「本机有、别人没有」——插件代码并没有版本差异（0.4.0 与 0.4.1 的 `client.js` 完全相同），差异来自各自的模型目录数据。

### 修复

- 设置页的模型下拉与已选模型行统一显示 `模型名 · 渠道显示名`；渠道显示名缺失时回退渠道 id（`client.js` 的目录投影）。
- 新增 3 条常驻断言（fixture 141 → 144）：模型名不重复时也带渠道、同名模型按渠道区分、渠道名缺失时回退 id；
  用改动前的 `client.js` 跑同一组断言会失败 2 条，确认断言能抓住这个回归。

### 验证

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **144 条断言，failed 0**
- `python -m unittest discover -s tests/unit` → **7 个用例 OK**
- `node tests/unit/public-profile-smoke.mjs` → **8 条断言，failed 0**
- `node --check client.js` → 通过
- **未验证**：真实 Desktop GUI 里的实际渲染（本环境无浏览器控制）。渠道文本由「目录投影函数」的断言覆盖，
  渲染层只使用该函数的 `label` 字段。

### 发布（2026-11-25）

- npm：[dsh-submodel@0.4.2](https://www.npmjs.com/package/dsh-submodel/v/0.4.2)（MIT；registry 清单
  `engines.dsh: >=0.2.2-rc.5`）
- GitHub Release：[v0.4.2](https://github.com/angel291592/dsh-submodel/releases/tag/v0.4.2)
- 流程：`scripts/release.ps1 0.4.2` 本地准备 → `-ExpectedContentSha256 fc2783c2… -Publish` 推送已审阅提交与
  注解 tag → release 工作流在同一内容上经 npm Trusted Publishing（OIDC）发布并同步 Release；工作流全程成功。
- 发布后实测：从 registry 下载 0.4.2 tarball，`scripts/verify-package.mjs` 复核
  `pack-content-sha256:fc2783c240ed115dfd69c23b0523b2dc853d0d898e91011b78fa7f9d642e1b1c`，与本地审阅候选一致
  （16 个文件）；在隔离 DSH `0.2.2-rc.5` profile 安装候选包并启动 Web，插件装载无报错。

## 0.4.1（2026-11-25）

**放开 DSH 版本上限。** `engines.dsh` 由 `>=0.2.2-rc.5 <0.3.0` 改为 `>=0.2.2-rc.5`：最低支持版本不变，
不再限制更高的 DSH 版本。此前 `>=0.3.0` 的宿主会被兼容性检查直接拒绝、插件装不上；现在新版本默认放行
并按兼容安装。最低版本仍保留，因为更早的宿主没有批量 `ctx.tools.execute` 与 0.2.2 的子代理路由语义。

### 适配核对（对照 DSH 0.2.3-alpha.2，2026-11-23 桌面 nightly，当时最新）

- **宿主接口逐项核对，全部存在**：`systemPrompt.section/getSectionOrder`；
  `system-prompt/assemble`（assembly 仍是 `sections/contexts/variables`，上下文仍带
  `agent/scope/session/toolSet`）；`tools.execute` 批量契约（`calls/signal/agent/toolSet` →
  `results/additionalContexts/concluded`）、`tools.register/get/executable/guard`（guard 返回字符串即拒绝）；
  `settings.configure/describe/mutate`（含 `SETTINGS_CONFLICT`）；`sessionProjections.snapshot/onChanged/stateOf`
  （`stateOf` 已标注弃用但仍可用，本包只读一个可选投影，读不到时自动降级）；`agents.get/list`、
  `subagents.namesOf`、`llm.listProviders/listModels/resolveModelInfo`、`userQuestions.ask`、
  `agentTeams.isEnabled`、`agentPresets.composedPreset`；事件 `agent/created`、`agent/disposed`、
  `agent/pre-step`、`tools/change`、`internal/plugin`、`llm/retry(-started)`。
- **设置页（浏览器端）接口仍存在**：`configForms`（表单快照仍是 `{status,value,revision,writable}`，
  `mutate(ops, revision)` 签名不变）、`connection.generation`、`remote` / `remote.session.modelCatalog`、
  `llm/adapters-updated`、`plugins.bundle.config` 插槽、`locale.register`；`window.__ModuleLoader__`
  的 `{inject, apply}` 模块契约与官方模板一致。
- **官方升级指南（v0.2.2-rc.5、v0.2.3-alpha.1）中的破坏性变更不涉及本包**：Node.js 版本要求、
  系统消息消费方累计章节、`list_agents` 结果改为 `{running, limit, agents}`、移除
  `ctx.sessionQuery.inspectSession`，以及 CUA / office / PTC / SDK 等变更；本包不使用这些消费面。
  `systemPrompt.section()` 的语义细化只影响重复段名与作用域覆盖，本包仍使用唯一段名。
- **真实宿主验证**：在隔离 `DSH_HOME` 用 npm 版 `@deepseek-ai/dsh@0.2.3-alpha.2` 的 CLI 安装并启动
  Web 成功（打印 `dsh web:` 地址、无装载报错）；同一宿主上当前发布版 `0.4.0` 也能正常安装。
- **未验证**：0.2.3-alpha.2 桌面 GUI 里的设置页交互与真实派活（需要 GUI 与模型凭据）；`0.3.0` 及以后
  暂时没有可测宿主，按「默认放行、遇宿主接口变化再按实测收紧」处理。
- 发行门禁 `scripts/verify-package.mjs` 同步改为只要求 `>=0.2.2-rc.5`（不再要求上界）。

### 发布（2026-11-25）

- npm：[dsh-submodel@0.4.1](https://www.npmjs.com/package/dsh-submodel/v/0.4.1)（MIT；registry 清单
  `engines.dsh: >=0.2.2-rc.5`）
- GitHub Release：[v0.4.1](https://github.com/angel291592/dsh-submodel/releases/tag/v0.4.1)
- 流程：`scripts/release.ps1 0.4.1` 本地准备（三项门禁 → 按已核对 Git 树打包 → 内容摘要复核）→
  `-ExpectedContentSha256 a5899e… -Publish` 推送已审阅提交与注解 tag → GitHub Actions `release`
  工作流重新打包比对同一摘要后，经 npm Trusted Publishing（OIDC）发布并同步 Release。
- 发布后实测：从 registry 在隔离的 DSH `0.2.3-alpha.2` profile 装上 `0.4.1`，清单与 tag 内容一致。

## 0.4.0（2026-11-24）

- 增加双语设置页。性价比模型和专家模型分别排序，支持逐模型填写用途备注和默认推理强度；主模型可按用途选一个起点。宿主选模授权单独管理。
- `delegate_task` 沿用官方启动回执 `{kind: 'activation', name}`。完成通知和发现、发信、等待、手动停止由宿主负责。
- 启用自动换模型时，当前模型用完宿主重试（默认 5 次）后，符合条件的失败会尝试同组下一位已授权的模型，包括其他渠道。用途备注不影响失败顺序；到组尾停止。用量提醒默认关闭，等待时间以秒显示。
- `engines.dsh` 更新为 `>=0.2.2-rc.5 <0.3.0`。本地准备发行包与公开推送分开，发布流程以核对通过的包内容摘要为准。

## 0.3.0（2026-11-23）

**可选的「团队队形自检」。** 同时启用官方 Agent Teams 与本包后，顶层主代理在每轮实际任务开始前先判断
是否并行、开几个队友、每个用什么模型，并用固定三个行首报给用户。默认关闭，关掉即回滚。

### 新增

- **`teamFit.enabled` 配置字段**（默认 `false`，服从 `enabled` 总开关）：两者同时为 `true` 时注册一次
  系统提示词段 `tool:team-fit`，顺序取官方 `TEAM_POLICY`(600) + 1（=601），排在团队策略段之后。
- **自检正文**（`lib/team-fit.js`）：`teamFitTextFor({ role, preset, presetId, teamEnabled })` 纯函数；
  正文规定三行顺序（`可并行性：` / `串行点：` / `决定：`）、串行时固定「本次串行，不用任务板」、
  并行时写「并行 N 个队友」并在同一行写清工作/负责人/写域/具体模型/验收方法/依赖、任务板字段
  `write_scopes` / `blocked_by`、模型分配复用本包路由、独立审查用全新上下文、共享文件与提交归主代理。
- **中英文 README**：配置字段表、启用方式与回滚方式、验证计数同步；CHANGELOG 记录本版本。

### 适配与门控

- 段正文在**每次组装提示词时**现判：`scope === agent`、`agent.session.header.id === agent.session.id`
  （首轮 `requestHeader()` 可能尚无值；普通用户 fork 只带 `parentSession`，不算子代理）、
  `roleOf(agent)` 为主代理、`agentPresets.composedPreset(agent.ctx)` 等于目标 `preset`（默认 `standard`）。
- 团队状态优先 `ctx.get('agentTeams').isEnabled(agent)`；仅服务缺失或抛错、且本步有 `toolSet` 时，
  才用 `ctx.tools.get('team_task_create', agent, toolSet)`（第三个参数是本步获准集合）回退判断。
- 条件不满足或查询异常一律返回空串（宿主省略整段）；提示词组装与重试**无写入副作用**，不注册工具、
  不装 guard。团队关闭、非目标预设、子代理、服务异常时都不显示。

### 兼容性

- `teamFit` 默认 `false`，不开启时行为与 0.2.0 完全一致；`engines.dsh` 与 peer 依赖范围不变。
- 团队队形自检依赖官方 Agent Teams 服务；未启用时该段自动隐藏。
- 回滚：把 `teamFit.enabled` 设为 `false` 并重启 profile（不必卸载插件）。

### 验证（2026-11-23 实测，均从当前开源工作树加载）

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **126 条断言，failed 0**（改前 104，新增 22：
  正文纯函数 4 条 + 入口/门控 18 条；含首轮主代理、团队开关动态切换、子代理、普通用户 fork、
  其他预设、服务缺失/抛错、工具已注册但本步未获准、默认关闭回滚）。
- `python -m unittest discover -s tests/unit` → **7 个用例 OK**（发布件形态守卫纳入 `team-fit.js`）。
- `node tests/unit/public-profile-smoke.mjs` → **8 条断言，failed 0**（改前 7，新增默认关闭 1 条）。
- `npm pack` 清单包含 `lib/team-fit.js`。
- **未验证**：真实 GUI 首轮对话的实际回复/任务板/队友数（需重启后的新会话验收）；本包在真实宿主上的
  装载（参考实现已在 DSH `0.2.2-rc.5` 桌面会话中出现过自检正文，本移植的宿主 API 契约按官方源码核对）。

### 发布（2026-11-23）

- npm：[dsh-submodel@0.3.0](https://www.npmjs.com/package/dsh-submodel/v/0.3.0)（MIT）
- GitHub Release：[v0.3.0](https://github.com/angel291592/dsh-submodel/releases/tag/v0.3.0)
- 流程：`scripts/release.ps1 0.3.0`（门禁 → 版本提交 → tag → push）→ GitHub Actions `release` 工作流
  （npm Trusted Publishing/OIDC，20 秒内成功）；从 registry 安装实测 `import('dsh-submodel')` 正常、
  发布包内含 `lib/team-fit.js`。

## 0.2.0（2026-11-11）

**通用自动配置 + DSH 0.2.2 适配收口。** 模式判定由「模型名后缀」改为「路由」，新增 `configure_submodel`
首次配置向导与 `economyRoutes`，修复冷恢复子代策略失效，并补齐英文 README / CI / hero。

### 新增

- **`configure_submodel` 配置向导**：顶层主代理、`autoConfigure` 为 `true` 且 `executor` 未配置时可见；
  弹 3 个问题（执行路由 / 专家路由 / 是否同时写宿主授权表），经官方 `configEditor` **先写宿主授权**
  （`subagent-model-selection-settings` 的 `enabled` + `allowedModels`）、再写插件配置
  （`executor` / `experts` / `economyRoutes`）；无 GUI 客户端或所需服务缺失时降级返回手动 YAML，不写任何配置。
- **`economyRoutes` 配置字段**（默认 `[]`，每项 `{provider?, model}`）：显式声明哪些路由算便宜路由，
  有多条便宜路由时不再依赖模型命名约定。
- **`autoConfigure` 配置字段**（默认 `true`）：关闭后不注册 `configure_submodel`，完全手动配置。
- **文档与发布资产**：`README.en.md`（英文对应版）、`assets/hero.svg`（纯图形，不含任何渠道/模型名）、
  `.github/workflows/ci.yml`（push / PR 跑 fixture + smoke + Python 测试）；README 重写为
  hero 首屏 + 两步配置（宿主授权 / 插件配置）+ 路由规则 + 兼容性 + 故障排查。
- **发布自动化**：`.github/workflows/release.yml` 通过 npm Trusted Publishing（OIDC）自动发布，
  `scripts/release.ps1` 提供本机一键发版（门禁 → 版本 → tag → push → 验证），
  本机与仓库均不保存 npm 令牌。

### 修复

- **`roleOf` 改读 `session.header`**（`origin` / `delegationDepth`，回退 `options.subagentDepth`）：
  修复冷恢复（cold resume）的子代会话没有 `subagentDepth`、被误判为顶层主代理，导致「子代策略与
  子代硬边界整段失效」的问题。
- 三处模式判定来源（提示词装配 / 执行期 / 原生 `subagent` guard）统一改用路由判定，
  避免同一请求在提示词与执行期被判成不同模式。

### 变更

- **模式判定不再只认「模型名以 flash 结尾」**：本次请求路由等于配置的 `executor` 路由，或命中
  `economyRoutes` → `economize`（Flash）模式；`economyRoutes` 为空时保留 flash 后缀 legacy 兼容。
- **`delegate_task` 语义与文案**：统一为「启动后立即返回子会话 id，完成时由运行时通知」，删除
  「前台调用直接返回结果」的过期措辞；轮询纪律改用官方 `list_agents` / `send_message` /
  `interrupt_agent`。
- **fail-fast 文案**：`executor` 未配置时追加「可调用 `configure_submodel` 自动配置或按 README 两步配置」；
  嵌套调用错误含 `is not allowed for this Session` 时追加宿主授权修复提示。

### 兼容性

- `engines.dsh` 不变：`>=0.2.2-rc.1 <0.3.0`；`0.2.1` 及更早不兼容（没有批量 `ctx.tools.execute`
  与 0.2.2 的子代理路由语义）。
- `peerDependencies` 不变：`@deepseek-ai/schemastery` `>=3.18.4 <4.0.0`。

### 验证

<!-- 验证计数：fixture / Python / smoke 三处数字集中在下面三条；实测有出入时只改这三处。 -->

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **104 条断言，failed 0**
  （新增覆盖：`modeForRoute` 6 条、`roleOf` 新判据 7 条、装配路由 4 条、正文/工具描述语义 4 条、setup 17 条）。
- `python -m unittest discover -s tests/unit` → **7 个用例 OK**。
- `node tests/unit/public-profile-smoke.mjs` → **7 条断言，failed 0**（新增「未配置时注册向导」「已配置时不注册」两条）。
- 隔离 profile 真机装载（DSH `0.2.2-rc.1`）：打包件安装成功，`--dump-config` 含 `- id: submodel`。
- 隔离 profile（DSH `0.2.2-rc.1` + 本地 mock LLM，不联网不花钱）：退出码 0、stderr 无 `failed to import`、
  日志含「自动策略已启用」与「executor 未配置…configure_submodel」；执行前后 desktop 生产插件与
  `cordis.patch.yml` 共 8 个文件 SHA256 与基线完全一致。
- GUI 端到端（`configure_submodel` 弹卡与两处写入、`delegate_task` 派工、主模型切到执行路由进入
  economize 模式）：**未验证**（需用户在新会话里验收）。

## 0.1.1（2026-11-10）

**兼容 DSH 0.2.2-rc.1 的破坏性变更。必须升级：0.2.1 及更早版本与 0.1.0 互相不兼容。**

### 修复

- **`delegate_task` 迁移到 0.2.2 的批量执行 API**：`ctx.tools.execute(input)` 现在只接受
  `{calls:[{id,name,arguments}], signal, agent?, toolSet?, log?, maxParallelToolCalls?}`，
  返回 `{results:[{callId,result}], additionalContexts, concluded}`。0.1.0 传的是旧的单次
  `execute({callId, rootCallId, name, arguments, agent, parent, signal})`，在 0.2.2 上会让
  `delegate_task` **100% 失败**（模型只能看到 `Error: Tool batch execution failed`，根因被批量层吞掉）。
- `arguments` 改传 **JSON 文本**（0.2.2 的批量实现会 `JSON.parse`）；结果按 `callId` 从
  `results` 里取；`additionalContexts` / `concludesTurn` 从**子调用的 result**（不是 batch 级）读取。
- 批量调度器抛错时把 `cause` 链写进错误消息（避免只剩通用文案，便于诊断）。
- 嵌套调用不再伪造 `parent` / `rootCallId`（0.2.2 批量 API 已无该通道）；`toolSet` 在存在时
  透传给同一步的准入集合（agent 必须是本步 resolve 时的同一对象，否则 `toolSet.view()` 返回空）。

### 兼容性

- `engines.dsh`: `>=0.2.2-rc.1 <0.3.0`（0.2.1 没有批量 API，无法兼容）。
- `peerDependencies`: `@deepseek-ai/schemastery` `>=3.18.4 <4.0.0`（0.2.2 内置 3.19.0，旧范围 `~3.18.4` 会排除它）。

### 验证

- `node tests/unit/flash-routing-fixture.mjs ./lib` → **73 条断言，failed 0**
  （新增：批量形状、arguments 为 JSON 文本、按 callId 取结果、toolSet 透传、cause 链诊断）。
- `python -m unittest discover -s tests/unit` → **7 个用例 OK**。
- 未做真实 DSH 0.2.2 宿主内的 `delegate_task` 端到端（需要重启后的桌面会话）；fixture 里的
  `ctx.tools.execute` 是行为等价的假实现。

## 0.1.0（2026-10-30）

首个公开版本：官方 subagent 的默认策略包——装上一次配好「什么时候自己干、什么时候派出去、派给谁」。

### 新增

- **Flash 主脑策略**：默认自己干；普通子任务用 `delegate_task`（不传 provider/model，子代继承当前路由）；
  只有"问题本身够复杂"或"超出执行上限"时才升级，升级时从配置的专家路由里点名。
- **强主脑策略**：理解/判断/关键写作自己做；可验证的执行块默认派给配置的执行路由。
- **`delegate_task` 统一委派入口**：参数与原生 `subagent` 相同，经 `ctx.tools.execute` 转发真正的原生调用，
  宿主的 allowlist / 预检 / 权限照旧生效；`provider` 与 `model` 必须成对传。
- **子代硬边界**：`delegate_task` / `subagent` / `subagent_fork` / `workflow` / `spawn_teammate` 对子代不可用；
  非 Flash 顶层用原生 `subagent` 却缺完整 provider/model 时拒绝并指向 `delegate_task`。
- **正文模板化**：内置模板不含任何具体渠道/模型名；执行路由与专家路由只经
  `{{executorRoute}}` / `{{expertRoutes}}` 占位符注入；`texts.*` 可整段覆盖且替换后不再插值。
- **fail-fast 日志**（只记日志、绝不抛）：`executor` 未配置 → `error`；无 `agentPresets` 服务 → `warn`；
  原生 `subagent` 无选模参数 → `warn`；未启用官方模型选择 → `info`。

### 移除（相对作者自建插件）

- 4 个控制工具（官方 `@deepseek-ai/dsh-tool-subagent-control` 已提供 `send_message` / `interrupt_agent` / `list_agents`，
  重复注册会冲突）。
- watchdog（预算护栏 / 催收 / 故障改派）——v0.2 候选。
- 旧入口的静态正文模式与 `text` 配置字段。
- 私有兜底硬编码与全部私有路由名。

### 发布前审查修复（2026-10-30）

- `agent/created` 安装路径补 try/catch：cordis 的事件发射不等待、也不捕获监听器返回的 Promise，
  安装失败会变成 unhandled rejection（纯 Node CLI 下默认终止进程）；现在只记 `error` 日志，
  与 `reconcile` / `agent/pre-step` 两条通道一致。
- Python 驱动测试加固：找不到 Node 时**失败**而不是整体 skip（避免"一条断言都没跑也算 OK"）；
  `policy.js` 零 import 检查覆盖 `from …` 与动态 `import()` 形态。
- 兼容性声明按实测写明 DSH `0.2.1-rc.5`（`engines.dsh` 范围不变）。

### 验证（2026-10-30 实测，V0–V7）

| 编号 | 结果 |
|---|---|
| V0 | 生产插件未被改动：`desktop` profile 的自建路由插件 `lib/*.js`（6 个）+ `cordis.patch.yml` + `package.json` 哈希与执行前基线逐一相同 |
| V1 | `node tests/unit/flash-routing-fixture.mjs ./lib` → **71 条断言，failed 0** |
| V2 | `python -m unittest discover -s tests/unit` → **7 个用例 OK** |
| V3 | 隔离 profile（`probe-pub`，由 `web` 模板复制，DSH `0.2.1-rc.5`）：打包件安装成功；`--dump-config` 含 `# == dsh-submodel`；`--port 51978` 启动成功且 stderr 为空（对照实验：故意报错的插件会打 `failed to import`，证明加载失败可见）；验证后 profile 已删除 |
| V4 | `node tests/unit/public-profile-smoke.mjs` → **5 条断言，failed 0**（四类 fail-fast 日志文案逐字断言） |
| V5 | `lib/` grep 私有路由名与禁止工具名 → **0 命中** |
| V6 | `npm pack --dry-run` → **7 个文件**（lib×3、cordis.patch.yml、README、LICENSE、package.json），无 `reference/`、`tests/`、`.bak-*` |
| V7 | 发布后验证：npm 0.1.0 公开可装；隔离 profile 从 registry 安装成功；GitHub 仓库公开（12 文件、7 topic）；dshbase issue #221 |

### 发布（2026-10-31）

- npm：[dsh-submodel@0.1.0](https://www.npmjs.com/package/dsh-submodel)（MIT）
- GitHub：[angel291592/dsh-submodel](https://github.com/angel291592/dsh-submodel)（topic：dsh-plugin、dsh-plugins、deepseek-harness、deepseek-harness-plugin、subagent、delegation、model-routing）
- dshbase 收录：[issue #221](https://github.com/ylwl1997/dshbase/issues/221)
- 安装验证：隔离 profile（web 模板复制）从 npm 安装 → `dump-config` 含 `# == dsh-submodel` → 启动无插件报错
