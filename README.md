# dsh-effort-auto-toggle

DeepSeek Harness（DSH）桌面版的推理档位自动调度插件：在输入栏模型选择器旁边加一枚
「自动」按钮——点亮后，每条请求的 `reasoning_effort` 由插件按消息复杂度自动选择；
熄灭后回到原生手动选档，模型弹窗的推理等级列表保持原样（不注入任何伪档位）。

![screenshot](docs/screenshot.jpg)

本项目是 `dsh-adaptive-effort` 的 fork。上游在推理等级下拉框里注入
一个「自动」档位，模型切走或快照残留时会把它原样发给服务端，触发
`UNSUPPORTED_REASONING_EFFORT` 报错；本 fork 把「自动」从档位列表挪到独立按钮，
并在 passthrough 路径上消毒一切非真实档位，从根上消灭该错误。

## 特性

- **按钮开关**：点亮 = 自动调度；熄灭 = 原生手动档位，熄灭瞬间还原你进入自动前的选择。
- **模型自适应档位**（0.2.0+）：不写死 `low/high/max`。每次请求向宿主 `llm` 服务查询当前
  模型的真实档位表（glm-5.3 是 `low/high/max`，别的 adapter 可能是
  `low/high/highx/max/ultra`……），调度器内部三档语义映射上去：
  轻 → 最轻档、重 → 最重档、中 → 约 2/3 处（3 档→第 2 档，5 档→第 3 档）。
- **复杂度打分**：MiniMax / 任何 OpenAI 兼容端点的小模型（打分时关闭思考，快且便宜）给
  最近一条用户消息打分；无 key / 超时 / 网络不可用时回退零依赖启发式（关键词 + 长度 +
  代码块）。**打分失败会进 60 秒负缓存**（0.3.4）：冷却期内直接用启发式，不再每一步都
  白等一次 timeout，冷却过后自动重试打分模型。打分器的判定是权威的，
  启发式只在出现明确重关键词堆叠（分数 ≥ 70）时才推翻低档判定（0.3.3）。
- **工具负载分级升级**（会话隔离）：同会话 10 分钟内的工具调用按参数体积买档位——
  ≥ 800 字符升一档、≥ 3200 字符升两档，封顶在最重档（0.3.4）。原来 800–3199 是死区，
  3000 字符的 `apply_patch` 和一条 `ls` 待遇完全一样；现在一条 `ls` 不抬档、
  中等补丁升一档、大补丁升两档。手选档位永远不升级。
- **手动优先**：模型选择器里手选的档位永远原样透传（含各模型独有档名如 `ultra`）。
- **GLM-5.3 安全**：强制思考模型上手动 `off` 会被钳到最轻档，而不是等 API 报错。
- **实时显示**：点亮时按钮直接带档位原文（`自动·low` / `自动·highx`），消息角标同步
  （`glm-5.3 · low`），档名就是 adapter 自己的英文命名。
- **账本**：每次调度决策 + 实际 token 用量记 JSONL（`~/.dsh/effort-auto-toggle/`），
  附带 markdown 汇总报告。决策先写成独立的 `plan` 行（0.4.0），所以重启、恢复会话、
  甚至换一个进程来接，用量行都能回溯到当时为什么选这个档位。
- **手动 vs 回声**（0.4.0）：宿主会把插件自己写过的档位回灌进下一次请求，插件用
  「基线差分」区分"用户手选"和"自己的回声"——手选立刻被尊重，回声不会误判成手选。
- **决策 chip**（0.4.0）：按钮 tooltip 里多一行「上次判定」，例如
  `low · minimax 12 → low`（语义档 · 打分来源 分数 → 实际档位），和统计行共用一次
  settings 写入，不额外增加热路径开销。
- **`/effort` 命令**（0.4.0 / 0.4.2 加旗标）：`/effort`（= status）看开关、模型、厂商族、
  档位表、当前线缆档位、上次判定与节省统计；`/effort on|off` 开关自动调度；
  `/effort low|high|max` 手动钉档。0.4.2 起支持 `--json`（一行机器可读输出）、
  `--dry-run`（`-n`，只说不做）、`--help`（`-h`），并保证每条输出 ≤100 列。
