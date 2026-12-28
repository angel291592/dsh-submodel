# submodel自动选模型派活 · Submodel auto-routing

**让模型安排不同的子模型干活，发挥各种模型的特长，帮助降低 70% 以上的高价模型损耗。** 把 DeepSeek 设为性价比模型负责日常执行，Claude 或 GPT 设为专家负责规划与审核（可为每个模型设置用途），让项目质量接近 Claude，成本接近 DeepSeek；还可配置降级链：模型重试用尽后遇到符合条件的失败，会自动切换同组备用模型，帮助长程任务不中断。本项目将根据网络测评及作者安九的工程经验，在设置页面底部推荐各种任务的适合模型，仅供参考，您个人的体验才是唯一标准。主模型会按你设置的分组、顺序和用途备注挑人，保存后对新会话生效；`dsh-submodel` 是 DeepSeek Harness（DSH）的多模型路由插件，只管派给子代理的工作，换渠道可能产生费用。

**Let the main model assign work to different submodels, play to their strengths, and help cut costly-model usage by 70% or more.** Use a cost-effective model such as DeepSeek for everyday execution and set Claude or GPT as experts for planning and review (each model can carry its own use note), aiming for quality close to Claude at a cost close to DeepSeek. You can also configure a fallback chain: after a model exhausts its retries on an eligible failure, the task automatically moves to a backup model in the same group to help long tasks keep going. Based on public evaluations and the engineering experience of author Anjiu, the plugin recommends suitable models for different tasks at the bottom of the settings page for reference only — your own experience is the final judge. The main model picks from your grouped models in order and reads your notes; saved changes apply to new conversations. `dsh-submodel` is a multi-model routing plugin for delegated work in DeepSeek Harness (DSH); a different provider may charge.

- **可配置降级链 · Configurable fallback chain**：模型重试用尽后遇到符合条件的失败，会自动切换同组备用模型，帮助长程任务不中断。实际能省多少取决于用量、单价与分工，详见项目主页的说明。

  After a model exhausts its retries on an eligible failure, the task automatically moves to a backup model in the same group to help long tasks keep going. Savings depend on usage, pricing, and how work is split.

- **多套餐接力 · Subscription failover**：同一模型的不同渠道，可以排在同一组。遇到符合条件的限流等失败时，可尝试下一位。5 小时限额只是使用场景，插件不读套餐额度或重置时间。

  Order the same model across providers in one group. Eligible failures such as rate limits can move to the next entry. A 5-hour quota is a use case, not a timer or balance the plugin tracks.
- **按特长派活 · Model specialization**：给你认可的模型写上「前端界面」「后端逻辑」「报告写作」等备注，供主模型按任务选择，不是强制绑定。

  Notes such as “frontend UI,” “backend logic,” or “report writing” guide the main model's choices; they are not fixed rules.
- **日常任务降本 · Lower-cost routine work**：测试、检索和资料整理可交给性价比模型；复杂判断和终稿由主模型把关，必要时请专家协助。实际省多少取决于用量、单价和套餐。

  Send tests, searches, and source organization to cost-effective models. Keep complex decisions and final drafts with the main model, with expert help when needed. Savings depend on usage, pricing, and plans.

**三步用起来 · Get started in three steps**

1. 先在 DSH 接好模型渠道；插件不添加渠道或密钥。 · Connect your model providers in DSH first; the plugin does not add providers or keys.
2. 打开「插件 → submodel自动选模型派活」，设置性价比模型与专家模型并保存；保存即授权，新会话生效。 · Open **Plugins → Submodel auto-routing**, set your cost-effective and expert models, and save. Saving authorizes them for new conversations.
3. 新开会话发出一个子任务，在子代理执行详情查看实际完成它的模型与返回结果。 · Start a new conversation, send one subagent task, and open its run details to see which model did the work and what it returned.

项目主页、安装说明与更新日志 · Project home, install guide and changelog: [github.com/angel291592/dsh-submodel](https://github.com/angel291592/dsh-submodel)
