# dsh-submodel

**Multi-model routing for DeepSeek Harness (DSH) subagents: send routine, checkable work to cost-effective models and keep architecture calls, key reviews, and final drafts with expert models to help reduce costly-model usage.**

Describe what each model does well, from frontend and backend work to research and writing, so they can play to their strengths in one workflow: start routine execution with a cost-effective model, keep planning and review with your expert group, and reserve expensive models for judgment and final checks. You can also configure a fallback chain: after the current model exhausts its retries on an eligible failure, the task automatically moves to a backup model in the same group to help long tasks keep going. Actual savings depend on usage, pricing, and how work is split; the project also draws on public evaluations and the engineering experience of author Anjiu to offer a model reference at the bottom of the settings page — for reference only; your own experience is the final judge.

If you already pay for several AI subscriptions or API plans, you don't have to pick a model by hand for every task. `dsh-submodel` helps DSH choose models for delegated work: order your preferred channels and backups, then describe what each model does well, from frontend and backend work to research and writing. Actual savings depend on usage, pricing, and how work is split.

**How much could it save?** Not a fixed discount: it depends on how much work you can hand off, both models' actual prices, and extra request overhead. [See a hypothetical example](#who-it-is-for), then plug in your own bill.

| What you need | How to set it up |
|---|---|
| **A configurable fallback chain and subscription failover**: a model fails after retries, or one plan hits its 5-hour usage limit | Put the same model from different providers, or different models that can stand in for each other, in the same group. Turn on **Switch models after failure** so eligible rate-limit, timeout, or service errors move to the next entry after retries run out, helping long tasks keep going—see [eligible failures](#usage-reminders-and-automatic-switching). The plugin does not read plan balances or reset times, or switch on a timer. |
| **A specialist for each job**: different models for frontend and backend | Label model A “frontend UI and interaction” and model B “backend logic and architecture.” For office work, use notes such as “organize sources” and “final report writing.” The main model uses your notes as guidance, not as hard rules. |
| **Lower costs without handing off the hard calls** | Send checkable work like tests, searches, and data extraction to cost-effective models. Keep architecture, key code, and final writing with the main model, and ask a different expert for a second opinion when it matters. |

[中文](README.md) | **English**

One-line install: `dsh plugin --profile <your-profile> add dsh-submodel`

![dsh-submodel: pick DSH subagent models by strength and try the next provider or model in the group on eligible failures](https://raw.githubusercontent.com/angel291592/dsh-submodel/main/assets/hero.svg)

[![npm version](https://img.shields.io/npm/v/dsh-submodel.svg)](https://www.npmjs.com/package/dsh-submodel)
[![npm downloads](https://img.shields.io/npm/dm/dsh-submodel.svg)](https://www.npmjs.com/package/dsh-submodel)
[![license](https://img.shields.io/npm/l/dsh-submodel.svg)](https://github.com/angel291592/dsh-submodel/blob/main/LICENSE)
[![DSH >=0.2.2-rc.5](https://img.shields.io/badge/DSH-0.2.2--rc.5%20or%20later-4d6bfe.svg)](https://github.com/angel291592/dsh-submodel)
[![ci](https://github.com/angel291592/dsh-submodel/actions/workflows/ci.yml/badge.svg)](https://github.com/angel291592/dsh-submodel/actions/workflows/ci.yml)
[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com/p/angel291592/dsh-submodel/)

**1.6.0** · Installs now enable official Agent Teams by default, and each new task opens with `队形自检：Submodel评估团队协作方法中`; a new **Automatically enable Agent Teams** settings switch stays in sync with the host's Agent Teams switch · [full changelog](CHANGELOG.md)

## Who it is for

- **You use multiple AI plans** and want to make better use of the plans you already have, with an ordered backup when a preferred route is temporarily unavailable. This is a **fallback chain for delegated tasks**, not a quota manager or a general-purpose API gateway. It doesn't switch the main conversation's model.
- **You want different models for different jobs.** You know which models you prefer for frontend, backend, architecture, analysis, or writing and want to combine those strengths. A cost-effective group alone is enough if you only want to delegate checkable work.

**How much could it save?** Compared with doing everything on an expensive model, savings depend on how much work you can move, relative prices, and additional requests. Here is a **hypothetical pay-as-you-go example, not a measured result**: start with a $100 bill; move the work that used to cost $90 to a model charging one tenth as much at the same billable usage. That portion costs $9, for a total of $19, or 81% less. This excludes fixed subscription fees and extra delegation or retry costs. Check your actual bill. To try your own assumptions, use the settings page's **Local savings estimate**: it calculates locally, makes no network requests, does not read your bill, prices or credentials, and its result is also only a hypothetical example.

<details>
<summary>Contents</summary>

- [Who it is for](#who-it-is-for)
- [Install](#install)
- [Configuration (selecting a model authorizes it)](#configuration-selecting-a-model-authorizes-it)
- [Usage reminders and automatic switching](#usage-reminders-and-automatic-switching)
- [How it decides who does what (route-based since 0.2.0)](#how-it-decides-who-does-what-route-based-since-020)
- [Automated agent team formation (0.3.0+, on by default)](#automated-agent-team-formation-030-on-by-default)
- [Relationship to the official plugins](#relationship-to-the-official-plugins)
- [Compatibility](#compatibility)
- [Troubleshooting](#troubleshooting)
- [Known limitations](#known-limitations)
- [Rollback](#rollback)
- [Development and verification](#development-and-verification)
- [Contributing](#contributing)
- [Releasing (maintainers)](#releasing-maintainers)

</details>

## Install

```bash
dsh plugin --profile <your-profile> add dsh-submodel   # 1. install
dsh --profile <your-profile>                           # 2. start (restart the profile after adding)
# 3. Open Plugins → Submodel auto-routing. Set up your providers in DSH first.
```

After installing, get started in three steps:

1. **Connect your model providers in DSH first.** The plugin routes subagent work; it does not add providers or API keys for you.
2. **Choose models under Plugins → Submodel auto-routing.** Add your preferred models and backups to **Cost-effective models** or **Expert models**, order them, and add purpose notes. To let a backup take over after a failure, go to **Usage reminders → Switch models after failure**, select the group and set **Maximum number of model switches** above 0. Saving authorizes the selected models; **start a new conversation for the settings to take effect**.
3. **Start a new conversation and send one subagent task.** For example, ask it to turn a set of sources into a table, then open the subagent run details to see which model actually completed the work and what it returned.

**First-run checklist (no model calls, no cost):**

- [ ] Connect at least one working model provider in DSH.
- [ ] Choose your cost-effective and expert models under **Plugins → Submodel auto-routing** and save.
- [ ] Check **At a glance** at the top of the page: if it reports no cost-effective model yet, models that still need authorization, or saved models currently unavailable, follow the hints to add or remove them until it shows ready.
- [ ] Try the **Local savings estimate** at the bottom of the page with your estimated share of work, price ratio and extra overhead factor k. It runs entirely on this machine: no network requests, no reading of your bill, prices or credentials, and inputs are not saved (a refresh returns them to the default 30/10/1). Every result is hypothetical — not a measurement and not a promise of savings.
- [ ] Once all of the above is ready, start a new conversation and send your first subagent task — this is when models are actually called and costs may apply.

> Want two worked examples? Read [putting routine work on a cost-effective model](https://github.com/angel291592/dsh-submodel/discussions/9) and [moving to the next backup model after a rate limit or timeout](https://github.com/angel291592/dsh-submodel/discussions/8) (both in Chinese on GitHub Discussions).

![Real interface demo from an isolated example environment: choose models in settings, send a subtask in a new conversation, then see the model that actually ran it in the subagent panel. Model, provider and workspace names are placeholders.](https://raw.githubusercontent.com/angel291592/dsh-submodel/main/assets/screenshot-result.png)

> If it saves you tokens on routine work, a star on the repository is the most direct way to help others find it.
> You can also share your routing setup in [Discussions](https://github.com/angel291592/dsh-submodel/discussions).

## Configuration (selecting a model authorizes it)

The models you select in **Plugins → Submodel auto-routing** are exactly the models delegation may use: adding or saving them writes the host's Subagent allowlist automatically, so there is no separate authorization step.

| Layer | What it controls | If missing |
|---|---|---|
| ① Host authorization | Which models new conversations may delegate to; maintained by the plugin | A hand-written YAML that omits this entry still cannot delegate in a new conversation |
| ② Plugin preferences | The default execution model and the expert models to choose from; also the allow-set for explicit naming | A strong main agent without an execution model cannot select a default for routine delegation; models outside the list are rejected |

### ① Host authorization (written automatically)

By default the native `subagent` only lets a child inherit the parent session's route. To let a child switch
to an execution/expert route, the host allowlist must include it. The plugin does this for you: adding a model,
saving settings, or opening the settings page merges both groups into the allowlist (and turns model selection
on in the same write when it was off). You normally do not need to maintain it by hand.

When you write the configuration by hand (no settings page, or you manage the profile patch yourself), add this entry yourself:

- **UI:** open **Subagent** settings under Plugins, turn on model selection, and allow each execution, expert, and fallback model you intend to use.
- **Or write the profile patch YAML** (`~/.dsh/profiles/<your-profile>/cordis.patch.yml`; the file is an empty
  array `[]` by default — append the entry to that array):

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

Note: `allowedModels` must not be empty when `enabled: true`; host authorization only applies to **new
sessions**, so open a new session (or restart the profile) after writing it. The host's `list_subagent_models`
shows the authorized range, which may be larger than the models configured here — delegation only uses the
plugin configuration.

### ② Plugin configuration

**Settings page:** open **Plugins → Submodel auto-routing**. The **At a glance** panel at the top updates as you edit: it shows which model takes everyday tasks and which takes difficult problems first, and lists what is still missing, such as no cost-effective model yet or chosen models that still need authorization. Add models to either group, change the order, and enter short notes such as “Prefer for code”. The first model in each group is the usual starting point; the main model can use the notes to pick another one. Saving adds these models to the Subagent allowlist automatically. Usage reminders show only the settings the chosen mode uses, and out-of-range numbers are flagged in place. If another page saves first, your draft is kept. Load the saved settings and review the draft before saving it. If the connection drops or is replaced, the page recovers on its own — no reload needed. A draft written before that point is kept, and must be reviewed before it can be saved. At the bottom, a **Model selection guide** lists recommended models for 9 task types (most common first) plus 20 popular models with prices, context limits and caveats — for reference only. Above it is a **Local savings estimate**: enter the share of work, the price ratio and the extra overhead factor k to estimate the new cost and savings against a fixed hypothetical base of 100 cost units; invalid inputs are flagged field by field, and a negative saving is described as an increase. Everything is calculated locally: no network requests, no reading of bills, prices or credentials, nothing is saved, and the result is not a measurement or a promise of savings.

![Plugins → Submodel auto-routing: the At a glance panel shows which model takes everyday tasks and which takes difficult problems, and what is still missing; model and channel names are blurred](https://raw.githubusercontent.com/angel291592/dsh-submodel/main/assets/screenshot-settings.png)

![Delegation models: order both groups, add purpose notes and set a reasoning effort; model and channel names are blurred](https://raw.githubusercontent.com/angel291592/dsh-submodel/main/assets/screenshot-models.png)

**First-run wizard:** call `configure_submodel` from a top-level agent with `autoConfigure` on and no execution model configured. It asks for the execution and expert models once, then writes both the plugin settings and the host authorization; the result says which write did not go through. Saving an execution model hides the wizard.

**Without the settings page:** add or update the `submodel` entry in your profile patch. Keep any other fields in that entry. If the host cannot show question cards, the wizard explains how to configure preferences and authorization manually.

```yaml
- id: submodel
  config:
    modelGroups:
      executors:
        - { provider: your-provider, model: your-model, note: Prefer for code }
        - { provider: your-other-provider, model: your-backup-model }
      experts:
        - { provider: your-provider, model: your-strong-model, note: Architecture decisions }
```

Note: a profile patch **replaces the whole `config` block** of an entry — fields you leave out fall back to
their defaults (see the table below); they are not merged field by field with the built-in defaults.

Full field reference:

| Field | Default | Description |
|---|---|---|
| `enabled` | `true` | Master switch; when `false`, only an empty prompt section is registered and no tools/guards are installed |
| `autoConfigure` | `true` | Whether to register the `configure_submodel` wizard for first-run setup (visible only for a top-level agent whose `executor` is not configured); turn it off to configure everything manually |
| `autoUpdate` | `true` | Checks for and installs updates in the background through the host plugin manager: once about 30 seconds after startup, then every 6 hours, retrying failures with a 1–30 minute backoff. It only follows stable releases tagged npm `latest` and skips prereleases, deprecated, incompatible, or non-bundle versions; some updates apply immediately and others after a DSH restart. It skips silently when the host lacks update APIs or the plugin was not installed through the plugin manager. Independent of `enabled`; set to `false` to update manually from the Plugins page |
| `autoEnableTeam` | `true` | Automatically enables the official Agent Teams default switch (0.3.0+): at startup the plugin syncs the host's `agent-team.defaultEnabled` to on, so new top-level conversations created afterwards get Agent Teams automatically. Use **Automatically enable Agent Teams** in the settings page or the host's Agent Teams menu; the two remain in sync. Existing or resumed conversations keep their own team choice and are never changed by this option. Setting it to `false` or turning the settings switch off stops future new conversations from being auto-enabled and switches the host default off too. Requires the host's Agent Teams and settings services; on older hosts or when a service is missing it skips quietly. With the master `enabled: false` and this field not set explicitly, the host team switch is left untouched; an explicit choice on either side wins (for example, if you explicitly turned the host default off, the plugin respects that) |
| `preset` | `standard` | Only applies to that composition |
| `teamFit.enabled` | `true` | Automated agent team formation prompt section (0.3.0+): on by default; needs the master `enabled` switch to be `true` as well, plus the official Agent Teams plugin; visible only to the top-level main model of the target preset — see below. Set it explicitly to `false` to turn off only this section |
| `modelGroups` | `legacy` (use previous settings) | Ordered `executors` and `experts` lists. Each entry is `{provider, model, note?, reasoningEffort?}`. Pairs may not repeat within a group. Every model can have a **recommended** reasoning effort: the main model sees each recommendation in the routing prompt and the `delegate_task` description; omitting `reasoning_effort` (or passing a placeholder such as `default`) automatically uses it; the caller may explicitly choose a different effort only with a specific, clear reason supplied in `reasoning_effort_reason`, otherwise the call is rejected. Empty means no recommendation — the caller may choose freely or leave it to the model. Applies only to delegations to that model; the main model's own effort is unchanged |
| `executor`, `experts` | Unset | Used only before saving the group lists. Omitting the old executor's `reasoningEffort` recommends `max`; `""` means no recommendation |
| `economyRoutes` | `[]` | Extra cost-effective routes, each `{provider?, model}`. Omit `provider` to match on `model` alone. When non-empty, the legacy `flash` suffix rule no longer applies |
| `texts.economize` / `texts.boss` / `texts.child` | empty | When non-empty, replaces the built-in prompt section verbatim (no interpolation afterwards) |
| `toolName` | `list_subagent_models` | Tool name used as the capability gate for the policy section |
| `order` | `2850` | Order of the policy section in the system prompt |
| `guardNativeSubagent` | `true` | Whether an incomplete `provider`/`model` pair is rejected outright; a complete pair must always be in the two delegation groups (turning this off never allows a model outside the list) |
| `fallbacks` | `[]` | Legacy only. Entries are `{primary: {provider, model}, alternatives: [...]}`. Saving the new groups switches to their order. Legacy alternatives are also part of the nameable set (the watchdog re-dispatches through them) |
| `watchdog.mode` | `off` | `off` disables monitoring, `notify` reminds the child to finish, `stop` prompts for a manual stop after the grace period, and `retry` retries eligible failures |
| `watchdog.tiers` | `[expert]` | Monitor `expert` and/or `executor` |
| `watchdog.warnTokens` | `100000` | Threshold for cumulative reported token usage (a positive integer) |
| `watchdog.graceMs` | `60000` | `1000`–`600000` milliseconds after the finish-up reminder is delivered |
| `watchdog.maxRetries` | `1` | Maximum number of automatic retries per task, `0`–`2` |

## Automatic Agent Teams, automatic updates and star prompt

- **Automatically enable Agent Teams**: installing and enabling this plugin opens the official Agent Teams default switch by default, so new top-level conversations created afterwards have Agent Teams available and come with this package's automated agent team formation prompt. **Automatically enable Agent Teams** is checked by default in the settings page, with this explanation beside it: **推荐打开，主脑会根据任务判断是否需要分配团队以及如何分配，会为95%以上的任务降低token消耗和减少幻觉** (Recommended on: the lead agent decides whether to form a team and how to split the work for each task; for over 95% of tasks this reduces token use and hallucinations). Turning it off in either the settings page or the host's Agent Teams menu turns the other off as well; turning it back on behaves the same way. Turning it off affects only top-level conversations created afterwards — it does not turn off Agent Teams in a running conversation, and existing or resumed conversations keep their own choice. If you explicitly turned the host default off before installing, the first startup respects that choice instead of forcing it on. Older hosts without Agent Teams or the settings service skip this automatically, without affecting delegation, automatic updates or other features. This explanation is recommendation copy, not a measured promise: actual token use and accuracy vary with the task, model and configuration, and a model may not follow the prompt. To configure manually, set `autoEnableTeam: false` in the profile patch (or use the settings switch).
- **Automatic updates**: on by default, and can be turned off in the **Automatic updates** section of the settings page. While enabled, the plugin checks for and installs newer stable releases in the background and logs the outcome (already up to date, installed and active, restart required, or failed and retrying later). It only follows npm `latest` and never installs prereleases or alpha/beta versions; with it off you can still update manually from the Plugins page. On older hosts without plugin update APIs, or when the plugin was not installed through the plugin manager, automatic updates are skipped quietly and delegation is unaffected.
- **Star prompt**: the first time DSH opens after installation or an update, a one-time welcome card invites you to star the project on GitHub. **Star on GitHub** opens the project page in a new tab; **Maybe later** or closing the card dismisses it for good. Whether it has been shown is stored only in this browser's local storage, and nothing is uploaded. Automatic updates are installed in the background without an extra popup; the first page open after such an update also shows the prompt at most once.

## Usage reminders and automatic switching

**Will a rate-limited subscription switch automatically?** The plugin may try the next provider if **Switch models after failure** is enabled for that group and the delegated task meets the conditions below. For example, hitting a 5-hour quota only triggers a switch if the provider reports a retryable rate limit and the host exhausts its retries, among the other conditions below. The plugin does not check plan usage or switch back on a timer when a quota resets.

**Usage reminders** are off by default. They apply to selected groups of local subagents started through `delegate_task`. Usage comes from the reported totals; a single request can go over the reminder amount. Missing and explicitly zero usage are indistinguishable in the current host, so both count as unknown. The page shows the wait in seconds. At the end of that wait, it prompts you to stop the task yourself.

**Try the next model after failure** uses the next entry in the same group only when the current model has exhausted the host's bounded retries (five after the first failure by default, and no switch if it ran fewer than five). The task needs known usage below the reminder amount, with no partial output, tool calls, manual stop, or outside follow-up. The order starts at the chosen model and moves forward without wrapping or skipping unavailable entries. The switched-to model uses its own configured default effort (unset leaves it to the model); the failed model's effort is not carried over. The next model must be allowed by both the current settings and the original conversation. It can be on a different provider, which receives the same task and may charge for it. Turning monitoring off cancels pending actions without stopping tasks the host has already accepted.

Each request needs a verifiable usage sample for automatic switching. A later report cannot fill in an earlier missing or zero sample. Existing settings keep their behavior until you save the groups. To carry forward old backup models, add them to the relevant group. If a provider/model pair is in both groups, naming it explicitly uses the expert group.

## How it decides who does what (route-based since 0.2.0)

There are two modes, and the decision looks only at the **route of the current request** (`provider` +
`model`) — no model-name suffix is required:

1. The current request matches the cost-effective group (or the old `executor` if no groups are saved) → **Flash (`economize`) mode**;
2. The request matches any route in **`economyRoutes`** → **Flash (`economize`) mode** (for multiple cheap routes);
3. When `economyRoutes` is empty, the legacy rule still applies: a model name ending in `flash` → **Flash
   (`economize`) mode**;
4. Everything else → **boss mode**.

Built-in behaviour:

- **Flash mode**: do the work yourself by default; ordinary subtasks go through `delegate_task` (no
  provider/model means the child inherits the current route). Escalate only for complex problems or tasks beyond your execution limits, choosing an expert by order and note.
- **Boss mode**: understanding, judgment, and writing stay with the main model. Verifiable tasks use the
  first cost-effective model by default; the main model can name another model based on its note. Chained
  evidence gathering (reading many files, repeated searches), pre-commit checks, evaluation runs, builds,
  CI, and deployment also default to the executor tier, with long output kept in the child; a
  run-read-search loop expected to pass four steps is packaged and delegated first. Final verification is
  ruled on by the main model while the child runs the commands.
- **Second opinion**: review is not an escalation reason by itself (so reviews do not always upgrade).
  Review goes to a normal subagent by default; only when **the reviewed item is complex enough**
  (architecture, cross-module contracts, irreversible changes) does the main model name another model in
  the expert group by its note, compare both sides, and decide.
- **Children**: hard boundary — `delegate_task` / `subagent` / `subagent_fork` / `workflow` / `spawn_teammate`
  are unavailable to a child, preventing recursive delegation.
- **`delegate_task`**: same parameters as the native `subagent` (`description`, `prompt`, and optional
  `provider` / `model` / `reasoning_effort`; `provider` and `model` must be supplied **together** — one alone
  fails immediately). Omitting `reasoning_effort` (or passing a placeholder such as `default`) automatically uses the model's configured recommendation. An explicitly different effort is preserved, but it must come with a specific reason in `reasoning_effort_reason`, otherwise the call is rejected; that field is used only for validation and is not forwarded to the native subagent. Empty or unset means no recommendation, so the caller may choose or leave it to the model. It goes through `ctx.tools.execute` and raises a real native call, so the host's
  allowlist, preflight, and permissions still apply. On success it returns the native receipt `{kind: 'activation', name}`.
  Use the name to look up or message the subagent. The runtime delivers a separate completion notice.
  The child's `name` is composed by the plugin from **model + channel** (for example
  `deepseek-v4-1-flash-opencode-go2`; dots, spaces, and parentheses are normalised to hyphens), so the grey
  line in the subagent list shows which model and which channel are doing the work. `delegate_task` no longer
  accepts a caller-supplied name — the title already says what the task is, so that line carries routing
  information instead. The host requires unique names among a parent's children, so before each call the plugin
  reads the existing children and takes the next free number (`-1`, `-2`, …): the same model can be delegated to
  any number of times. Names that would exceed the host's 32-character limit are shortened.
  Call `list_subagent_models` first if you are unsure which routes are available; it shows the host authorization range, which may be larger than what this plugin lets you name — delegation only uses the plugin configuration.

Two typical calls:

```json
// 1) Boss → execution route: omit provider/model and the configured executor is filled in
{ "description": "run the tests", "prompt": "<complete task: goal, constraints, what has been tried>" }
```

```json
// 2) Escalate → expert route: provider/model together, and the route must be configured in the plugin (anything else is rejected)
{ "description": "review the state machine", "prompt": "<complete task>", "provider": "your-provider", "model": "your-model" }
```

![Older delegation example: the main model performs automated agent team formation (the three fixed lines shown are the legacy format), delegates the work, and folds the subagent's findings into a table; model names and the sidebar are masked](https://raw.githubusercontent.com/angel291592/dsh-submodel/main/assets/screenshot-demo.png)

> The image above illustrates the legacy three-line format; the visible check format since 1.3.1 is defined below, and since 1.6.0 that format is upgraded to **Automated agent team formation** and identifies Submodel as its provider.

## Automated agent team formation (0.3.0+, on by default)

This is the plugin's automation for the official Agent Teams plus the accompanying prompt section. Installing and enabling this package opens the official Agent Teams default switch by default (see **Automatically enable Agent Teams** above; disable it with `autoEnableTeam: false` or the settings switch). The prompt section is on by default since 1.3.0; since 1.3.1 it opens every new real task with one visible line, and since 1.6.0 that line includes `Submodel评估团队协作方法中` so users can tell the check is provided by this plugin. It helps the top-level main model choose how to collaborate from the current facts and the work that remains. It no longer expects the first decision to fix the whole plan, and it does not bring back the fixed three-line opening.

- **One visible line first**: for every new real task, before starting work or calling tools, start the first user-facing reply with a single line beginning `队形自检：Submodel评估团队协作方法中` (the visible marker, kept in Chinese), stating the current collaboration choice and known basis in one sentence, for example `队形自检：Submodel评估团队协作方法中，本轮串行，主要修改同一文件`. Greetings, thanks and pure small talk do not trigger it. Ordinary follow-ups, progress questions and retries for the same goal do not repeat the report or cause a re-evaluation by themselves; if a clarification or new finding brings a material fact about the remaining work, the re-evaluation rule below applies. A new independent real task in the same session gets its own line.
- **Understand before deciding when information is missing**: choose serial or parallel directly when the facts are sufficient. If the request is still vague or the scope and dependencies are unclear, clarify or investigate first instead of guessing boundaries or assignments. Clearly independent investigations may run in parallel directly; not forming a team yet does not forbid parallel evidence gathering. In the opening, state only the decision and basis already known (for example `队形自检：Submodel评估团队协作方法中，先调研再定分工，目前还不清楚改动范围`). The opening does not pre-fill owners, write scopes or acceptance methods; when a team is actually formed for parallel work, those go on the shared task board (serial delegation to a single executor does not need a task board).
- **Adjust when new facts matter**: findings from clarification, investigation or execution can justify a new decision when they change the separability, dependencies or parallel payoff of the remaining work. The user's request need not change: discovering several independent root causes, a shared core interface between supposedly separate modules, or a much smaller workload can all justify adjusting. When the decision changes materially (including pending → assigned, serial ↔ parallel or partial parallel, and parallel shrinking to serial), emit another single line `队形自检：Submodel评估团队协作方法中，……` stating the new decision and reason; when shrinking from parallel to serial, explain the dependency or conflict found. Change only the affected remaining work and do not redo completed work. Keep the earlier decision when nothing material changed; do not re-check on a turn count or fixed stages.
- **Parallel only when the remaining work pays off**: form a team only when at least two blocks can be advanced and verified independently and the parallel payoff clearly exceeds communication, model-call and integration costs. Partial parallelism is fine; do not split work just to use a team. On a write conflict, first have the affected conflicting work stop writing before reallocating it.
- **Serial or constrained work**: consecutive edits to the same file or contract, a one-off full verification or live batch, inseparable write scopes, a budget or production action that needs a decision first, or coordination cost at least equal to the payoff make those constrained parts serial. Serial means orchestration and acceptance stay with the main model without a shared task board; execution commands (full verification, batch runs, builds, deploys) still default to the executor tier — serial does not mean the main model runs every command itself.
- **Task board in parallel mode**: start only ready teammates and record each block's acceptance criteria, owner, `write_scopes` and `blocked_by`; claim or assign by the names returned by the tools. Edits to shared files, integration, commits, and the final-verification verdict stay with the main model, while running that verification defaults to the executor tier.
- Model assignment reuses this package's routing (see the previous section): execution blocks go through `delegate_task`, independent reviews use a fresh context, and escalation still follows "problem complexity / execution bottleneck" rather than a review or risk label alone.

Requirements: official Agent Teams is enabled by default through this plugin's `autoEnableTeam: true` (the host must include the official Agent Teams plugin and settings service; on older hosts enable it manually). The prompt section also needs (1) the official Agent Teams plugin enabled; (2) this package's `enabled: true` (default);
(3) `teamFit.enabled: true` (default since 1.3.0). It only applies to the **top-level main model** of the target
`preset` (default `standard`); subagents and other compositions do not show it, while a normal user fork
(which merely carries `parentSession`) still counts as the main model. On older hosts without the team-policy
ordering API, only this section is skipped; other features keep working.

To turn off only the automated agent team formation prompt section, set `false` explicitly in the profile patch:

```yaml
- id: submodel
  config:
    teamFit:
      enabled: false
```

> A profile patch **replaces the whole `config` block** and does not merge field by field. Keep any existing `executor` / `experts` / `modelGroups` fields in the same block.

**Rollback**: set `teamFit.enabled` to `false` and restart the profile — no plugin removal needed; this turns off only the prompt section. Setting `autoEnableTeam` to `false` (or using **Automatically enable Agent Teams** in the settings page) also turns off the host Agent Teams default, without turning off Agent Teams in a running conversation; the master `enabled: false` also works. When Agent Teams is off, the host lacks the ordering API, or a service query fails, the section stays hidden and does not affect other prompt sections.

## Relationship to the official plugins

| Capability | Provided by |
|---|---|
| Discovery, messaging, waiting, and stopping | The host provides `list_agents`, `send_message`, `wait_agent`, and optional `interrupt_agent` |
| Routing policy, `delegate_task`, settings page, wizard, and usage monitoring | This package |
| Model authorization and task board | The host stores both; this package writes the authorization list when you save models. Agent Teams controls task board availability |

`list_agents` shows the subagent tree. `send_message` confirms delivery. `wait_agent` waits for inbox input or a completion notice, and a timeout lets you return to other work. The Standard preset disables `interrupt_agent` by default. Enable it using the host's configuration guide, or stop tasks in the Subagent panel. Check the task's terminal record to confirm it stopped.

## Compatibility

Since 1.0.0, releases follow [semantic versioning](https://semver.org/): 1.x keeps saved configuration and existing workflows compatible.

| DSH version | Verification |
|---|---|
| `0.2.2-rc.5` | An isolated Web instance started with the installed CLI verified settings, delegation, and control tools. Desktop trial and the npm-distributed CLI remain to be verified |
| `0.2.3-alpha.2` (latest desktop nightly at the time) | Every host and browser-side interface this package uses was checked against it; the isolated CLI installed the candidate and started the Web surface. The settings page and real delegation have not been exercised in a GUI |
| `0.3.0-rc.2` | Aligned item by item against the installed release source with compatibility branches for old and new hosts (section fields, per-step tool visibility, wizard gating, nested delegation, watchdog failover, settings model catalog); offline gates pass. For desktop loading, see the verification on the later patch in the `0.3.0-rc.3` row |
| `0.3.0-rc.3` | An isolated check installed the real `0.3.0-rc.3` host and booted Web successfully: the composed config included this plugin, the Web host served the plugin's client module, and the boot log had no plugin errors. At review time the running `0.3.0-rc.3` Desktop had 1.2.3 enabled: its config schema was recognized, the settings-page slot was active, and `delegate_task` and `list_subagent_models` were available in that session. Offline gates passed; model-consuming delegation, watchdog automatic failover and settings-page save interactions were not re-run on that release |
| `0.3.0-rc.4` | At review time aligned with npm `latest` / `next` and the local Desktop. A file-by-file comparison of the 17 directly relevant host packages across `rc.3` → `rc.4` found identical runtime code; only versions or dependency references in `package.json` changed, so this plugin needs no new interface adaptation. An isolated `verify` passed: the real `@deepseek-ai/dsh@0.3.0-rc.4` host installed this repository's 1.3.1, the composed config included the plugin, the installed version matched the source, source syntax checks passed, Web served the plugin's client module, and boot logged no plugin errors. A separate isolated Web smoke sent three messages to a real conversational model: the first visible reply to a new task started with the visible self-check line, a same-task follow-up did not repeat it, and a new task in the same session emitted it again. This does not cover every model or re-evaluation after new facts in long conversations. Offline gates pass |
| `0.3.0-rc.5` (historical record) | Aligned at the time with npm `next` and the local Desktop. A file-by-file comparison of the npm-installed rc.4 host (388 `@deepseek-ai/*` packages) with the local rc.5 installation (391 packages, including 3 desktop-only packages) found the host services, tools, subagent, and settings interfaces called by this plugin unchanged at runtime, so no new interface adaptation was needed. Isolated `verify` passed for 1.3.1 and again for 1.3.2 before release against the real `@deepseek-ai/dsh@0.3.0-rc.5` host. Offline gates pass. Model-consuming delegation, watchdog automatic failover and settings-page save interactions were not re-run on rc.5. |
| `0.4.0-rc.2` (current default test version; npm `latest`/`next` when 1.6.0 was released) | On 2027-01-01 npm `latest` and `next` both reported `0.4.0-rc.2`, matching the local Desktop. Before the 1.6.0 release, isolated `verify` passed using the existing real `0.4.0-rc.2` test image with this repository mounted: it installed this repository's 1.6.0; composed config included the plugin, the installed version matched the source, source syntax checks passed, and Web served `dsh-submodel/client.js`. Separately, the real local `0.4.0-rc.2` app with a separate `DSH_HOME` verified that a brand-new root conversation enables Agent Teams by default; turning the host's default team switch off in its menu unchecks this plugin's switch; saving it back on restores the host default; after triggering a hot reload of a non-live config field, the same round trip still passed, state remained after refresh, and the page logged no script errors. The interaction check used local synthetic model configuration and only operated the team switches; it sent no real model requests and consumed no model quota. The 1.5.1 record stands: isolated Docker `verify` passed against the real `@deepseek-ai/dsh@0.4.0-rc.2`, installing this repository's 1.5.1 with composed config, version/source match, syntax checks and Web client module checks, without re-running delegation or UI interactions in that round. |
| `0.4.0-rc.1` (historical record; local Desktop when 1.5.1 was released) | Reviewed on 2026-12-29, when npm `latest` and `next` both reported `0.4.0-rc.1`, matching the local Desktop and the default test version at the time. Before the 1.5.0 release, the real local `0.4.0-rc.1` loaded this repository's 1.5.0 in an isolated Web instance with a separate `DSH_HOME`: the new local savings estimate rendered fully at 1440×900 and 390×844 with no horizontal overflow and no script errors; the default 30/10/1 showed a new cost of about 73.0% (27.0% saved), 50/20/2 showed 70.0%/30.0%, and 30/40/10 was described as “about 90.0% more”; overhead 10.1 and an empty price ratio were flagged field by field, inputs returned to defaults after reload, and the estimator sat outside any form with unnamed inputs (so it is not saved). Docker `verify` did not pass in this round because fetching Dockerfile frontend metadata timed out; it is not counted as passing. Earlier records stand: 1.4.1 also passed in the same isolated real Web setup (no duplicate title/intro, no horizontal overflow); before the 1.4.0 release, Docker `verify` passed in the real `0.4.0-rc.1` container (composed config, installed version matching source, syntax checks and Web serving the client module all passed), and the real Web UI covered the new-model reminder, settings page and reference section. Earlier 1.3.2 checks stand: from 0.4, request terminal states are carried by `agent/request-finish`; the watchdog records only failures with `reason.kind === 'error'` while still listening to the old event. Automatic updates use the host's public APIs and `autoUpdate` is a live-save volatile field with a working settings toggle. A full online auto-download/install of a real new release was not waited for, and model-consuming delegation and watchdog failover were not re-run in this round. |
| Other versions above `0.2.2-rc.5` (including 0.3.x and later) | Declared compatible with **no upper bound**; newer releases are allowed and install by default. Not verified release by release; tighten only if a host interface actually breaks |
| `0.2.2-rc.1`–`rc.4` | Below the minimum: install `dsh-submodel@0.3.0` for these hosts, or upgrade DSH |

## Troubleshooting

| Symptom | What to do |
|---|---|
| No default execution model | Pick one in plugin details or use the first-run wizard |
| The current conversation cannot use the chosen model | Allow it in Subagent settings and start a new conversation |
| Delegation is refused because the model is not in the delegation list | Add it to one of the two groups in **Plugins → Submodel auto-routing**; authorizing it in Subagent settings alone is not enough |
| The model list fails to load | Select **Reload model list**. You can keep or remove any saved choice that is currently unavailable |
| Delegation says "Delegation was refused" | The sentence after the colon is the host's own reason. If it mentions `does not support reasoning effort`: if the configured recommendation is not supported by that model, change it or clear it in settings; if the caller explicitly deviated from the recommendation, use an effort that model supports or omit the parameter to use the recommendation |
| The page says the connection was refreshed | Your draft was written before DSH reconnected. Select **Load saved settings and review draft**, then save; no page reload is needed |
| The page says it is not connected to the background service | DSH is reconnecting automatically and the page recovers once it does; restart the DSH desktop app only if it never does |
| The wizard is missing | It appears for a top-level agent in the target preset when no execution model is configured and native model selection is available |
| No settings page or question card is available | Use the profile patch under Configuration (selecting a model authorizes it) |

## Known limitations

- `preset` selects where the policy applies. The gate reads a **configuration snapshot frozen at load time**: saving in the settings page does not affect live conversations — open a new conversation (the same rule as host authorization applying only to new conversations).
- The host's `list_subagent_models` shows the authorization range, which may be larger than the models this plugin lets you name; delegation only uses the plugin configuration.
- A second opinion is prompt guidance, not enforcement: "needs review" is not an escalation reason by default, and the expert route is named only when the reviewed item is complex enough. It reduces shared blind spots; it does not guarantee finding every error.
- `texts.*` preserves custom guidance. Check it for calls to retired control tools when upgrading.
- Automated agent team formation provides a prompt and syncs the host default switch; it never requires a task to form a team. The main model decides whether and how to act on it, when to re-evaluate and how many teammates to start; it is not guaranteed to get every judgement right.

## Rollback

```bash
dsh plugin --profile <your-profile> remove dsh-submodel
```

Disabling or removing the plugin does not revoke host authorization. Restore the previous list in Subagent settings if needed. When switching back to a previous plugin, disable the new one first, restore the backed-up entry and profile settings, then restart and open a new conversation to confirm only one delegation policy is active.

To turn off only the automated agent team formation prompt section while keeping everything else, set `teamFit.enabled` to `false`
and restart the profile (no plugin removal needed).

To turn off only automatic Agent Teams enabling while keeping everything else, use **Automatically enable Agent Teams** in the settings page, or set `autoEnableTeam` to `false` and restart the profile. This also turns off the host Agent Teams default, without turning off Agent Teams in a running conversation; to turn off Agent Teams for a current conversation, use the host's Agent Teams menu.

## Development and verification

```bash
npm install                                     # development dependency (schemastery)
node tests/unit/flash-routing-fixture.mjs ./lib # pure functions + lifecycle regression
node tests/unit/team-default-fixture.mjs ./lib  # team-default bidirectional sync and race regression
python -m unittest discover -s tests/unit       # Python driver (run from the package root)
node tests/unit/public-profile-smoke.mjs        # deterministic smoke test with a clean user config
```

To verify the plugin in an isolated DSH Web instance without interrupting the DSH Desktop you use for daily work, use the repository's Docker test environment (a real DSH Web host in a container, the plugin comes from the current repository, and test settings and sessions live in a dedicated volume):

```powershell
pwsh scripts/dsh-docker.ps1 up      # start the isolated DSH Web; open the local link it prints
pwsh scripts/dsh-docker.ps1 refresh # rebuild the test container after plugin changes (keeps test settings and sessions)
pwsh scripts/dsh-docker.ps1 verify  # offline check that the plugin loads in a real DSH Web host
```

See [tests/docker/README.md](tests/docker/README.md) for details.

Current verification counts (CI runs the same commands on every push / PR, see `.github/workflows/ci.yml`):

<!-- verification counts: fixture / team-default / Python / smoke numbers live only in this table; update here if measurements differ. -->

| Check | Result |
|---|---|
| fixture | **227** assertions, `failed: 0` |
| Team-default sync | **24** assertions, `failed: 0` |
| Python driver | **7** test cases, `OK` |
| Public-profile smoke | **10** assertions, `failed: 0` |

Isolated Web automated checks for the settings page and UI used local synthetic models. They covered save and reopen, conflicting drafts, model-list recovery, light and dark themes, keyboard interaction, native control tools, and usage monitoring. Connection refreshes without a page reload, offline states and a stalled model-list request were covered separately by a DOM-level check (jsdom + React rendering the real `client.js` against stubbed host services). These settings-page checks did not exercise a personal Desktop profile or paid models. The compatibility table separately records an authorized three-message real-model smoke that only observed the visibility of the automated agent team formation prompt; it does not cover every model or re-evaluation quality in long conversations. Automated agent team formation combines a prompt with host-default synchronization; it does not guarantee that a model repeats the marker verbatim or makes the right judgement every time.

## Listing authorization

This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display the plugin information on that site.

## Contributing

- Read [CONTRIBUTING.en.md](CONTRIBUTING.en.md) ([简体中文](CONTRIBUTING.md)) before opening an issue or a
  pull request: it lists the test commands, the commit format, and what must not end up in the repo.
- Security problems go through the private channel in [SECURITY.en.md](SECURITY.en.md), not a public issue.
- By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.en.md).

## Releasing (maintainers)

### One development and release source

Maintain features, fixes, and packaged documentation in this repository. Try candidate packages in
an isolated DSH profile. For every validated plugin update, maintainers must publish the corresponding
open-source version with a changelog entry, a Git tag, and an npm release. Use that same validated
release for day-to-day local use.

Keep provider and model choices, budget settings, and credentials in the user's own DSH profile or
credential store. Use placeholders in public examples. Before pushing, review the commits, the
`npm pack --dry-run` file list, and the contents that will ship. Keep real provider and model mappings,
local paths, profile backups, credentials, and run records out of Git and the published package.
Local material in `reference/`, private plans under `docs/plans/`, promotion plans under
`docs/promotion/`, and local-only spec files such as `AGENTS.local.md` / `CLAUDE.local.md` stay
on the maintainer's machine and must not be committed.
Changes to a personal profile do not require a package release.

### Release steps

Releases go through GitHub Actions + npm **Trusted Publishing (OIDC)**; no npm token is stored on this
machine or in the repository:

1. Review the version in `package.json` and its [changelog](CHANGELOG.md) entry. Run `pwsh scripts/release.ps1 <version> -FromIndex` to prepare a **local-only** candidate from staged files. The script does not bump the version, commit, or tag.
2. Review the archive's contents, its `tarball-sha256` (the whole archive), and its `pack-content-sha256` (the files inside). Try that candidate in an isolated profile and in a Desktop trial with rollback prepared.
3. For an approved release, use a clean `main` with the reviewed commit. Run `pwsh scripts/release.ps1 <version> -ExpectedContentSha256 <content digest> -Publish` to check the content and push only that commit and an annotated tag carrying the digest.
4. The [release workflow](.github/workflows/release.yml) repacks the pinned commit, verifies the same content digest, and publishes the checked archive. It then downloads the exact version to verify it and updates the GitHub Release.

One-time setup: configure a Trusted Publisher in the npm package settings (repository
`angel291592/dsh-submodel`, workflow `release.yml`, allow Direct publish). After that, releasing needs no
npm password, one-time code, or token.

---

Friend link: [LINUX DO](https://linux.do/) (Chinese developer community)