- **当步升档**（0.4.2）：新增 `agent/pre-step` 钩子。以前重工具调用只能在**下一步**生效，
  现在同一轮里工具一重，**当步**的推理档位就跟着抬（只升不降，与手动档位无冲突）。
- **费用估算**（0.4.0）：报表按内置价目表（deepseek / glm / minimax / kimi / qwen / doubao，
  含 DeepSeek 峰谷分时）估算花费；目录里没有的模型诚实地记成「未计价」而不是瞎猜，
  可以用 `<账本目录>/prices.json` 补价目。
- **宿主凭据存 key**（0.5.0）：引导卡粘贴的 key 写入宿主凭据服务（`remote.credentials.set`），
  每次打分前按 `minimaxApiKeyEnv`（默认 `MINIMAX_API_KEY`）现查现用，不跨调用缓存；插件设置、
  账本、日志都不落明文。`minimaxApiKey` 仅作兼容覆盖项并标记为 secret（设置读回脱敏）。
  按钮 tooltip 与 `/effort status` 会如实显示 `scorer: minimax (credentials:REF)` 或
  `heuristic (no key: REF)`。
- **打分带上下文 + 低置信向上取档**（0.5.0）：打分器在消息前收到一段 `[会话上下文]`
  （上轮档位、上轮收尾、近 10 分钟工具失败数、未完成待办提示、最近助手摘要）。
  无数字分数或距档位线 5 分内的判定视为低置信，向上取一档（如 low 32 → high），
  plan 行记 `minimax+calibrated`。
- **回合内粘性**（0.5.0）：同一轮里一旦抬到某档，后续更简单的步骤不会降回去
  （由 `agent/pre-step` 权威判定保证）；下一轮重新开始，可以回落。原生手选或
  `/effort low|high|max` 的档位在本会话内会被尊重——自动调度靠边站，直到把「自动」
  关掉再打开。状态按会话隔离，子代理不会读走或清掉父会话的手选。
- **子代理策略**（0.5.0）：`subagentPolicy` = `cap`（默认，子代理最高只到 high）/
  `inherit`（同主调度器）/ `off`（不碰子代理）。
- **宿主 API 迁移**（0.5.0）：账本补扫等迁到 `agent/pre-step` + 异步
  `session.readEvents()`；现代宿主上 `agent/request` 只观察不决策。若宿主把
  `payload.modelSelection` 冻结，则告警一次并退回 `agent.model.select()` 把抬升排队到下一步。

## 前置要求

- DeepSeek Harness 桌面版 0.2.1 到 0.4.0-rc.1（依赖点见下方「兼容性」；0.5.1 起 `engines.dsh` 放开到 `<0.5.0-0`，0.4.x 无需豁免即可加载）
- Node.js ≥ 20（跑安装脚本与测试用；DSH 自带的 node 也行）

打分模型**可选**：不配 key 时用 `--mode heuristic` 安装，纯启发式也能工作，
只是没有小模型打分那么准。

## 安装

```bash
git clone <repo-url>
cd dsh-effort-auto-toggle

# 看看本机有哪些 profile（不给 --profile 时会自动列出）
node tools/install.mjs

# 装进一个测试 profile（推荐先用非 live profile 试）
node tools/install.mjs --profile "<profile 目录>"

# 带打分模型安装（任何 OpenAI 兼容 chat 端点）
node tools/install.mjs --profile "<profile 目录>"   --mode minimax --minimax-key <你的key>   --minimax-url https://open.bigmodel.cn/api/coding/paas/v4   --minimax-model glm-5.3-flash

# 直播 profile 需要显式 --force（脚本默认拒绝 desktop，防误伤）
node tools/install.mjs --profile "<…>/profiles/desktop" --force <其余参数同上>
```

