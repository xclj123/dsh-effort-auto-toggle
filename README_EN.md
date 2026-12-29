# dsh-effort-auto-toggle

A reasoning-effort scheduler for the DeepSeek Harness (DSH) desktop app: an
**Auto** button next to the model selector in the composer. Lit — the plugin
picks `reasoning_effort` for every request based on message complexity; dim —
native manual picking, and the effort dropdown in the model picker stays
untouched (no fake entries injected).

![screenshot](docs/screenshot.jpg)

Forked from `dsh-adaptive-effort`, which injected an "auto" entry into the
effort dropdown; switching models or a stale snapshot could forward it to the
provider and trigger `UNSUPPORTED_REASONING_EFFORT`. This fork moves "auto"
onto a standalone button and sanitises every non-real effort on the
passthrough path, killing that class of errors at the root.

## Features

- **Toggle button**: lit = auto scheduling; dim = native manual picking, and
  turning it off restores the effort you had selected before going auto.
- **Model-adaptive ladders** (0.2.0+): no hard-coded low/high/max. Each
  request asks the host `llm` service for the model's real effort list
  (glm-5.3 is low/high/max; other adapters may be low/high/highx/max/ultra)
  and maps the scheduler's three semantic tiers onto it: light -> lightest,
  heavy -> heaviest, mid -> about the 2/3 position.
- **Complexity scoring**: a small model on any OpenAI-compatible endpoint
  (thinking disabled on the scorer call — fast and cheap); zero-dependency
  heuristic fallback (keywords + length + code fences) when the key, network
  or timeout fails. Fallback results are NOT cached — the next message
  retries the scorer. **A scorer failure is now negatively cached for 60 s**
  (0.3.4): during the cooldown the heuristic verdict applies immediately instead
  of paying a full timeout on every step, and the scorer is retried once the
  cooldown expires. The scorer's verdict is authoritative; the heuristic
  only overrides it on an explicit heavy-keyword pile-up (score >= 70) against
  a low verdict (0.3.3).
- **Graded tool-load escalation** (session-scoped): tool calls inside the last
  10 minutes buy rungs by argument size — >= 800 characters buys one rung,
  >= 3200 buys two, saturating at the heaviest rung (0.3.4). The old code had a
  dead zone: anything between 800 and 3199 characters changed nothing, so a
  3000-character `apply_patch` was treated exactly like a bare `ls`. A bare `ls`
  still never lifts the session (0.3.3), a mid-size patch buys one rung, a big
  one buys two. A hand-picked effort is never escalated.
- **Manual wins**: a hand-picked effort always passes through untouched,
  including adapter-specific names like `ultra`.
- **GLM-5.3 safe**: a manual `off` on forced-thinking models is clamped to
  the ladder's lightest rung instead of an API error.
- **Live labels**: the lit button shows the real effort id (`Auto·low`,
  `Auto·highx`), per-reply badges mirror it, in the adapter's own English
  naming.
- **Ledger**: every decision plus observed token usage lands in JSONL under
  `~/.dsh/effort-auto-toggle/`, with a markdown report. Decisions are written as
  separate `plan` rows first (0.4.0), so a restart, a restored session or a
  different process picking up the file can still explain why a step ran at the
  effort it did.
- **Manual vs echo** (0.4.0): the host feeds the plugin's own last write back
  into the next request, so a baseline diff separates "the user picked this"
  from "this is our own echo" — a hand pick is honoured immediately, an echo is
  never mistaken for one.
- **Decision chip** (0.4.0): the button tooltip gains a `last decision` line,
  e.g. `low · minimax 12 → low` (semantic tier · scorer source score → wire
  effort). It rides the same settings write as the savings line, so the hot
  path pays nothing extra.
- **`/effort` command** (0.4.0): `/effort` (= status) shows the switch, the
  model, the ladder, the current wire effort, the last decision and the savings
  line; `/effort on|off` flips scheduling; `/effort low|high|max` pins a rung.
  Since 0.4.2 it also takes `--json` (one machine-readable object), `--dry-run`
  (`-n`, say what would happen and write nothing), and `--help` (`-h`); every
  non-JSON line is clipped to 100 columns.
- **Same-step upgrade** (0.4.2): a new `agent/pre-step` hook. A heavy tool call
  used to lift the tier only from the *next* request; now it raises the effort
  of the step that made the call. Upgrade-only — it never lowers a level and
  never fights a manual pick.
