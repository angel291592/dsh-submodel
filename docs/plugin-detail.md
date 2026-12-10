# 派活模型设置 · Subagent model settings

给 DSH 官方 subagent 加一层按能力派活：有客观对错的执行块（跑测试、构建、CI、批量取证、整理）下放到便宜的执行档，架构级判断与复杂逻辑升级给专家组；每个模型可写一句用途备注，主脑按特长点名。策略正文不含任何渠道或模型名。

Capability-based routing for the official subagent: objectively checkable execution (tests, builds, CI, batch evidence gathering, tidying) goes to the cheap executor route, while architecture-level judgment escalates to the expert group. Each model can carry a one-line note so the main model picks by strength. The policy text carries no provider or model names.

---

分别给性价比模型和专家模型排序，写下什么任务适合用它。列表会标出每个模型所属渠道，同一个模型来自不同渠道也能分清。主模型可按用途选择起点，自动换模型时只向组内下一位尝试。选中的模型会自动加入「子代理」允许列表；派活只认这里配置的模型。

Order the cost-effective and expert models, and write a short purpose for each. The list shows each model's channel, so the same model served by different channels stays distinct. The main model can pick a starting point; automatic switching moves to the next model in that group. Selected models are added to the Subagent allowlist automatically; delegation only uses the models configured here.

---

项目主页、更新日志与问题反馈：[github.com/angel291592/dsh-submodel](https://github.com/angel291592/dsh-submodel)

Project home, changelog and issue tracker: [github.com/angel291592/dsh-submodel](https://github.com/angel291592/dsh-submodel)