装完**重启 DSH**。安装脚本幂等（重复跑只更新），改写 `package.json` /
`cordis.patch.yml` 前都会留 `.bak-<时间戳>` 备份；`--dry-run` 可预览。

**Windows / macOS / Linux 通用**：profile 自动探测 `~/.dsh/profiles/`，路径全部走
`os.homedir()` + `path.join`。

## 配置

> 首次点亮「自动」且尚未配置打分 key 时，输入框上方会弹出引导卡：可直接粘贴 key 保存（写入宿主凭据服务，不进插件配置）、一键切换启发式，或关闭不再提示。

安装时写进 profile 的 `cordis.patch.yml`，之后**设置卡上直接改**（无需重启）：

| 字段 | 默认 | 说明 |
|---|---|---|
| `enabled` | `true` | 总开关 |
| `autoOn` | `false` | 按钮当前状态（点亮=true） |
| `mode` | `minimax` | `minimax`（小模型打分）/ `heuristic`（纯启发式） |
| `minimaxApiKeyEnv` | `MINIMAX_API_KEY` | 打分 key 的凭据引用名（经宿主凭据服务解析；每次打分前现查） |
| `minimaxApiKey` | — | 兼容用的字面 key 覆盖项（secret 脱敏；推荐用上面的引用） |
| `minimaxBaseUrl` | — | OpenAI 兼容 chat 端点 |
| `minimaxModel` | — | 打分模型名（选便宜快的） |
| `allowToolUpgrade` | `true` | 工具连续性升档开关 |
| `subagentPolicy` | `cap` | 子代理：`inherit` / `cap`（≤high）/ `off` |
| `scorerSummary` | 只读 | 宿主推送的评分器状态（tooltip 用，不含密钥） |

仅 yaml 可改：`scoreTimeoutMs`（默认 9000ms，超时回退启发式）、`clampForcedThinkingOff`（默认
`true`）、`ledgerDir`（默认 `~/.dsh/effort-auto-toggle`）。

## 使用

1. 重启 DSH 后，输入栏模型选择器左侧出现「自动」按钮（熄灭状态）。
2. 点亮 → 从下一条消息起自动调度；按钮随实际请求跳动显示档位
   （`自动·low` → `自动·high` → …）。
3. 再点熄灭 → 还原你进入自动前手选的档位，一切回到原生行为。
4. 每条回复下方角标显示该请求实际用的档位。
5. 命令行里 `/effort` 可以随时看状态、开关自动、或手动钉一个档位
   （`/effort on` / `off` / `low` / `high` / `max`）。
   `/effort status --json` 给脚本吃，`/effort max -n` 先看会做什么再决定，
   `/effort help` 列出全部旗标。

## 账本与报告

```bash
node lib/report.js <sessionId前缀>     # 汇总某会话的调度与 token 报告
```

JSONL 每行一个事件：调度决策（语义 tier / 实际 effort / 理由 / 打分来源 / 分数）与
usage 回填（output token、未缓存 input token、prompt cache 读/写）。

报表分两张表：**实际档位**（按真正跑过的 effort 动态分桶，单档模型只有 `high`、
五档模型会有 `highx`/`ultra`，从轻到重排序）与**分类器判定**（按语义 tier 分桶）。
两者会不一致——那正是重点：语义 `low` 在只有一档的模型上必然执行成 `high`。

报表还会：剔除重放重复行并说明剔了多少；按最贵档均值给一个降档节省的粗略反事实；
按内置价目表估算费用（`估算费用：¥51.88（另有 6225 步未计价…）`）。

补价目：在账本目录写 `prices.json`，键可以是 `provider`、`model` 或 `provider|model`，
值形如 `{"inputMiss": 4, "cacheRead": 0.8, "output": 18}`（每百万 token，CNY）。

决策行与用量行是分开的：`{"kind":"plan",…}` 记录当时为什么选这个档位，
用量行记录这一步实际花了多少；`lib/report.js` 只统计用量行。