- **Cost estimate** (0.4.0): the report prices every step against a built-in
  catalog (deepseek / glm / minimax / kimi / qwen / doubao, including DeepSeek's
  peak/off-peak schedule). A model outside the catalog is reported as
  "unpriced" rather than guessed; `<ledger dir>/prices.json` adds your own
  rates.
- **Scorer key in the host credential store** (0.5.0): the key-tip saves a
  pasted key through `remote.credentials.set(ref, value)`; every score call
  resolves it via `ctx.credentials.resolve(minimaxApiKeyEnv)` (default
  `MINIMAX_API_KEY`) and nothing is cached across calls, so rotations take
  effect immediately. The secret never enters plugin settings, ledger rows or
  logs. `minimaxApiKey` stays as a legacy literal override marked
  `role('secret')` (redacted by the settings API). A missing key falls back to
  the heuristic with an explicit `no scorer key (REF)` note and never calls
  fetch. The tooltip and `/effort status` report the honest scorer state.
- **Context envelope + confidence calibration** (0.5.0): the scorer receives a
  compact `[会话上下文]` block before the message — previous tier, how the last
  turn ended, tool failures in the last 10 minutes, a pending-todo hint and a
  short assistant digest. A verdict with no numeric score, or within 5 points of
  a tier boundary, is low-confidence and rounds **up** (low 32 → high), recorded
  as `minimax+calibrated`.
- **Mid-turn stickiness / turn ratchet** (0.5.0): once a turn reaches a rung it
  never drops below it inside that turn; the next turn starts fresh and may fall
  back. Native manual picks and `/effort low|high|max` while auto stays on are
  respected per session — the scheduler stands aside until auto is toggled off
  and on again. State is keyed per session, so subagents cannot read or clear
  the parent's pick.
- **Subagent policy** (0.5.0): `subagentPolicy` = `cap` (default: never above
  high) / `inherit` (same scheduler) / `off` (untouched).
- **Host API migration** (0.5.0): ledger catch-up moved to `agent/pre-step` and
  awaits the promise-based `session.readEvents()`; on a modern host
  `agent/request` is observation only. If `payload.modelSelection` is frozen,
  the plugin warns once and queues the raised effort through
  `agent.model.select()` for the next step.

## Requirements

- DeepSeek Harness desktop 0.2.1 through **0.4.0-rc.1** (anchor list under
  "Compatibility"; since 0.5.1 `engines.dsh` reaches `<0.5.0-0`, so 0.4.x loads
  without an exemption)
- Node.js >= 20 (for the installer and tests; the DSH-bundled node works)

A scorer model is OPTIONAL: install with `--mode heuristic` and it runs on
the pure heuristic — less accurate than a small scoring model, zero setup.

## Install

```bash
git clone <repo-url>
cd dsh-effort-auto-toggle

# list the profiles on this machine (auto-discovers ~/.dsh/profiles/)
node tools/install.mjs

# install into a TEST profile first (recommended)
node tools/install.mjs --profile "<profile dir>"

# with a scorer endpoint (any OpenAI-compatible chat API)
node tools/install.mjs --profile "<profile dir>"   --mode minimax --minimax-key <your-key>   --minimax-url https://open.bigmodel.cn/api/coding/paas/v4   --minimax-model glm-5.3-flash

# the live "desktop" profile requires an explicit --force
node tools/install.mjs --profile "<...>/profiles/desktop" --force <same options>
```

**Restart DSH** after installing. The installer is idempotent, backs up every
file it rewrites (`.bak-<timestamp>`), and supports `--dry-run`.
Cross-platform: profiles are auto-discovered under `~/.dsh/profiles/` via
`os.homedir()` + `path.join` (Windows / macOS / Linux).

## Configuration

> On first arming with no scorer key configured, a popover above the composer toggle lets the user paste a key (saved into the host credential store, not plugin settings), switch to the keyless heuristic mode, or dismiss.

Written into the profile's `cordis.patch.yml` at install time; afterwards
editable on the settings card (no restart needed):

| field | default | meaning |
|---|---|---|
| `enabled` | `true` | master switch |
| `autoOn` | `false` | current button state (lit = true) |
| `mode` | `minimax` | `minimax` (LLM scorer) / `heuristic` |
| `minimaxApiKeyEnv` | `MINIMAX_API_KEY` | credential reference resolved through the host credentials service on every score call |
| `minimaxApiKey` | — | legacy literal override, `role('secret')` (redacted); prefer the reference above |
| `minimaxBaseUrl` | — | OpenAI-compatible chat base URL |
| `minimaxModel` | — | scorer model (pick something cheap and fast) |
| `allowToolUpgrade` | `true` | continuity upgrade switch |
| `subagentPolicy` | `cap` | subagents: `inherit` / `cap` (≤ high) / `off` |
| `scorerSummary` | read-only | host-pushed scorer state for the tooltip; never contains a key |

