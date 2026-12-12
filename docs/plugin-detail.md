# 派活模型设置 · Subagent model settings

**给多个套餐排好备选，给不同任务挑对模型。** `dsh-submodel` 是 DeepSeek Harness（DSH）的多渠道、多模型路由插件，只管派给子代理的工作。

**Give your plans a backup and pick the right model for each job.** `dsh-submodel` is a multi-provider, multi-model routing plugin for delegated work in DeepSeek Harness (DSH).

- **多套餐接力 · Subscription failover**：同一模型的不同渠道，可以排在同一组。遇到符合条件的限流等失败时，可尝试下一位。5 小时限额只是使用场景，插件不读套餐额度或重置时间。

  Order the same model across providers in one group. Eligible failures such as rate limits can move to the next entry. A 5-hour quota is a use case, not a timer or balance the plugin tracks.
- **按特长派活 · Model specialization**：给你认可的模型写上「前端界面」「后端逻辑」「报告写作」等备注，供主模型按任务选择，不是强制绑定。

  Notes such as “frontend UI,” “backend logic,” or “report writing” guide the main model's choices; they are not fixed rules.
- **日常任务降本 · Lower-cost routine work**：测试、检索和资料整理可交给性价比模型；复杂判断和终稿由主模型把关，必要时请专家协助。实际省多少取决于用量、单价和套餐。

  Send tests, searches, and source organization to cost-effective models. Keep complex decisions and final drafts with the main model, with expert help when needed. Savings depend on usage, pricing, and plans.

项目主页、安装说明与更新日志 · Project home, install guide and changelog: [github.com/angel291592/dsh-submodel](https://github.com/angel291592/dsh-submodel)