## 仓库结构

```
lib/            插件运行时（host 侧 index.js + 浏览器 bundle client.js + 各纯函数模块）
test/           node --test，零依赖
tools/          install.mjs（装进 profile）、check.mjs（自检）
dist/           历史发布包 *.tgz，与 GitHub Release 资产同字节
docs/           图标与截图（市场卡片用）
cordis.patch.yml  装配补丁（dsh.bundle.patch）
```

报告脚本在本机账本目录 `~/.dsh/effort-auto-toggle/` 读数据，仓库里不放运行期账本。

## 卸载

```bash
node tools/install.mjs --profile "<profile 目录>" --remove
```

恢复 `package.json` / `cordis.patch.yml` 原样并删除插件文件，重启 DSH 生效。

## 测试

```bash
npm test          # 114 个用例，零依赖（node --test），无需 npm install
node tools/check.mjs   # 自检：d.ts 与导出对齐、打包清单、readEvents 探测完整
```

覆盖：passthrough 消毒、手动优先、点亮调度全链路（5 档模型端到端）、工具负载分级升级、
打分负缓存、能力守卫（无档位模型不调度）、账本 plan 行与跨进程归因、基线差分（回声 vs 手选）、
`/effort` 命令、价目匹配与费用估算、报表去重、按钮档位显示（含无 sessions 服务的降级）、
异步 `readEvents()` 与冻结 selection 回退、回合内粘性、每会话手选优先、凭据解析与轮换、
上下文信封与低置信向上校准、子代理三策略。

## 与 dsh-adaptive-effort 的差异

| | adaptive-effort（上游） | 本 fork |
|---|---|---|
| 自动入口 | 档位下拉框注入「自动」档 | 独立按钮，档位列表不动 |
| `auto` 泄漏 | 可能（切模型/快照残留 → API 报错） | passthrough 全消毒 |
| 档位表 | 写死 low/high/max | 跟随模型真实档位表（0.2.0+） |
| 档位显示 | 中文 | adapter 原文（英文） |
| 打分回退缓存 | 回退结果被缓存，整回合卡启发式 | 回退不缓存，下条消息重试 |
| 连续性保护 | 跨会话泄漏 | 会话隔离（0.1.5+） |
| 宿主 settings | 旧 `register()` API（新宿主上静默死亡） | 现代 describe/update（0.1.2+） |

## 兼容性

宿主依赖点（已在 DSH **0.2.2-rc.3**、**0.2.2-rc.5**、**0.3.0-rc.2**、**0.3.0-rc.5** 与 **0.4.0-rc.1** 的 asar 源码里复核；0.5.0 于 2026-12-26 对照 rc.5 验证；0.5.1 于 2026-12-29 对照 rc.1 逐项核对）：

**兼容 DSH 0.2.1 到 0.4.0-rc.1（`engines.dsh: ">=0.2.1 <0.5.0-0"`）**：插件运行时自动探测宿主能力——旧宿主继续走
`agent/request` 改写路径，新宿主（effort 改走 `agent.model.select()`，`agent/request`
只读校验）自动切换到 claim-time 决策路径，无需分别安装。

- `session/event`（**账本主写入路径**：宿主一报告 usage 就落账，0.3.4 起不再依赖
  `agent/request` 才能记账）
- `agent/request` waterfall（prepend 注册；0.2.2+ 宿主上**纯观察**：不 select、不打分、不补扫、不写 plan；
  rc.5 标了 `@deprecated`「do not add new listeners」，账本补扫已迁到 `agent/pre-step`）
- `agent/inbox/claimed` 广播（0.2.2+ 宿主的 claim-time 决策窗口）与 `agent.model.select()` API
- `Session` 事件读取：`agent/pre-step` 里优先 `await session.readEvents()`（rc.5 的 Promise API）；
  缺失时回退旧的 `snapshotEvents()` → `ownEvents()` → `eventAt()`/`seq` → `events` 探测。
  rc.5 已把 `snapshotEvents()` 标成「new calls prohibited」，因此有 `readEvents()` 时绝不调它