YAML-only fields: `scoreTimeoutMs` (default 9000ms), `clampForcedThinkingOff`
(default true), `ledgerDir` (default `~/.dsh/effort-auto-toggle`).

## Usage

1. After restarting DSH, an Auto button appears left of the model selector
   (dim).
2. Click it — from the next message on, efforts are scheduled; the button
   label tracks the actually-used effort (`Auto·low` -> `Auto·high` -> ...).
3. Click again to dim — your pre-auto manual pick is restored, everything
   behaves natively.
4. Each reply carries a badge with the effort actually used.
5. `/effort` in the composer shows the state and can flip the switch or pin a
   rung (`/effort on` / `off` / `low` / `high` / `max`). `/effort status --json`
   is for scripts, `/effort max -n` previews a change, `/effort help` lists the
   flags.

## Ledger & report

```bash
node lib/report.js <sessionId-prefix>   # per-session scheduling/token report
```

The report prints two tables: **actual effort** (bucketed dynamically by the
effort that really ran — a single-level model shows only `high`, a five-level
one adds `highx`/`ultra`, lightest first) and **classifier verdict** (bucketed
by semantic tier). They disagree on purpose: a semantic `low` on a one-level
model necessarily executes as `high`.

The report also folds replayed duplicate rows (and says how many), estimates
downshift savings against an always-heaviest counterfactual, and prices the run
with the built-in catalog (`估算费用：¥51.88（另有 6225 步未计价…）`).

Add rates with `<ledger dir>/prices.json`, keyed by `provider`, `model` or
`provider|model`, value `{"inputMiss": 4, "cacheRead": 0.8, "output": 18}`
(per million tokens, CNY).

Decision rows and usage rows are separate: `{"kind":"plan",…}` records why that
effort was chosen, the usage row records what the step actually cost;
`lib/report.js` counts usage rows only.

## Repository layout

```
lib/            plugin runtime (host-side index.js, browser bundle client.js, pure modules)
test/           node --test, zero dependencies
tools/          install.mjs (installs into a profile), check.mjs (self-check)
dist/           published tarballs (*.tgz), byte-identical to the GitHub Release assets
docs/           icon and screenshot used by the marketplace card
cordis.patch.yml  bundle patch (dsh.bundle.patch)
```

The report reads the live ledger from `~/.dsh/effort-auto-toggle/`; no runtime ledger is kept in the repo.

## Uninstall

```bash
node tools/install.mjs --profile "<profile dir>" --remove
```

Restores `package.json` / `cordis.patch.yml` and removes the plugin files;
restart DSH.

## Tests

```bash
npm test              # 114 cases, zero-dependency (node --test), no npm install
node tools/check.mjs  # self-check: d.ts vs exports, packed files, readEvents probe
```

Covers: passthrough sanitisation, manual wins, full armed scheduling on a
5-rung model, graded tool-load escalation, scorer backoff, capability guards
(a model with no dial is never scheduled), ledger plan rows and cross-process
attribution, the baseline diff (echo vs hand pick), the `/effort` command,
price matching and cost estimates, report de-duplication, button tier labels
(incl. degradation without a sessions service), async `readEvents()` and the
frozen-selection fallback, the per-turn ratchet, per-session manual picks,
credential resolution and rotation, the context envelope with upward
calibration, and the three subagent policies.

## Differences vs dsh-adaptive-effort

| | adaptive-effort (upstream) | this fork |
|---|---|---|
| auto entry | "auto" injected into the dropdown | standalone button, dropdown untouched |
| `auto` leakage | possible (API error) | sanitised on every passthrough |
| ladder | hard-coded low/high/max | model-adaptive (0.2.0+) |
| labels | localized | adapter-native English ids |
| fallback caching | fallback cached, sticks for the turn | not cached, retried next message |
| continuity | leaks across sessions | session-scoped (0.1.5+) |
| host settings API | legacy `register()` (silently dead on new hosts) | modern describe/update (0.1.2+) |

## Compatibility

Host anchor points (verified against the DSH 0.2.2-rc.3, 0.2.2-rc.5, 0.3.0-rc.2, 0.3.0-rc.5 and 0.4.0-rc.1 asar; 0.5.0 audited against rc.5 on 2026-12-26; 0.5.1 re-audited against rc.1 on 2026-12-29):

