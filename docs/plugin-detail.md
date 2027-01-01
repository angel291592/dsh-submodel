# submodel自动选模型派活 · Submodel auto-routing

**给 DeepSeek Harness（DSH）的子代理自动选模型的多模型路由插件：把日常、可核对的工作交给性价比模型，把架构判断、关键审核和终稿留给专家模型，帮助降低高价模型的用量。** 主模型会按你设置的分组、顺序和用途备注挑人，保存后对新会话生效；实际能省多少取决于用量、单价和分工，[项目主页](https://github.com/angel291592/dsh-submodel)附有标明假设的算例，不是实测承诺。还可配置降级链：模型重试用尽后遇到符合条件的失败，可以尝试同组下一位备用模型，帮助长程任务不中断。本项目将根据公开测评及作者安九的工程经验，在设置页底部提供模型选型参考，仅供参考，您个人的体验才是唯一标准；`dsh-submodel` 只管派给子代理的工作，不读取套餐余额或重置时间，换渠道可能产生费用。

**Multi-model routing for DeepSeek Harness (DSH) subagents: send routine, checkable work to cost-effective models and keep architecture calls, key reviews, and final drafts with expert models to help reduce costly-model usage.** The main model picks from your grouped models in order and reads your notes; saved changes apply to new conversations. Actual savings depend on usage, pricing, and how work is split; the [project page](https://github.com/angel291592/dsh-submodel) includes a clearly labeled hypothetical example, not a measured promise. You can also configure a fallback chain: after a model exhausts its retries on an eligible failure, a backup model in the same group may take over to help long tasks keep going. A model reference at the bottom of the settings page, drawn from public evaluations and the engineering experience of author Anjiu, is for reference only — your own experience is the final judge. `dsh-submodel` only routes delegated subagent work; it does not read plan balances or reset times, and a different provider may charge.

- **可配置降级链 · Configurable fallback chain**：模型重试用尽后遇到符合条件的失败，会自动切换同组备用模型，帮助长程任务不中断。实际能省多少取决于用量、单价与分工，详见项目主页的说明。

  After a model exhausts its retries on an eligible failure, the task automatically moves to a backup model in the same group to help long tasks keep going. Savings depend on usage, pricing, and how work is split.

- **多套餐接力 · Subscription failover**：同一模型的不同渠道，可以排在同一组。遇到符合条件的限流等失败时，可尝试下一位。5 小时限额只是使用场景，插件不读套餐额度或重置时间。

  Order the same model across providers in one group. Eligible failures such as rate limits can move to the next entry. A 5-hour quota is a use case, not a timer or balance the plugin tracks.
- **智能体团队队形自动管理 · Automated agent team formation**：安装并启用后自动开启官方智能体团队，任务开场显示「队形自检：Submodel评估团队协作方法中」。设置页的「自动开启智能体团队」默认勾选，与宿主团队默认开关双向同步，只影响之后新建的顶层会话，已有或恢复的会话保持原选择。旧版宿主没有对应能力时自动跳过。说明文案「推荐打开，主脑会根据任务判断是否需要分配团队以及如何分配，会为95%以上的任务降低token消耗和减少幻觉」是推荐文案，不是实测承诺；模型是否照做取决于任务、模型与配置。

  When installed and enabled, this also turns on the official Agent Teams default and opens each new task with `队形自检：Submodel评估团队协作方法中`. The new **Automatically enable Agent Teams** settings switch is checked by default and stays in sync with the host's Agent Teams default; it affects only newly created top-level conversations, while existing or resumed conversations keep their own choice. Older hosts without the matching capabilities skip this quietly. The explanation “recommended on; the lead agent decides whether to assign a team and how, reducing token use and hallucinations for over 95% of tasks” is recommendation copy, not a measured promise; compliance varies by task, model and configuration.

- **按特长派活 · Model specialization**：给你认可的模型写上「前端界面」「后端逻辑」「报告写作」等备注，供主模型按任务选择，不是强制绑定。

  Notes such as “frontend UI,” “backend logic,” or “report writing” guide the main model's choices; they are not fixed rules.
- **日常任务降本 · Lower-cost routine work**：测试、检索和资料整理可交给性价比模型；复杂判断和终稿由主模型把关，必要时请专家协助。实际省多少取决于用量、单价和套餐。

  Send tests, searches, and source organization to cost-effective models. Keep complex decisions and final drafts with the main model, with expert help when needed. Savings depend on usage, pricing, and plans.
- **本地省钱估算 · Local savings estimate**：设置页提供纯本地的假设算例，填入工作占比、两边单价之比和额外开销系数 k，即可按假设基数 100 元试算新费用与节省比例；不联网，不读取账单、价格或凭据，输入不保存（刷新后回到默认值），结果不是实测，也不是节省承诺。

  The settings page includes a purely local hypothetical calculator: enter the share of work, the price ratio and the extra overhead factor k to estimate the new cost and savings against a hypothetical base of 100 cost units. It makes no network requests, does not read bills, prices or credentials, saves no inputs (a refresh returns them to their defaults), and its result is not a measurement or a promise of savings.

**三步用起来 · Get started in three steps**

1. 先在 DSH 接好模型渠道；插件不添加渠道或密钥。 · Connect your model providers in DSH first; the plugin does not add providers or keys.
2. 打开「插件 → submodel自动选模型派活」，设置性价比模型与专家模型并保存；保存即授权，新会话生效。 · Open **Plugins → Submodel auto-routing**, set your cost-effective and expert models, and save. Saving authorizes them for new conversations.
3. 新开会话发出一个子任务，在子代理执行详情查看实际完成它的模型与返回结果。 · Start a new conversation, send one subagent task, and open its run details to see which model did the work and what it returned.

用法与示例（中文） · Worked examples (Chinese): [把日常活交给性价比模型](https://github.com/angel291592/dsh-submodel/discussions/9) · [限流或超时后换到同组备用模型](https://github.com/angel291592/dsh-submodel/discussions/8)

项目主页、安装说明与更新日志 · Project home, install guide and changelog: [github.com/angel291592/dsh-submodel](https://github.com/angel291592/dsh-submodel)