- `llm` 服务 `resolveModelInfo(provider, model)`（0.2.0 档位表来源）。返回里**没有
  `reasoning` 字段**= 该路由没有档位，0.3.5 起记成空档位表并永不调度（0.3.4 之前会冒充
  默认三档下发，撞上适配器的 `UNSUPPORTED_REASONING_EFFORT`）；`INVALID_MODEL_REASONING`
  同样按"无档位"处理，其他错误（传输、未知模型）不缓存、下次重试
- `settings` 服务现代 `describe` / `update`（ns = profile entry id；`ctx.fiber.entry` 在
  rc.5 可用，插件仍优先用它、失败再兜底 entry id）。**热路径不再调 `describe()`**：装配时
  拿到的 volatile 字段是真·活引用（`{get()}`），每次直接读，0.3.5 起每个请求省一次
  `describe` 全量枚举
- client 侧 `conversation.input.right` 插槽、`modelSelection` 会话投影、
  `configForms`、`sessions` 服务（嵌套 `ctx.inject` 捕获）
- client 注入包名：`dsh-client-ui-renderer` / `dsh-client-locale` /
  `dsh-client-ui-settings` / `dsh-api-remotes`（rc.3 中实际提供 `slots` / `locale` /
  `configForms` / `remote.settings` 的四个包）
- `commands` 服务（`/effort` 命令，0.4.0）：`ctx.inject(['commands'])` 拿不到就静默不注册，
  老宿主上插件其余功能照常
- `agent/pre-step` 钩子（0.4.2 当步升档，0.5.0 成为权威决策点）：`preStep(target, position)` 里
  `payload.modelSelection` 与本步 decision 的 `selection` 是同一对象，类型标注为 `Readonly`；
  钩子异步且早于步骤准备，所以可先 `await` 打分/档位探测再写回 `reasoningEffort` 当步生效。
  0.5.0 不再假设运行时一定未冻结：`Object.isFrozen` 为真时告警一次并退回 `agent.model.select()`
  把抬升排队到下一步。钩子注册用 `{ prepend: true }`，与宿主 `installModelSelection` 同款
- `credentials` 服务（0.5.0 打分凭据）：`ctx.credentials.resolve(ref)` 每次操作现查；
  client 侧 `ctx.remote.credentials.set(ref, value)` 存 key；`role('secret')` 字段由宿主脱敏
- **版本闸门（0.5.1 实锤）**：`dsh-app-boot` 的 `unmetRequirements()` 只看 `engines.dsh`（写了它就完全忽略
  `peerDependencies`），用 `semver.satisfies(runtime, range, { includePrerelease: true })` 判定。上界写到
  `<0.4.0-0` 会把所有 `0.4.0-rc.N` 排除在外（`0.4.0-0` 低于任何 rc）。不满足时该行在 `prepareProfileEntries()`
  被丢弃，只在 stderr 留一行 `disabling profile plugin`。`profiles/<p>/compatibility.json` 里的豁免按
  `name@version` 精确记（如 `"dsh-effort-auto-toggle@0.5.1": ["0.4.0-rc.1"]`），**换版本即失效**——所以升版时
  要么把上界抬到下一个 minor（如 `<0.5.0-0`），要么给新版本补新豁免。0.5.1 已抬到 `<0.5.0-0`。

**主动放弃的宿主面**：`appendPluginRecord`（会话内自埋点）与 `sessionProjections` 投影注册。
前者所在的 `@deepseek-ai/dsh-session` 不在 profile 依赖里，local plugin 解析不到；
后者要求 `stateSchema` 是真 zod schema（框架调 `.parse()`，schemastery 没有）。0.4.0 用
账本 plan 行达到同样的"决策可归因"目标，代价是一行 JSONL，不新增任何依赖。

宿主更新若改动这些锚点，本插件需要跟进；欢迎提 issue。

## License

MIT