**DSH 0.2.1 through 0.4.0-rc.1 (`engines.dsh: ">=0.2.1 <0.5.0-0"`)**: the plugin
probes the host at runtime — legacy hosts keep the `agent/request` rewrite path,
modern hosts (where effort rides `agent.model.select()` and `agent/request` is
validated read-only) switch to the claim-time decision path automatically.

- `agent/inbox/claimed` broadcast (the claim-time decision window on 0.2.2+ hosts) and the `agent.model.select()` API
- `session/event` (**the ledger's primary write path**: a usage row is written as
  soon as the host reports it, no longer requiring `agent/request` — 0.3.4)
- `agent/request` waterfall (registered with prepend; on 0.2.2+ hosts it is
  observation only: no select, no scoring, no catch-up, no plan rows. rc.5
  marks it `@deprecated` "do not add new listeners"; ledger catch-up moved to
  `agent/pre-step`)
- `llm` service `resolveModelInfo(provider, model)` — the 0.2.0 ladder source. Info with
  **no `reasoning` block** means "this route has no dial": 0.3.5+ remembers an empty ladder
  and never schedules against it (before 0.3.5 it pretended the default three levels and
  earned `UNSUPPORTED_REASONING_EFFORT` from the adapter). `INVALID_MODEL_REASONING` is
  treated the same way; transport/unknown-model errors are not cached and retried
- `settings` service modern `describe` / `update` (ns = profile entry id). The hot path
  no longer calls `describe()`: the volatile fields handed over at assembly are live
  `{get()}` refs, so 0.3.5+ reads them directly instead of re-enumerating the form on
  every request
- `Session` event reads: inside `agent/pre-step` the plugin first awaits the
  promise API `session.readEvents()` (rc.5); only when it is absent does it fall
  back to `snapshotEvents()` → `ownEvents()` → `eventAt()`/`seq` → `events`.
  rc.5 marks `snapshotEvents()` as "new calls prohibited", so it is never called
  while `readEvents()` exists
- client side: `conversation.input.right` slot, `modelSelection` session
  projection, `configForms`, `sessions` service (captured via nested
  `ctx.inject`)
- client package list: `dsh-client-ui-renderer` / `dsh-client-locale` /
  `dsh-client-ui-settings` / `dsh-api-remotes`
- `commands` service (the `/effort` command, 0.4.0): registered through
  `ctx.inject(['commands'])`; a host without the service simply never sees the
  command, everything else keeps working
- `agent/pre-step` hook (0.4.2 same-step upgrade; 0.5.0 authoritative decision
  point): `preStep(target, position)` hands the plugin `payload.modelSelection`,
  the same object as this step's decision selection, typed `Readonly`. The hook
  is async and runs before step preparation, so it may `await` a ladder probe or
  the scorer and write `reasoningEffort` back for same-step effect. Since 0.5.0
  it no longer assumes the runtime object is unfrozen: when `Object.isFrozen` is
  true it warns once and falls back to `agent.model.select()`, queueing the
  raise for the next step. Registered with `{ prepend: true }`
- `credentials` service (0.5.0 scorer key): `ctx.credentials.resolve(ref)` on
  every operation; client-side `ctx.remote.credentials.set(ref, value)` stores
  the key; `role('secret')` fields are redacted by the host settings API
- **Version gate (proven in 0.5.1)**: `dsh-app-boot`'s `unmetRequirements()`
  decides on `engines.dsh` alone (peerDependencies are ignored when it is
  present) with `semver.satisfies(runtime, range, { includePrerelease: true })`.
  An upper bound of `<0.4.0-0` excludes every `0.4.0-rc.N` (the bound `0.4.0-0`
  sorts below all rc prereleases). A mismatch drops the row in
  `prepareProfileEntries()` with only a `disabling profile plugin` stderr line.
  `profiles/<p>/compatibility.json` exemptions are exact (`name@version` ->
  runtime versions), so they do not carry over to a new plugin release. On each
  DSH bump either raise the bound to the next minor (`<0.5.0-0`) or grant the
  new version a fresh exemption; 0.5.1 raises the bound.

**Deliberately not used**: `appendPluginRecord` (in-session plugin records) and
`sessionProjections` registration. The former lives in
`@deepseek-ai/dsh-session`, which is not a profile dependency, so a local plugin
cannot resolve it; the latter requires `stateSchema` to be a real zod schema
(the framework calls `.parse()`, schemastery has none). 0.4.0 reaches the same
"the decision is attributable" goal with a plan row in the ledger — one line of
JSONL, no new dependency.

If a host update moves these anchors the plugin needs to follow; issues
welcome.

## License

MIT
