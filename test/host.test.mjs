/**
 * Offline host-half tests for dsh-effort-auto-toggle.
 *
 * No DSH process, no network, no live profile: `apply()` is driven through a
 * fake cordis context, so the exact wiring cordis uses (ctx.on / ctx.inject /
 * settings scope) is exercised without touching the running app.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { format } from 'node:util';
import { apply, DEFAULT_CONFIG , statsSummaryOf, __resetModelCache, __noteObservedEffort } from '../lib/index.js';
import { buildReport, Ledger, renderReport, __disposeLedgers } from '../lib/ledger.js';
import { costOf, isPeakBeijing, priceFor } from '../lib/pricing.js';

const AUTO = 'auto';
const WIRE = ['off', 'low', 'high', 'max'];

function harness(overrides = {}, efforts = [{ id: 'low' }, { id: 'high' }, { id: 'max' }], opts = {}) {
  // The ladder cache is per process; a test that changes resolveModelInfo's
  // answer must not inherit the previous test's resolved ladder.
  __resetModelCache();
  const dir = mkdtempSync(join(tmpdir(), 'effort-toggle-'));
  const store = { ...DEFAULT_CONFIG, mode: 'heuristic', ledgerDir: dir, ...overrides };
  const handlers = new Map();
  // 0.2.3: simulate a host 0.2.2+ agent carrying the model selection API.
  const modern = opts.modern === true;
  const selectCalls = [];
  const selection = { provider: 'bigmodel', model: 'glm-5.3-3-step', reasoningEffort: 'max' };
  const logs = { info: [], warn: [] };
  const listeners = new Set();
  const scope = {
    get: () => store,
    set: (key, value) => { store[key] = value; for (const l of listeners) l(); },
    unset: (key) => { delete store[key]; for (const l of listeners) l(); },
    subscribe: (l) => { listeners.add(l); return () => listeners.delete(l); },
    getSnapshot: () => ({ status: 'ok', writable: true, value: store }),
    watch: (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
  };
  // 0.4.0: `/effort` needs a commands service; the harness captures whatever the
  // plugin registers so a test can invoke the handler exactly like the host does.
  const commands = new Map();
  const ctx = {
    logger: {
      info: (msg, ...args) => logs.info.push(format(msg, ...args)),
      warn: (msg, ...args) => logs.warn.push(format(msg, ...args)),
    },
    on: (name, cb, opts) => { handlers.set(name, { cb, opts }); return () => handlers.delete(name); },
    inject: (deps, fn) => {
      if (deps.includes('llm'))
        fn({ llm: { resolveModelInfo: async () => {
          if (opts.llmError)
            throw Object.assign(new Error('resolve failed'), { code: opts.llmError });
          // 0.3.5: the host omits `reasoning` entirely for a route with no dial.
          if (opts.noReasoning)
            return { provider: 'bigmodel', id: 'no-dial' };
          return { provider: 'bigmodel', id: 'glm-5.3-' + efforts.length + '-step', reasoning: { efforts } };
        } } });
      if (deps.includes('commands'))
        fn({
          commands: {
            register: (definition) => {
              commands.set(definition.name, definition);
              return () => commands.delete(definition.name);
            },
          },
        });
      if (deps.includes('credentials') && opts.credentials)
        fn({ credentials: opts.credentials });
      if (deps.includes('settings'))
        fn({
          settings: {
            describe: () => {
              if (opts.describeThrows)
                throw new Error('describe() must not run on the hot path');
              return [{ ns: 'dsh-effort-auto-toggle', value: { ...store } }];
            },
            update: (ns, patch) => { Object.assign(store, patch); },
          },
          effect: (f) => { f(); return () => {}; },
        });
    },
    effect: (fn) => fn(),
    get: () => undefined,
  };
  // 0.3.5: a real profile hands over live volatile refs; `opts.liveRefs`
  // exercises that shape (and `describeThrows` proves describe() is not needed).
  if (opts.liveRefs) {
    const refs = {};
    for (const [k, v] of Object.entries(store)) refs[k] = { get: () => store[k] };
    apply(ctx, refs);
  }
  else {
    apply(ctx, store);
  }
  const modelApi = modern
    ? {
        current: () => ({ ...selection }),
        select: (s) => { selectCalls.push({ ...s }); Object.assign(selection, s); },
      }
    : null;
  // dsh 0.2.2-rc.3 Session has no `events` getter — it exposes a snapshot
  // reader instead. The default mock mirrors the CURRENT host; pass
  // `legacySession: true` to exercise the pre-rc.3 array shape.
  const agentOf = (events = [], aopts = {}) => {
    const asyncRead = aopts.promiseEvents === true || opts.promiseEvents === true;
    const session = opts.legacySession
      ? { id: 'sess-1', events }
      : asyncRead
        ? {
            id: 'sess-1', seq: events.length,
            // rc.5 promise API; snapshotEvents is forbidden for new calls.
            readEvents: opts.failReadEvents
                ? () => { throw new Error('readEvents exploded'); }
                : () => Promise.resolve(events),
            snapshotEvents: opts.failReadEvents
                ? () => events
                : () => { logs.warn.push('snapshotEvents must not be called when readEvents() exists'); return []; },
            ownEvents: () => events,
            header: aopts.subagent ? { id: 'sess-1', origin: 'subagent', delegationDepth: 1 } : { id: 'sess-1' },
          }
        : {
            id: 'sess-1', seq: events.length, snapshotEvents: () => events, ownEvents: () => events,
            header: aopts.subagent ? { id: 'sess-1', origin: 'subagent', delegationDepth: 1 } : { id: 'sess-1' },
          };
    return { session, ...(modelApi ? { model: modelApi } : {}) };
  };
  const request = (seed, events = [], turn = 1, step = 1) =>
    handlers.get('agent/request').cb(
      { turn, step, agent: agentOf(events) },
      async () => ({ provider: 'bigmodel', model: 'glm-5.3-' + efforts.length + '-step', ...seed }),
    );
  const claim = (text, turn = 1, aopts = {}) =>
    handlers.get('agent/inbox/claimed').cb({ message: { role: 'user', content: [{ type: 'text', text }] }, turn, agent: agentOf([], aopts) });
  const broadcast = (session, event) => handlers.get('session/event').cb(session, event);
  // 0.4.2: the host runs `agent/pre-step` before every step and reads the step's
  // selection straight off the payload, so the harness must expose the same
  // object the plugin is allowed to mutate.
  const preStep = async (events = [], turn = 1, step = 2, popts = {}) => {
    const agent = agentOf(events, popts);
    // The real host hands pre-step the step's OWN selection object and reads the
    // same reference afterwards. `frozenSelection` simulates a host that made
    // Readonly<> a runtime freeze.
    const stepSelection = popts.frozenSelection ? Object.freeze({ ...selection }) : selection;
    const payload = { agent, messages: [], turn, step, signal: { aborted: false }, modelSelection: stepSelection };
    const handler = handlers.get('agent/pre-step');
    if (!handler) throw new Error('agent/pre-step is not registered');
    const decision = await handler.cb(payload, async () => ({ kind: 'enter', messages: [] }));
    return { decision, payload, effort: payload.modelSelection.reasoningEffort };
  };
  // 0.2.7: the toggle's source of truth is back to the settings value (the
  // client writes through the remote.settings RPC); arm() flips the store.
  const arm = (on) => { store.autoOn = on; };
  // 0.5.1: ledger appends are fire-and-forget. On Windows rmSync fails with
  // ENOTEMPTY while an appendFile handle is still open, and its blocking retry
  // loop would prevent that append from ever completing. So dispose, wait for
  // the queue to drain (handles closed), then remove. Sync tests call this
  // without awaiting; the removal still happens once the queue settles.
  const cleanup = () => __disposeLedgers()
    .then(() => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }))
    .catch(() => {});
  return { dir, logs, request, claim, store, broadcast, preStep, selection, selectCalls, commands, arm, cleanup };
}

const userMsg = (text) => ({ type: 'user/message', data: { role: 'user', content: [{ type: 'text', text }] } });

test('defaults: auto is off, so the plugin is inert until the button is pressed', () => {
  assert.equal(DEFAULT_CONFIG.autoOn, false);
  assert.equal(DEFAULT_CONFIG.enabled, true);
});

test('passthrough: a leftover "auto" never reaches the provider (the UNSUPPORTED_REASONING_EFFORT bug)', async () => {
  const h = harness();
  try {
    const out = await h.request({ reasoningEffort: AUTO });
    assert.equal(out.reasoningEffort, 'high');
    assert.ok(h.logs.warn.some((l) => l.includes('not accepted by the provider')), 'expected a sanitise warning');
  } finally { h.cleanup(); }
});

test('passthrough: a plain manual pick is returned untouched (same object)', async () => {
  const h = harness();
  try {
    const out = await h.request({ reasoningEffort: 'max' });
    assert.equal(out.reasoningEffort, 'max');
    assert.ok(!h.logs.info.some((l) => l.includes('->')), 'no override should be logged');
  } finally { h.cleanup(); }
});

test('passthrough: unsupported "medium" and an unset effort are handled', async () => {
  const h = harness();
  try {
    assert.equal((await h.request({ reasoningEffort: 'medium' })).reasoningEffort, 'high');
    const unset = await h.request({ reasoningEffort: undefined });
    assert.equal(unset.reasoningEffort, undefined, 'no selection on the wire means no override');
  } finally { h.cleanup(); }
});

test('passthrough: manual "off" on a forced-thinking model is clamped to low', async () => {
  const h = harness();
  try {
    const out = await h.request({ reasoningEffort: 'off' });
    assert.equal(out.reasoningEffort, 'low');
  } finally { h.cleanup(); }
});

test('armed: every scheduled effort is a real wire tier, never auto/off/medium', async () => {
  const h = harness();
  try {
    h.arm(true);
    for (const text of ['hi', 'refactor the whole scheduler and add tests for every branch', '跑一下测试']) {
      const out = await h.request({ reasoningEffort: AUTO }, [userMsg(text)]);
      assert.ok(WIRE.includes(out.reasoningEffort), `bad tier ${out.reasoningEffort}`);
      assert.notEqual(out.reasoningEffort, 'off');
      assert.notEqual(out.reasoningEffort, 'medium');
    }
    assert.ok(h.logs.info.some((l) => l.includes('=> effort=')), 'armed requests must go through the scheduler, not the sanitiser');
  } finally { h.cleanup(); }
});

test('disarm: the first request after the button goes dark restores the pre-auto manual effort', async () => {
  const h = harness();
  try {
    h.arm(true);
    const armed = await h.request({ reasoningEffort: 'max' }, [userMsg('hi')]);
    h.arm(false);
    const restored = await h.request({ reasoningEffort: armed.reasoningEffort }, [userMsg('hi')]);
    assert.equal(restored.reasoningEffort, 'max');
    const after = await h.request({ reasoningEffort: 'low' }, [userMsg('hi')]);
    assert.equal(after.reasoningEffort, 'low', 'once restored, the native picker rules again');
  } finally { h.cleanup(); }
});

test('disabled: config.enabled=false skips everything', async () => {
  const h = harness({ enabled: false });
  try {
    const out = await h.request({ reasoningEffort: AUTO });
    assert.equal(out.reasoningEffort, AUTO, 'a disabled plugin must not rewrite the effort');
  } finally { h.cleanup(); }
});

test("continuity is session-scoped: another session recent tool calls do not pin a fresh low message", async () => {
  const h = harness();
  try {
    h.arm(true);
    h.broadcast({ id: 'sess-other' }, { type: 'tool/call', data: { name: 'bash', arguments: 'x'.repeat(1290) } });
    const out = await h.request({ reasoningEffort: AUTO }, [userMsg('你好')]);
    assert.equal(out.reasoningEffort, 'low');
  } finally { h.cleanup(); }
});

test('continuity still pins low within the same session after recent tool activity', async () => {
  const h = harness();
  try {
    h.arm(true);
    h.broadcast({ id: 'sess-1' }, { type: 'tool/call', data: { name: 'bash', arguments: 'x'.repeat(900) } });
    const out = await h.request({ reasoningEffort: AUTO }, [userMsg('你好')]);
    assert.equal(out.reasoningEffort, 'high');
  } finally { h.cleanup(); }
});

// ---- 0.2.0 model-adaptive ladders ----
test('ladder mapping: semantic tiers land on the real levels of each model', async () => {
  const { buildLadder, semanticToLadder, guessSemantic, DEFAULT_LADDER } = await import('../lib/effort.js');
  // 5-level ladder: low,high,highx,max,ultra
  const five = buildLadder([{ id: 'off' }, { id: 'low' }, { id: 'high' }, { id: 'highx' }, { id: 'max' }, { id: 'ultra' }]);
  assert.deepEqual(five, ['low', 'high', 'highx', 'max', 'ultra']);
  assert.equal(semanticToLadder('low', five), 'low');
  assert.equal(semanticToLadder('high', five), 'highx');
  assert.equal(semanticToLadder('max', five), 'ultra');
  // classic 3-level: identity
  const three = buildLadder([{ id: 'low' }, { id: 'high' }, { id: 'max' }]);
  assert.equal(semanticToLadder('high', three), 'high');
  assert.equal(semanticToLadder('max', three), 'max');
  // 2-level collapse
  const two = ['low', 'high'];
  assert.equal(semanticToLadder('high', two), 'high');
  assert.equal(semanticToLadder('max', two), 'high');
  // degenerate input falls back to the default ladder
  assert.deepEqual(buildLadder(undefined), DEFAULT_LADDER);
  assert.deepEqual(buildLadder([]), DEFAULT_LADDER);
  // reverse mapping for the ledger
  assert.equal(guessSemantic('ultra', five), 'max');
  assert.equal(guessSemantic('highx', five), 'high');
  assert.equal(guessSemantic('low', five), 'low');
  assert.equal(guessSemantic('weird', five), 'high');
});

test('armed on a 5-level model: the scheduler emits real levels (ultra/heighx), never phantom ones', async () => {
  const five = [{ id: 'low' }, { id: 'high' }, { id: 'highx' }, { id: 'max' }, { id: 'ultra' }];
  const h = harness({}, five);
  try {
    h.arm(true);
    // three heavy keywords (refactor+debug+race) -> heuristic high -> highx
    const out = await h.request({ reasoningEffort: AUTO }, [userMsg('refactor the debug flow and fix it:\n```\nsome code\n```\nand keep the tail explicit')]);
    assert.equal(out.reasoningEffort, 'highx');
    // five stacked heavy signals -> heuristic max -> the heaviest real level
    const heavy = await h.request({ reasoningEffort: AUTO }, [userMsg('refactor the scheduler architecture, debug the race, optimiz perf')]);
    assert.equal(heavy.reasoningEffort, 'ultra');
    // idle chatter -> low stays the lightest real level
    const out2 = await h.request({ reasoningEffort: AUTO }, [userMsg('hi')]);
    assert.equal(out2.reasoningEffort, 'low');
  } finally { h.cleanup(); }
});

// ---- 0.2.3 host 0.2.2+ path: agent.model.select instead of request rewrite ----
// The host validates the waterfall result against the step's fixed selection
// (provider/model/reasoningEffort must be untouched); this mirrors that check.
function loopValidate(out, selection) {
  if (out.provider !== selection.provider || out.model !== selection.model)
    throw new Error('proposed model differs from the step selection');
  if (out.reasoningEffort !== selection.reasoningEffort)
    throw new Error('proposed effort differs from the step selection: use agent.model.select() before step preparation');
}

// The host's event carries `arguments` (session-events.js:argsSizeOf), not `args`.
const toolHeavy = (text) => ([
  userMsg(text),
  { type: 'tool/call', data: { name: 'read', arguments: { path: 'x'.repeat(2000) } } },
]);

test('0.4.2 pre-step: a heavy tool payload raises the level inside the same turn', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    await h.claim('看看这个函数');
    const atClaim = h.selection.reasoningEffort;
    assert.equal(atClaim, 'low');
    // The claim fires once per turn; only the per-step hook can react now.
    const { effort } = await h.preStep(toolHeavy('看看这个函数'), 1, 2);
    assert.equal(effort, 'high');
  } finally { h.cleanup(); }
});

test('0.4.2 pre-step: it never lowers a level the turn already reached', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    await h.claim('帮我设计一套完整的缓存架构，要求并发安全并写测试');
    assert.equal(h.selection.reasoningEffort, 'max');
    const { effort } = await h.preStep([userMsg('帮我设计一套完整的缓存架构，要求并发安全并写测试')], 1, 2);
    assert.equal(effort, 'max');
  } finally { h.cleanup(); }
});

test('0.4.2 pre-step: a manual pick is not escalated', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    // A first turn establishes our own baseline, then the user moves the picker
    // themselves: the change away from our write is what marks it manual.
    await h.claim('帮我设计一套完整的缓存架构，要求并发安全并写测试');
    assert.equal(h.selection.reasoningEffort, 'max');
    h.selection.reasoningEffort = 'low';
    await h.claim('看看这个函数');
    assert.equal(h.selection.reasoningEffort, 'low', 'the manual pick survives the claim');
    const { effort } = await h.preStep(toolHeavy('看看这个函数'), 2, 2);
    assert.equal(effort, 'low', 'a heavy tool payload must not override the user');
  } finally { h.cleanup(); }
});

test('0.4.2 pre-step: auto off means the hook is inert', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(false);
    const before = h.selection.reasoningEffort;
    const { effort } = await h.preStep(toolHeavy('看看这个函数'), 1, 2);
    assert.equal(effort, before);
  } finally { h.cleanup(); }
});

test('0.4.2 pre-step: a route with no reasoning dial is never touched', async () => {
  const h = harness({}, undefined, { modern: true, noReasoning: true });
  try {
    h.arm(true);
    const { effort } = await h.preStep(toolHeavy('看看这个函数'), 1, 2);
    assert.equal(effort, h.selection.reasoningEffort);
  } finally { h.cleanup(); }
});

test('modern claimed: a simple message selects low at claim time; the request stays read-only', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    h.claim('hi');
    assert.ok(h.selectCalls.some((s) => s.reasoningEffort === 'low'), 'claim must select low via agent.model.select');
    const sel = { ...h.selection };
    const out = await h.request({ reasoningEffort: sel.reasoningEffort });
    loopValidate(out, sel);
  } finally { h.cleanup(); }
});

test('0.5.0 modern request is observation-only: it never selects, scores or rewrites the wire', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    const sel = { ...h.selection }; // adapter default max
    const out = await h.request({ reasoningEffort: 'max' }, [userMsg('hi')]);
    loopValidate(out, sel);
    assert.equal(h.selectCalls.length, 0, 'the deprecated request hook must not queue selections any more');
  } finally { h.cleanup(); }
});

test('0.3.3 continuity: a heavy tool call lifts a low verdict exactly one rung, never to max', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    // A five-level model: max is a real level, so a self-bootstrapping rule would
    // be free to reach it. One continuity lift must still land on `high`.
    h.broadcast({ id: 'sess-1' }, { type: 'tool/call', data: { name: 'bash', arguments: 'x'.repeat(900) } });
    h.claim('你好');
    const efforts = h.selectCalls.map((s) => s.reasoningEffort);
    assert.ok(efforts.includes('high'), 'continuity must lift low to high');
    assert.ok(!efforts.includes('max'), `continuity must never escalate straight to max, saw ${JSON.stringify(efforts)}`);
  } finally { h.cleanup(); }
});

test('modern continuity: recent tool activity in the session pins the claim-time low up to high', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    h.broadcast({ id: 'sess-1' }, { type: 'tool/call', data: { name: 'bash', arguments: 'x'.repeat(900) } });
    h.claim('你好');
    assert.ok(h.selectCalls.some((s) => s.reasoningEffort === 'high'), 'continuity must bump the claim-time selection');
  } finally { h.cleanup(); }
});

test('modern disarm: the first passthrough after going dark restores the pre-auto manual pick via select()', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    await h.request({ reasoningEffort: 'max' }, [userMsg('hi')]); // observes: pre-auto wire was max
    await h.claim('hi'); // auto selects low for this turn
    assert.equal(h.selection.reasoningEffort, 'low');
    const armedCalls = h.selectCalls.length;
    h.arm(false);
    const sel = { ...h.selection }; // low (our select)
    const out = await h.request({ reasoningEffort: 'low' }); // passthrough at the wire the host holds
    loopValidate(out, sel);
    assert.ok(h.selectCalls.slice(armedCalls).some((s) => s.reasoningEffort === 'max'), 'disarm must restore the pre-auto manual effort');
  } finally { h.cleanup(); }
});

test('modern disarmed claim: manual off on a forced-thinking model is clamped to low once the ladder is cached', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    await h.request({ reasoningEffort: 'max' }, [userMsg('hi')]); // fills ladderCache via the llm service
    h.arm(false);
    h.selection.reasoningEffort = 'off';
    h.claim('hi');
    assert.ok(h.selectCalls.some((s) => s.reasoningEffort === 'low'), 'off must be clamped to the ladder floor on forced-thinking models');
  } finally { h.cleanup(); }
});

test('modern host with auto dark: a passthrough request is returned untouched (no select churn)', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    const sel = { ...h.selection };
    const out = await h.request({ reasoningEffort: 'max' });
    loopValidate(out, sel);
    assert.equal(h.selectCalls.length, 0, 'nothing should be selected while auto was never armed');
  } finally { h.cleanup(); }
});

// ===== 0.3.0 adaptive signals =====
const usageEvent = (turn, step, inputTokens, outputTokens) => ({
  type: 'assistant/message',
  data: { turn, step, usage: { inputTokens, outputTokens }, message: { source: { provider: 'bigmodel', model: 'glm-5.3-3-step' } } },
});




test('0.3.0 stats: the savings summary computes against the always-max baseline', async () => {
  const h = harness();
  try {
    h.arm(true);
    // 4 low steps (out 100) + 1 max step (out 600): always-max est = 600*5 = 3000, actual = 1000 -> saved ~67%
    // 0.3.5: usage rows arrive live (session/event). A restored log is no longer
    // replayed, so the test drives the same path production does.
    for (let s = 1; s <= 4; s += 1) h.broadcast({ id: 'sess-1' }, usageEvent(1, s, 5000, 100));
    h.broadcast({ id: 'sess-1' }, usageEvent(1, 5, 5000, 600));
    await h.request({ reasoningEffort: 'low' }, [userMsg('x')], 1, 1);
    await new Promise((r) => setTimeout(r, 30)); // let the throttled push settle
    assert.ok(/^saved ~\d+% output tokens vs always-max \(\d+ steps\)$/.test(h.store.statsSummary || ''), 'summary=' + h.store.statsSummary);
    // pure-function check of the full-turn math: 4 low (100) + 1 max (600) -> est 3000, actual 1000 -> 67%
    const sig = { steps: 5, outTokens: 1000, tierOut: new Map([['low', 400], ['max', 600]]), tierSteps: new Map([['low', 4], ['max', 1]]) };
    assert.ok(statsSummaryOf(sig).includes('saved ~67%'), statsSummaryOf(sig));
  } finally { h.cleanup(); }
});

test('0.3.0 stats: no boost leaks into a clean fresh session (regression)', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    h.claim('帮我起个游戏id', 1);
    assert.equal(h.selectCalls.at(-1).reasoningEffort, 'low', 'clean session still scores low');
  } finally { h.cleanup(); }
});

// ===== 0.3.1 failure signals =====
const toolResultEvent = (turn, step, text) => ({
  type: 'tool/result',
  data: { turn, step, message: { role: 'tool', toolCallId: 'call_' + turn + '_' + step, content: [{ type: 'text', text }] } },
});

test('0.3.1 fail boost: two failed tool results within 10 min stop the next low', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    h.broadcast({ id: 'sess-1' }, toolResultEvent(1, 1, 'ok listing'));
    h.broadcast({ id: 'sess-1' }, toolResultEvent(1, 2, 'python script output\n[exit code: 1]'));
    h.broadcast({ id: 'sess-1' }, toolResultEvent(1, 3, '[EXIT_CODE; effects: unknown; retry: never] Do not repeat.'));
    h.claim('帮我起个游戏id', 2);
    assert.equal(h.selectCalls.at(-1).reasoningEffort, 'high', 'two failures must bump low to high');
  } finally { h.cleanup(); }
});

test('0.3.1 fail boost: one failure alone does not bump', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    h.broadcast({ id: 'sess-1' }, toolResultEvent(1, 1, 'Traceback (most recent call last):\n  File "<stdin>"'));
    h.claim('帮我起个游戏id', 2);
    assert.equal(h.selectCalls.at(-1).reasoningEffort, 'low', 'single failure stays low');
  } finally { h.cleanup(); }
});

// ===== 0.3.3 rc.3 compatibility + routing regressions =====

test('0.3.3 readEvents: a rc.3 session without `events` still feeds the ledger', async () => {
  const h = harness();
  try {
    h.arm(true);
    // Step 1 plans and queues its decision; step 2 then ingests step 1's usage
    // row out of the event log. If readEvents() came back empty the ingest would
    // fall through to the recentUsage fallback and stamp `unknown`.
    await h.preStep([userMsg('你好')], 1, 1);
    const events = [userMsg('你好'), usageEvent(1, 1, 5000, 120)];
    await h.preStep(events, 1, 2);
    await new Promise((r) => setTimeout(r, 40));
    const { readdirSync, readFileSync } = await import('node:fs');
    const names = readdirSync(h.dir).filter((name) => name.startsWith('ledger-'));
    assert.equal(names.length, 1, 'one ledger file per session');
    const records = readFileSync(`${h.dir}/${names[0]}`, 'utf8').trim().split('\n').map((line) => JSON.parse(line)).filter((row) => row.kind !== 'plan');
    assert.equal(records.length, 1, 'the usage row must be ingested, not dropped');
    assert.notEqual(records[0].classifierSource, 'unknown', 'a snapshotEvents host must still produce a real decision');
    assert.notEqual(records[0].reason, 'fallback (no events on payload)', 'the events path must be the one used');
  } finally { h.cleanup(); }
});

test('0.3.3 readEvents: the legacy `session.events` array still works', async () => {
  const h = harness({}, undefined, { legacySession: true });
  try {
    h.arm(true);
    await h.preStep([userMsg('你好')], 1, 1);
    await h.preStep([userMsg('你好'), usageEvent(1, 1, 5000, 120)], 1, 2);
    await new Promise((r) => setTimeout(r, 40));
    const { readdirSync, readFileSync } = await import('node:fs');
    const names = readdirSync(h.dir).filter((name) => name.startsWith('ledger-'));
    assert.equal(names.length, 1);
    const records = readFileSync(`${h.dir}/${names[0]}`, 'utf8').trim().split('\n').map((line) => JSON.parse(line)).filter((row) => row.kind !== 'plan');
    assert.equal(records.length, 1, 'pre-rc.3 hosts keep working');
    assert.notEqual(records[0].classifierSource, 'unknown');
  } finally { h.cleanup(); }
});

test('0.3.3 continuity: a light tool call no longer pins the next chat message to high', async () => {
  const h = harness();
  try {
    h.arm(true);
    // A bare `ls`-sized call (args well under the 800-char floor) must not count
    // as "mid-work" — this is the case that kept 你好 on high all day.
    h.broadcast({ id: 'sess-1' }, { type: 'tool/call', data: { name: 'bash', arguments: 'ls -la' } });
    const out = await h.request({ reasoningEffort: AUTO }, [userMsg('你好')]);
    assert.equal(out.reasoningEffort, 'low', 'a short tool call is not continuity evidence');
  } finally { h.cleanup(); }
});

test('0.3.3 continuity: a heavy tool call still pins low up to high', async () => {
  const h = harness();
  try {
    h.arm(true);
    h.broadcast({ id: 'sess-1' }, { type: 'tool/call', data: { name: 'bash', arguments: 'x'.repeat(1200) } });
    const out = await h.request({ reasoningEffort: AUTO }, [userMsg('你好')]);
    assert.equal(out.reasoningEffort, 'high', 'real work still keeps the session off low');
  } finally { h.cleanup(); }
});

test('0.3.3 ledger report: five-level efforts stay distinct and never fall out of the report', async () => {
  const { buildReport } = await import('../lib/ledger.js');
  // Distinct steps: the report folds duplicates by session:turn:step, so three
  // efforts sharing one step would (correctly) collapse into one row.
  const rec = (tier, effort, outputTokens, step) => ({
    ts: 't', sessionId: 's', turn: 1, step, model: 'm', provider: 'p',
    tier, effort, reason: '', classifierSource: 'minimax', classifierScore: 20,
    inputTokens: 0, outputTokens, cacheReadTokens: 0, cacheWriteTokens: 0,
  });
  const report = buildReport([rec('low', 'low', 100, 1), rec('high', 'highx', 200, 2), rec('max', 'ultra', 600, 3)]);
  const effortSteps = Object.fromEntries(report.byEffort.map((row) => [row.effort, row.steps]));
  assert.deepEqual(effortSteps, { low: 1, highx: 1, ultra: 1 }, 'every wire effort id gets a bucket');
  assert.deepEqual(report.byEffort.map((row) => row.effort), ['low', 'highx', 'ultra'], 'lightest first');
  const tierSteps = Object.fromEntries(report.byTier.map((row) => [row.tier, row.steps]));
  assert.deepEqual(tierSteps, { low: 1, high: 1, max: 1 }, 'the verdict grouping still separates the three semantic tiers');
  assert.equal(report.totalOutput, 900);
});

test('0.3.3 cache accounting: prompt-cache tokens are recorded alongside the uncached input', async () => {
  const h = harness();
  try {
    h.arm(true);
    const cached = {
      type: 'assistant/message',
      data: {
        turn: 1, step: 1,
        usage: { inputTokens: 900, outputTokens: 150, cacheReadTokens: 4100, cacheWriteTokens: 250 },
        message: { source: { provider: 'bigmodel', model: 'glm-5.3-3-step' } },
      },
    };
    await h.preStep([userMsg('你好')], 1, 2);
    await h.preStep([userMsg('你好'), cached], 1, 2);
    await new Promise((r) => setTimeout(r, 40));
    const { readdirSync, readFileSync } = await import('node:fs');
    const names = readdirSync(h.dir).filter((name) => name.startsWith('ledger-'));
    const [record] = await ledgerRecords(h.dir);
    assert.equal(record.inputTokens, 900);
    assert.equal(record.cacheReadTokens, 4100);
    assert.equal(record.cacheWriteTokens, 250);
  } finally { h.cleanup(); }
});

test('0.3.1 calm: two short successful turns drop heuristic high back to low', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    // turn 1: 3 steps, no failures -> streak 1 (after turn 2 claim)
    await h.request({ reasoningEffort: 'high' }, [userMsg('看看这个目录结构')], 1, 1);
    for (const s of [1, 2, 3]) h.broadcast({ id: 'sess-1' }, usageEvent(1, s, 5000, 100));
    h.claim('帮我重构这个模块的架构：\n```\ncode\n```\n看看', 2); // 2 heavy keywords + fence -> 36 heuristic high, streak=1, calm not yet
    assert.equal(h.selectCalls.at(-1).reasoningEffort, 'high', 'streak 1 keeps heuristic high');
    // turn 2: 2 more clean steps -> streak 2 at turn 3 claim
    await h.request({ reasoningEffort: 'high' }, [userMsg('再看一下配置文件')], 2, 1);
    for (const s of [1, 2]) h.broadcast({ id: 'sess-1' }, usageEvent(2, s, 5000, 100));
    h.claim('再优化一下这段代码的性能：\n```\ncode\n```\n看看', 3); // heuristic high, calm drops to low
    assert.equal(h.selectCalls.at(-1).reasoningEffort, 'low', 'two calm turns must drop heuristic high to low');
  } finally { h.cleanup(); }
});

// ---------------------------------------------------------------------------
// 0.3.4: the ledger must not depend on the deprecated agent/request hook.
// ---------------------------------------------------------------------------

// Every row in the file, plan rows included (0.4.0 writes both).
const ledgerRows = async (dir) => {
  await new Promise((r) => setTimeout(r, 40));
  const { readdirSync, readFileSync } = await import('node:fs');
  const names = readdirSync(dir).filter((name) => name.startsWith('ledger-'));
  if (names.length === 0) return [];
  return readFileSync(`${dir}/${names[0]}`, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
};
// Usage rows only: plan rows are decisions, not steps.
const ledgerRecords = async (dir) => (await ledgerRows(dir)).filter((row) => row.kind !== 'plan');

test('0.3.4 ledger: a usage row writes itself from session/event, with no agent/request at all', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    h.claim('你好', 1);
    // No request() call anywhere in this test: the deprecated hook never fires.
    h.broadcast({ id: 'sess-1' }, usageEvent(1, 1, 5000, 120));
    const records = await ledgerRecords(h.dir);
    assert.equal(records.length, 1, 'the event stream alone must produce a ledger row');
    assert.equal(records[0].turn, 1);
    assert.equal(records[0].step, 1);
    assert.equal(records[0].outputTokens, 120);
    assert.equal(records[0].classifierSource, 'heuristic', 'the claim-time verdict is attributed');
    assert.equal(records[0].tier, 'low');
    assert.equal(records[0].effort, 'low');
  } finally { h.cleanup(); }
});

test('0.3.4 ledger: the same turn:step is never written twice by the two paths', async () => {
  const h = harness();
  try {
    h.arm(true);
    const events = [userMsg('你好'), usageEvent(1, 1, 5000, 120)];
    h.broadcast({ id: 'sess-1' }, usageEvent(1, 1, 5000, 120)); // event path writes it
    await h.request({ reasoningEffort: AUTO }, events, 1, 2);   // catch-up path sees the same row
    const records = await ledgerRecords(h.dir);
    assert.equal(records.length, 1, 'recordUsage dedupes by session:turn:step');
  } finally { h.cleanup(); }
});

test('0.3.5 ledger: a restored session is not replayed into the file', async () => {
  const h = harness();
  try {
    h.arm(true);
    // Two rows already in the log from a previous process; neither was
    // broadcast live. 0.3.4 re-read the whole log here and wrote both back out
    // as "无记录（插件中途启用或会话恢复）" rows — a third of the ledger.
    const events = [userMsg('你好'), usageEvent(1, 1, 5000, 120), usageEvent(1, 2, 6000, 80)];
    await h.request({ reasoningEffort: AUTO }, events, 1, 3);
    const records = await ledgerRecords(h.dir);
    assert.equal(records.length, 0, 'first sight of a session must not backfill it');
  } finally { h.cleanup(); }
});

test('0.3.5 ledger: a row already on disk survives a restart without being written twice', async () => {
  const h = harness();
  try {
    h.arm(true);
    const existing = {
      ts: 't', sessionId: 'sess-1', turn: 1, step: 1, model: 'glm-5.3-3-step', provider: 'bigmodel',
      tier: 'low', effort: 'low', reason: 'live', classifierSource: 'heuristic', classifierScore: 10,
      inputTokens: 5000, outputTokens: 120, cacheReadTokens: 0, cacheWriteTokens: 0,
    };
    writeFileSync(join(h.dir, 'ledger-sess-1.jsonl'), JSON.stringify(existing) + '\n');
    h.broadcast({ id: 'sess-1' }, usageEvent(1, 1, 5000, 120)); // same step, fresh process
    const records = await ledgerRecords(h.dir);
    assert.equal(records.length, 1, 'the on-disk key set must suppress the rewrite');
    assert.equal(records[0].reason, 'live', 'the original row is kept, not appended to');
  } finally { h.cleanup(); }
});

test('0.3.5 report: replay duplicates are folded and counted', async () => {
  const { buildReport } = await import('../lib/ledger.js');
  const rec = (step, outputTokens, reason) => ({
    ts: 't', sessionId: 's', turn: 1, step, model: 'm', provider: 'p',
    tier: 'low', effort: 'low', reason, classifierSource: 'heuristic', classifierScore: 0,
    inputTokens: 0, outputTokens, cacheReadTokens: 0, cacheWriteTokens: 0,
  });
  const report = buildReport([rec(1, 100, 'live'), rec(1, 100, 'replay'), rec(2, 100, 'live')]);
  assert.equal(report.records.length, 2, 'one row per session:turn:step');
  assert.equal(report.replayRows, 1, 'the dropped row is reported, not silently ignored');
  assert.equal(report.totalOutput, 200, 'duplicates must not double the token total');
});

test('0.3.5 capability guard: a route with no reasoning block is never scheduled', async () => {
  const h = harness({}, undefined, { modern: true, noReasoning: true });
  try {
    h.arm(true);
    // First request fills the ladder cache with the empty ladder.
    const out = await h.request({ reasoningEffort: AUTO }, [userMsg('你好')], 1, 1);
    assert.equal(out.reasoningEffort, AUTO, 'nothing scheduled: the seed rides through untouched');
    h.claim('帮我重构这个模块的架构', 2);
    assert.equal(h.selectCalls.length, 0, 'no level may be written onto a model without a dial');
  } finally { h.cleanup(); }
});

test('0.3.5 capability guard: INVALID_MODEL_REASONING is treated as "no dial", other errors are retried', async () => {
  const broken = harness({}, undefined, { modern: true, llmError: 'INVALID_MODEL_REASONING' });
  try {
    broken.arm(true);
    await broken.request({ reasoningEffort: AUTO }, [userMsg('你好')], 1, 1);
    broken.claim('重构架构', 2);
    assert.equal(broken.selectCalls.length, 0, 'invalid reasoning metadata must not be scheduled against');
  } finally { broken.cleanup(); }
  // Legacy (non-model.select) host: the request path itself rewrites the effort,
  // which is where the default-ladder fallback becomes visible.
  const transient = harness({}, undefined, { llmError: 'TRANSPORT' });
  try {
    transient.arm(true);
    const out = await transient.request({ reasoningEffort: AUTO }, [userMsg('你好')], 1, 1);
    assert.equal(out.reasoningEffort, 'low', 'a transient resolve failure still falls back to the default ladder');
  } finally { transient.cleanup(); }
});

test('0.3.5 live config: volatile refs are read directly, without settings.describe()', async () => {
  const h = harness({ autoOn: false }, undefined, { liveRefs: true, describeThrows: true });
  try {
    const off = await h.request({ reasoningEffort: 'max' }, [userMsg('你好')]);
    assert.equal(off.reasoningEffort, 'max', 'auto off: passthrough');
    h.arm(true);
    const on = await h.request({ reasoningEffort: 'max' }, [userMsg('你好')]);
    assert.equal(on.reasoningEffort, 'low', 'a flip is picked up live, with describe() throwing');
  } finally { h.cleanup(); }
});

test('0.3.4 stats: the tooltip accumulator is fed by events, not by the deprecated hook', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    h.claim('你好', 1);
    for (let step = 1; step <= 4; step += 1) h.broadcast({ id: 'sess-1' }, usageEvent(1, step, 5000, 100));
    await new Promise((r) => setTimeout(r, 60));
    const records = await ledgerRecords(h.dir);
    assert.equal(records.length, 4, 'every step landed');
  } finally { h.cleanup(); }
});

// ---------------------------------------------------------------------------
// 0.4.0: `/effort` — the button's switch, reachable from the composer.
// ---------------------------------------------------------------------------

test('0.4.0 command: /effort status reports the switch, the ladder and the last decision', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    const def = h.commands.get('effort');
    assert.ok(def, '/effort is registered when a commands service exists');
    h.claim('你好', 1);
    const result = await def.handler({
      agent: { session: { id: 'sess-1' }, model: { current: () => ({ provider: 'bigmodel', model: 'glm-5.3-3-step', reasoningEffort: 'high' }), select: () => {} } },
      rawInput: '',
    });
    assert.equal(result.kind, 'success');
    assert.match(result.text, /auto on/);
    assert.match(result.text, /low -> high -> max/);
    assert.match(result.text, /last decision:/);
  } finally { h.cleanup(); }
});

const cmdAgent = () => ({
  session: { id: 'sess-1' },
  model: {
    current: () => ({ provider: 'bigmodel', model: 'glm-5.3-3-step', reasoningEffort: 'high' }),
    select: () => {},
  },
});

test('0.4.2 command: --json prints one object and nothing else', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    const result = await h.commands.get('effort').handler({ agent: cmdAgent(), rawInput: 'status --json' });
    assert.equal(result.kind, 'success');
    const parsed = JSON.parse(result.text);
    assert.equal(parsed.auto, true);
    assert.deepEqual(parsed.levels, ['low', 'high', 'max']);
    assert.equal(parsed.wire, 'high');
    assert.equal(parsed.vendor.startsWith('glm'), true, 'the vendor family is reported');
  } finally { h.cleanup(); }
});

test('0.4.2 command: --dry-run writes nothing and says what it would do', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(false);
    const before = h.store.autoOn;
    const result = await h.commands.get('effort').handler({ agent: cmdAgent(), rawInput: 'on --dry-run' });
    assert.equal(result.kind, 'success');
    assert.match(result.text, /would turn auto on/);
    assert.equal(h.store.autoOn, before, 'a dry run must not touch the setting');
    const short = await h.commands.get('effort').handler({ agent: cmdAgent(), rawInput: 'max -n' });
    assert.match(short.text, /would select max/);
  } finally { h.cleanup(); }
});

test('0.4.2 command: every emitted line stays inside 100 columns', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    const result = await h.commands.get('effort').handler({ agent: cmdAgent(), rawInput: 'status' });
    for (const line of result.text.split('\n'))
      assert.ok(line.length <= 100, `line too long (${line.length}): ${line}`);
  } finally { h.cleanup(); }
});

test('0.4.2 command: help lists the flags', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    const result = await h.commands.get('effort').handler({ agent: cmdAgent(), rawInput: 'help' });
    assert.match(result.text, /--json/);
    assert.match(result.text, /--dry-run/);
  } finally { h.cleanup(); }
});

test('0.4.0 command: /effort off flips the switch through the settings service', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    const def = h.commands.get('effort');
    const result = await def.handler({
      agent: { session: { id: 'sess-1' }, model: { current: () => ({ provider: 'bigmodel', model: 'glm-5.3-3-step' }), select: () => {} } },
      rawInput: ' off ',
    });
    assert.equal(result.kind, 'success');
    assert.equal(h.store.autoOn, false, 'the volatile field is what the next request reads');
  } finally { h.cleanup(); }
});

test('0.4.0 command: /effort max selects the level, an unknown word is an error', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(false);
    const def = h.commands.get('effort');
    const agent = {
      session: { id: 'sess-1' },
      model: { current: () => ({ provider: 'bigmodel', model: 'glm-5.3-3-step', reasoningEffort: 'low' }), select: (next) => h.selectCalls.push(next) },
    };
    const ok = await def.handler({ agent, rawInput: 'max' });
    assert.equal(ok.kind, 'success');
    assert.equal(h.selectCalls.at(-1).reasoningEffort, 'max');
    const bad = await def.handler({ agent, rawInput: 'medium' });
    assert.equal(bad.kind, 'error');
    assert.match(bad.text, /unknown argument/);
  } finally { h.cleanup(); }
});

test('0.4.0 command: /effort says so when the model has no reasoning dial', async () => {
  const h = harness({}, undefined, { modern: true, noReasoning: true });
  try {
    const def = h.commands.get('effort');
    const agent = { session: { id: 'sess-1' }, model: { current: () => ({ provider: 'bigmodel', model: 'no-dial' }), select: () => {} } };
    const picked = await def.handler({ agent, rawInput: 'high' });
    assert.equal(picked.kind, 'error');
    assert.match(picked.text, /no reasoning dial/);
    const status = await def.handler({ agent, rawInput: 'status' });
    assert.match(status.text, /no reasoning dial/);
  } finally { h.cleanup(); }
});

// ---------------------------------------------------------------------------
// 0.4.0: the decision travels with the file, not with the process.
// ---------------------------------------------------------------------------

test('0.4.0 baseline: our own write echoes back, a user pick does not', () => {
  __resetModelCache();
  assert.deepEqual(__noteObservedEffort('s', 'high'), { manual: false, echo: false }, 'first sight becomes the baseline');
  assert.deepEqual(__noteObservedEffort('s', 'high'), { manual: false, echo: true }, 'the host echoing our write is not a pick');
  assert.deepEqual(__noteObservedEffort('s', 'low'), { manual: true, echo: false }, 'a different value is somebody else');
  assert.deepEqual(__noteObservedEffort('s', 'low'), { manual: false, echo: true });
  assert.deepEqual(__noteObservedEffort('s', undefined), { manual: false, echo: false }, 'no dial, no opinion');
});

test('0.4.0 ledger: a plan row records the decision and is never counted as a step', async () => {
  const h = harness();
  try {
    h.arm(true);
    await h.request({ reasoningEffort: AUTO }, [userMsg('你好')], 1, 1);
    const rows = await ledgerRows(h.dir);
    const plans = rows.filter((row) => row.kind === 'plan');
    assert.equal(plans.length, 1, 'one decision, one plan row');
    assert.equal(plans[0].turn, 1);
    assert.equal(plans[0].step, 1);
    assert.equal(typeof plans[0].tier, 'string');
    assert.equal(typeof plans[0].reason, 'string');
    const usage = await ledgerRecords(h.dir);
    assert.equal(usage.length, 0, 'a plan is not usage');
  } finally { h.cleanup(); }
});

test('0.4.0 ledger: a decision written by a previous process still attributes the row', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    // Previous life: the plan landed on disk, the process died before the
    // provider reported usage. Nothing is in this process's `pending`.
    const before = new Ledger(h.dir);
    before.appendPlan({
      sessionId: 'sess-1', turn: 2, step: 4,
      tier: 'max', effort: 'max',
      reason: 'planned by a previous process',
      classifierSource: 'minimax', classifierScore: 88,
    });
    await before.queue;
    h.broadcast({ id: 'sess-1' }, usageEvent(2, 4, 5000, 120));
    const [record] = await ledgerRecords(h.dir);
    assert.equal(record.effort, 'max', 'the on-disk decision wins over the wire guess');
    assert.equal(record.tier, 'max');
    assert.equal(record.classifierSource, 'minimax', 'attribution survives the restart');
    assert.equal(record.reason, 'planned by a previous process');
  } finally { h.cleanup(); }
});

// ---------------------------------------------------------------------------
// 0.3.4: the 800–3199 dead zone is gone — tool load now buys rungs, not a jump.
// ---------------------------------------------------------------------------

test('0.3.4 scheduler: tool argument size buys one rung at 800 and two at 3200', async () => {
  const { rungsForArgs, scheduleEffort } = await import('../lib/scheduler.js');
  assert.equal(rungsForArgs(0), 0);
  assert.equal(rungsForArgs(799), 0);
  assert.equal(rungsForArgs(800), 1, 'the old dead zone now buys a rung');
  assert.equal(rungsForArgs(3199), 1);
  assert.equal(rungsForArgs(3200), 2);
  assert.equal(rungsForArgs(999999), 2, 'two rungs is the ceiling');

  const plan = (heaviest, scoredTier = 'low') =>
    scheduleEffort({ scoredTier, recentCalls: [{ name: 'bash', argsSize: heaviest }], allowToolUpgrade: true, selected: 'auto', defaultTier: 'high' });
  assert.equal(plan(900).effort, 'high', '800-3199 lifts low exactly one rung');
  assert.equal(plan(2000).effort, 'high', 'mid-band is no longer a no-op');
  assert.equal(plan(3300).effort, 'max', '3200+ lifts two rungs');
  assert.equal(plan(3300, 'high').effort, 'max', 'high + two rungs saturates at max');
  assert.equal(plan(3300, 'max').effort, 'max', 'never above the ladder');
  assert.match(plan(2000).reason, /升 1 档/, 'the reason states how many rungs were bought');
  assert.match(plan(3300).reason, /升 2 档/);
});

test('0.3.4 scheduler: allowToolUpgrade=false disables the escalation entirely', async () => {
  const { scheduleEffort } = await import('../lib/scheduler.js');
  const out = scheduleEffort({
    scoredTier: 'low',
    recentCalls: [{ name: 'bash', argsSize: 99999 }],
    allowToolUpgrade: false,
    selected: 'auto',
    defaultTier: 'high',
  });
  assert.equal(out.effort, 'low', 'the toggle must still win');
});

test('0.3.4 scheduler: a manual pick is never escalated by tool load', async () => {
  const { scheduleEffort } = await import('../lib/scheduler.js');
  const out = scheduleEffort({
    scoredTier: 'low',
    recentCalls: [{ name: 'bash', argsSize: 99999 }],
    allowToolUpgrade: true,
    selected: 'low',
    defaultTier: 'high',
  });
  assert.equal(out.effort, 'low');
  assert.equal(out.manual, true);
});

test('0.3.4 scorer backoff: a failed scorer is skipped for the cooldown, then retried', async () => {
  const { ScorerBackoff } = await import('../lib/scheduler.js');
  const backoff = new ScorerBackoff(50);
  assert.equal(backoff.cooling('hello'), false, 'nothing failed yet');
  backoff.markFailed('hello');
  assert.equal(backoff.cooling('hello'), true, 'inside the cooldown the scorer is skipped');
  assert.equal(backoff.cooling('other text'), false, 'a different message still gets a fresh attempt');
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(backoff.cooling('hello'), false, 'the cooldown expires and the scorer is retried');
});

test('0.3.4 scorer backoff: a zero cooldown never suppresses anything', async () => {
  const { ScorerBackoff } = await import('../lib/scheduler.js');
  const backoff = new ScorerBackoff(0);
  backoff.markFailed('hello');
  assert.equal(backoff.cooling('hello'), false);
});

test('0.3.4 scorer backoff: the negative cache stays bounded', async () => {
  const { ScorerBackoff } = await import('../lib/scheduler.js');
  const backoff = new ScorerBackoff(60000);
  for (let i = 0; i < 400; i += 1) backoff.markFailed(`message ${i}`);
  assert.ok(backoff.until.size <= 128, `bounded at 128 entries, got ${backoff.until.size}`);
});

// ---------------------------------------------------------------------------
// 0.3.4: the scorer is authoritative; only an explicit keyword pile-up overrules it.
// ---------------------------------------------------------------------------

test('0.3.4 classifier: a confident low verdict is not overridden by one heavy keyword', async () => {
  const { minimaxClassify } = await import('../lib/classifier.js');
  const stub = async () => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content: '{"tier":"low","score":12}' } }] }),
  });
  // "重构" is a heavy keyword (+12) but nowhere near the 70 pile-up threshold.
  const out = await minimaxClassify('重构一下这个函数名', { apiKey: 'k', baseUrl: 'http://x', model: 'm', timeoutMs: 500 }, stub);
  assert.equal(out.tier, 'low', 'the scorer keeps its verdict');
  assert.equal(out.source, 'minimax');
  assert.equal(out.score, 12);
});

test('0.3.4 classifier: a real heavy-keyword pile-up may still lift a low verdict', async () => {
  const { minimaxClassify } = await import('../lib/classifier.js');
  const stub = async () => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content: '{"tier":"low","score":10}' } }] }),
  });
  const text = '重构 架构 并发 死锁 调试 优化 性能 迁移 安全 漏洞 加密 benchmark monorepo\n```\ncode\n```';
  const out = await minimaxClassify(text, { apiKey: 'k', baseUrl: 'http://x', model: 'm', timeoutMs: 500 }, stub);
  assert.notEqual(out.tier, 'low', 'a wall of heavy keywords is real evidence');
  assert.equal(out.source, 'minimax+heavy-keywords');
});

test('0.3.4 classifier: an HTTP failure falls back to the heuristic and reports a note', async () => {
  const { minimaxClassify } = await import('../lib/classifier.js');
  const stub = async () => ({ ok: false, status: 503 });
  const out = await minimaxClassify('你好', { apiKey: 'k', baseUrl: 'http://x', model: 'm', timeoutMs: 500 }, stub);
  assert.ok(typeof out.note === 'string' && out.note.length > 0, 'a fallback carries a note so the backoff can mark it');
  assert.ok(['low', 'high', 'max'].includes(out.tier));
});

test('0.4.0 pricing: aliases match on boundaries, so glm-5 never prices glm-5.3', () => {
  assert.ok(priceFor('bigmodel', 'glm-5') !== undefined, 'the catalog knows glm-5');
  assert.equal(priceFor('bigmodel', 'glm-5.3'), undefined, 'a longer model id is not the shorter one');
  assert.equal(priceFor('bigmodel', 'glm-5.3-flash'), undefined);
  assert.ok(priceFor('bigmodel', 'openai/glm-5') !== undefined, 'a provider-prefixed id still matches');
  assert.equal(priceFor('workbuddy', 'hy4free'), undefined, 'unknown models stay unpriced instead of guessed');
});

test('0.4.0 pricing: user overrides beat the catalog, as text or as a parsed object', () => {
  const overrides = { 'glm-5.3': { inputMiss: 9, cacheRead: 1, output: 9 } };
  const fromObject = priceFor('bigmodel', 'glm-5.3', overrides);
  const fromText = priceFor('bigmodel', 'glm-5.3', JSON.stringify(overrides));
  assert.equal(fromObject?.source, 'user override');
  assert.equal(fromText?.source, 'user override');
  assert.equal(fromObject?.row.output, 9);
  assert.equal(priceFor('bigmodel', 'glm-5.3', '{oops'), undefined, 'malformed override text falls back to the catalog');
});

test('0.4.0 pricing: peak windows are Beijing weekday 09-12 and 14-18', () => {
  // 2026-11-26 is a Thursday; 02:00Z = 10:00 Beijing (peak), 04:00Z = 12:00 (off-peak).
  assert.equal(isPeakBeijing(Date.parse('2026-11-26T02:00:00Z')), true);
  assert.equal(isPeakBeijing(Date.parse('2026-11-26T04:00:00Z')), false);
  assert.equal(isPeakBeijing(Date.parse('2026-11-26T07:00:00Z')), true);
  // Saturday 10:00 Beijing is not a peak window.
  assert.equal(isPeakBeijing(Date.parse('2026-11-28T02:00:00Z')), false);
  const peak = priceFor('deepseek', 'deepseek-v4.1-flash', undefined, Date.parse('2026-11-26T02:00:00Z'));
  const off = priceFor('deepseek', 'deepseek-v4.1-flash', undefined, Date.parse('2026-11-26T04:00:00Z'));
  assert.equal(peak?.row.output, 8);
  assert.equal(off?.row.output, 4);
});

test('0.4.0 pricing: a row is charged per slot, cache writes at the input rate', () => {
  const price = priceFor('bigmodel', 'glm-5');
  const cost = costOf({ inputTokens: 1e6, cacheReadTokens: 0, cacheWriteTokens: 1e6, outputTokens: 1e6 }, price);
  assert.equal(cost?.inputMiss, 4);
  assert.equal(cost?.cacheWrite, 4, 'no published cache-write slot, so it is charged as fresh input');
  assert.equal(cost?.output, 18);
  assert.equal(cost?.total, 26);
  assert.equal(costOf({ inputTokens: 1, outputTokens: 1 }, undefined), undefined);
});

test('0.4.0 report: unpriced steps are counted, priced steps add up, prices never enter the ledger', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'effort-price-'));
  try {
    const ledger = new Ledger(dir);
    const base = { turn: 1, step: 1, tier: 'high', effort: 'high', reason: 'r', classifierSource: 'heuristic', classifierScore: 10, cacheWriteTokens: 0 };
    await ledger.append({ ...base, ts: '2026-11-26T02:00:00Z', sessionId: 's', provider: 'bigmodel', model: 'glm-5', inputTokens: 1e6, outputTokens: 0, cacheReadTokens: 0 });
    await ledger.append({ ...base, step: 2, ts: '2026-11-26T02:00:01Z', sessionId: 's', provider: 'workbuddy', model: 'hy4free', inputTokens: 10, outputTokens: 10, cacheReadTokens: 0 });
    const report = buildReport(await ledger.read('s'), { ledgerDir: dir });
    assert.equal(report.cost.cny, 4, 'only the priced step contributes');
    assert.equal(report.cost.unpricedSteps, 1);
    assert.equal(report.byEffort[0].unpricedSteps, 1);
    const text = renderReport(report);
    assert.match(text, /估算费用：¥4\.00/);
    assert.match(text, /另有 1 步未计价/);
    assert.match(text, /prices\.json/);
    const raw = await ledger.read('s');
    assert.equal(raw.some((row) => 'cost' in row || 'price' in row), false, 'a price correction must re-price history');
  } finally {
    await __disposeLedgers();
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 });
  }
});


// ===========================================================================
// 0.4.3 + 0.5.0 — P0 hardening and P1 quality upgrades.
// ===========================================================================

test('0.5.0 rc.5 promise readEvents(): pre-step awaits it and never calls snapshotEvents', async () => {
  const h = harness({}, undefined, { modern: true, promiseEvents: true });
  try {
    h.arm(true);
    await h.preStep([userMsg('你好')], 1, 1);
    await h.preStep([userMsg('你好'), usageEvent(1, 1, 5000, 120)], 1, 2);
    await new Promise((r) => setTimeout(r, 40));
    const rows = await ledgerRecords(h.dir);
    assert.equal(rows.length, 1, 'usage row caught up through readEvents()');
    assert.equal(rows[0].inputTokens, 5000);
    assert.notEqual(rows[0].classifierSource, 'unknown');
    assert.ok(!h.logs.warn.some((l) => l.includes('snapshotEvents must not')), 'snapshotEvents is forbidden when readEvents() exists');
  } finally { h.cleanup(); }
});

test('0.4.3 frozen selection: the step keeps its wire level and the raised level is queued for the next step', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    h.claim('看看这个函数');
    assert.equal(h.selection.reasoningEffort, 'low');
    const first = await h.preStep(toolHeavy('看看这个函数'), 1, 2, { frozenSelection: true });
    assert.equal(first.effort, 'low', 'the frozen payload cannot be rewritten for this step');
    assert.equal(h.selection.reasoningEffort, 'high', 'agent.model.select() queued the raised level for the next step');
    assert.ok(h.logs.warn.some((l) => l.includes('frozen')), 'a freeze is warned about exactly once per process');
    const second = await h.preStep(toolHeavy('看看这个函数'), 1, 3);
    assert.equal(second.effort, 'high', 'the queued level is what the next step is sent with');
    assert.ok(!h.logs.warn.some((l) => l.includes('claim error') || l.includes('pre-step error')));
  } finally { h.cleanup(); }
});

test('0.5.0 turn ratchet: once raised mid-turn, a simpler step stays at the high-water rung; next turn may drop', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    h.claim('看看这个函数', 1);
    assert.equal(h.selection.reasoningEffort, 'low');
    const raised = await h.preStep(toolHeavy('看看这个函数'), 1, 2);
    assert.equal(raised.effort, 'high');
    const held = await h.preStep([userMsg('看看这个函数')], 1, 3);
    assert.equal(held.effort, 'high', 'a simpler step inside the same turn must not undo the raise');
    const plans = (await ledgerRows(h.dir)).filter((row) => row.kind === 'plan');
    const last = plans[plans.length - 1];
    assert.match(last.reason, /回合内粘性保持 high/);
    h.claim('看看这个函数', 2);
    assert.equal(h.selection.reasoningEffort, 'low', 'the ratchet is per turn, not permanent');
  } finally { h.cleanup(); }
});

test('0.5.0 manual pick: the scheduler stands aside for the session until auto is toggled off and on', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    h.claim('hi', 1);
    assert.equal(h.selection.reasoningEffort, 'low');
    h.selection.reasoningEffort = 'max'; // the user moves the native picker
    const before = h.selectCalls.length;
    h.claim('帮我重构这个模块的架构：\n```\ncode\n```\n看看', 2);
    assert.equal(h.selection.reasoningEffort, 'max', 'a manual pick must survive a heavy message');
    assert.equal(h.selectCalls.length, before, 'no select was issued over the user pick');
    const heavy = await h.preStep(toolHeavy('hi'), 2, 2);
    assert.equal(heavy.effort, 'max', 'heavy tools do not override the user either');
    h.claim('hi', 3);
    assert.equal(h.selection.reasoningEffort, 'max', 'the manual pick spans turns');
    h.arm(false);
    await h.preStep([userMsg('hi')], 3, 2);
    h.arm(true);
    h.claim('hi', 4);
    assert.equal(h.selection.reasoningEffort, 'low', 'off -> on is a fresh arming edge: automatic scheduling resumes');
  } finally { h.cleanup(); }
});

test('0.5.0 /effort manual pick is remembered by the scheduler', async () => {
  const h = harness({}, undefined, { modern: true });
  try {
    h.arm(true);
    h.claim('hi', 1);
    assert.equal(h.selection.reasoningEffort, 'low');
    const def = h.commands.get('effort');
    // Drive /effort against the harness's live selection, like the real agent.model.
    const liveAgent = { session: { id: 'sess-1' }, model: { current: () => ({ ...h.selection }), select: (next) => { Object.assign(h.selection, next); } } };
    const result = await def.handler({ agent: liveAgent, rawInput: 'max' });
    assert.equal(result.kind, 'success');
    assert.equal(h.selection.reasoningEffort, 'max');
    const before = h.selectCalls.length;
    h.claim('帮我设计一套完整的缓存架构，要求并发安全并写测试', 2);
    assert.equal(h.selectCalls.length, before, 'the scheduler stands aside after /effort max while auto stays on');
    assert.equal(h.selection.reasoningEffort, 'max');
  } finally { h.cleanup(); }
});

test('0.5.0 subagent policy cap (default): a subagent never goes above high; inherit keeps max; off leaves it alone', async () => {
  const HEAVY = '帮我设计一套完整的缓存架构，要求并发安全并写测试';
  const capped = harness({ subagentPolicy: 'cap' }, undefined, { modern: true });
  try {
    capped.arm(true);
    capped.claim(HEAVY, 1, { subagent: true });
    assert.equal(capped.selection.reasoningEffort, 'high', 'cap clamps max -> high');
    const plans = (await ledgerRows(capped.dir)).filter((row) => row.kind === 'plan');
    assert.match(plans[0].reason, /子代理封顶 high/);
  } finally { capped.cleanup(); }
  const inherited = harness({ subagentPolicy: 'inherit' }, undefined, { modern: true });
  try {
    inherited.arm(true);
    inherited.claim(HEAVY, 1, { subagent: true });
    assert.equal(inherited.selection.reasoningEffort, 'max');
  } finally { inherited.cleanup(); }
  const off = harness({ subagentPolicy: 'off' }, undefined, { modern: true });
  try {
    off.arm(true);
    off.claim(HEAVY, 1, { subagent: true });
    assert.equal(off.selectCalls.length, 0, 'off leaves the subagent untouched');
    assert.equal(off.selection.reasoningEffort, 'max');
    off.claim('hi', 2); // a primary session still gets scheduled
    assert.equal(off.selection.reasoningEffort, 'low');
  } finally { off.cleanup(); }
});

test('0.5.0 scorer key comes from the host credentials service per call, rotates, and never enters settings', async () => {
  const realFetch = globalThis.fetch;
  const fetchCalls = [];
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url, init });
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"tier":"max","score":88}' } }] }) };
  };
  let secret = 'sk-first-from-store';
  const resolveCalls = [];
  const credentials = { resolve: async (ref) => { resolveCalls.push(ref); return ref === 'ALT_SCORER_KEY' ? { value: secret, source: 'store' } : undefined; } };
  const h = harness({ mode: 'minimax', minimaxApiKey: '', minimaxApiKeyEnv: 'ALT_SCORER_KEY', minimaxBaseUrl: 'https://stub.invalid/v1', minimaxModel: 'stub-scorer' }, undefined, { modern: true, credentials });
  try {
    h.arm(true);
    h.claim('你好', 1);
    assert.equal(h.selection.reasoningEffort, 'low', 'claim stays synchronous on its provisional heuristic verdict');
    assert.equal(resolveCalls.length, 0, 'claim does not wait for credentials');
    const first = await h.preStep([userMsg('你好')], 1, 2);
    assert.equal(first.effort, 'max', 'the awaited scorer verdict upgrades this very step');
    assert.equal(h.selection.reasoningEffort, 'max');
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, 'https://stub.invalid/v1/chat/completions');
    assert.equal(fetchCalls[0].init.headers.authorization, 'Bearer sk-first-from-store');
    assert.ok(resolveCalls.every((r) => r === 'ALT_SCORER_KEY'), 'resolved by the configured reference name');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(h.store.scorerSummary, 'minimax (credentials:ALT_SCORER_KEY)');
    assert.ok(!JSON.stringify(h.store).includes('sk-first-from-store'), 'the secret never lands in plugin settings');
    secret = 'sk-rotated-from-store';
    h.claim('下一个问题', 2);
    await h.preStep([userMsg('下一个问题')], 2, 2);
    assert.equal(fetchCalls.length, 2);
    assert.equal(fetchCalls[1].init.headers.authorization, 'Bearer sk-rotated-from-store', 'a rotated credential reaches the very next score call');
    assert.ok(!JSON.stringify(h.store).includes('sk-rotated-from-store'));
  } finally { globalThis.fetch = realFetch; h.cleanup(); }
});

test('0.5.0 envelope + calibration: scorer sees session context; a near-boundary low(32) rounds UP to high', async () => {
  const realFetch = globalThis.fetch;
  const fetchCalls = [];
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url, init });
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"tier":"low","score":32}' } }] }) };
  };
  const h = harness({ mode: 'minimax', minimaxApiKey: 'sk-legacy-literal', minimaxApiKeyEnv: 'SHOULD_NOT_BE_USED', minimaxBaseUrl: 'https://stub.invalid/v1', minimaxModel: 'stub-scorer' }, undefined, { modern: true });
  try {
    h.arm(true);
    const text = '总结一下这个函数';
    h.claim(text, 1);
    assert.equal(h.selection.reasoningEffort, 'low');
    const events = [
      userMsg(text),
      { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: '已完成大部分修改，还剩测试没跑。' }] } } },
      { type: 'turn/end', data: { turn: 1, reason: { kind: 'max-tokens' } } },
    ];
    const result = await h.preStep(events, 1, 2);
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].init.headers.authorization, 'Bearer sk-legacy-literal');
    const body = JSON.parse(fetchCalls[0].init.body);
    const sent = body.messages[1].content;
    assert.match(sent, /\[会话上下文\]/);
    assert.match(sent, /上一轮档位: low/);
    assert.match(sent, /上一轮收尾: max-tokens/);
    assert.match(sent, /有未完成待办: 是/);
    assert.match(sent, /最近助手摘要: 已完成大部分修改，还剩测试没跑。/);
    assert.equal(result.effort, 'high', 'calibration: low with score 32 is within 5 of the boundary and rounds UP to high');
    const plans = (await ledgerRows(h.dir)).filter((row) => row.kind === 'plan');
    assert.equal(plans[plans.length - 1].classifierSource, 'minimax+calibrated');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(h.store.scorerSummary, 'minimax (settings.minimaxApiKey)');
    assert.ok(!h.store.scorerSummary.includes('sk-legacy-literal'), 'the summary names the source, never the key');
  } finally { globalThis.fetch = realFetch; h.cleanup(); }
});

test('0.5.0 scorer with no resolvable key: says so, falls back to heuristic, never calls fetch', async () => {
  const realFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => { fetchCalls += 1; throw new Error('fetch must not be called without a key'); };
  const credentials = { resolve: async () => undefined };
  const h = harness({ mode: 'minimax', minimaxApiKey: '', minimaxApiKeyEnv: 'REF_MISSING', minimaxBaseUrl: 'https://stub.invalid/v1' }, undefined, { modern: true, credentials });
  try {
    h.arm(true);
    h.claim('hi', 1);
    const result = await h.preStep([userMsg('hi')], 1, 2);
    assert.equal(result.effort, 'low');
    assert.equal(fetchCalls, 0, 'the classifier env fallback must not bypass the configured reference');
    assert.ok(h.logs.warn.some((l) => l.includes('no scorer key (REF_MISSING)')), 'the fallback reason is logged');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(h.store.scorerSummary, 'heuristic (no key: REF_MISSING)');
  } finally { globalThis.fetch = realFetch; h.cleanup(); }
});

test('0.5.0 /effort status reports scorer state and subagent policy', async () => {
  const h = harness({ mode: 'minimax', minimaxApiKeyEnv: 'REF_MISSING' }, undefined, { modern: true, credentials: { resolve: async () => undefined } });
  try {
    h.arm(true);
    const result = await h.commands.get('effort').handler({ agent: cmdAgent(), rawInput: 'status --json' });
    assert.equal(result.kind, 'success');
    const parsed = JSON.parse(result.text);
    assert.equal(parsed.scorer, 'heuristic (no key: REF_MISSING)');
    assert.equal(parsed.subagentPolicy, 'cap');
  } finally { h.cleanup(); }
});

test('0.5.1 a synchronously throwing readEvents() degrades to the legacy snapshot probe (pre-step still decides)', async () => {
  const h = harness({}, undefined, { modern: true, promiseEvents: true, failReadEvents: true });
  try {
    h.arm(true);
    h.claim('看看这个函数');
    const result = await h.preStep(toolHeavy('看看这个函数'), 1, 2);
    assert.equal(result.effort, 'high', 'the legacy snapshot probe supplied the events that lifted this step');
    assert.equal(result.decision.kind, 'enter');
    assert.ok(!h.logs.warn.some((l) => l.includes('readEvents exploded')), 'the throw never escapes into the agent step');
  } finally { h.cleanup(); }
});

test('0.5.1 a synchronous throw from credentials.resolve() degrades to the launch env, never stalls the step', async () => {
  const credentials = { resolve: () => { throw new Error('keychain offline'); } };
  const h = harness({ mode: 'minimax', minimaxApiKey: '', minimaxApiKeyEnv: 'REF_THROWING', minimaxBaseUrl: 'https://stub.invalid/v1' }, undefined, { modern: true, credentials });
  try {
    h.arm(true);
    h.claim('你好', 1);
    const result = await h.preStep([userMsg('你好')], 1, 2);
    assert.equal(result.decision.kind, 'enter');
    assert.ok(typeof result.effort === 'string' && result.effort.length > 0);
  } finally { h.cleanup(); }
});

test('0.5.1 a rejected credentials.resolve() promise is contained and falls back', async () => {
  const credentials = { resolve: () => Promise.reject(new Error('store locked')) };
  const h = harness({ mode: 'minimax', minimaxApiKey: '', minimaxApiKeyEnv: 'REF_REJECTING', minimaxBaseUrl: 'https://stub.invalid/v1' }, undefined, { modern: true, credentials });
  try {
    h.arm(true);
    h.claim('你好', 1);
    const result = await h.preStep([userMsg('你好')], 1, 2);
    assert.equal(result.decision.kind, 'enter');
    assert.ok(typeof result.effort === 'string' && result.effort.length > 0);
  } finally { h.cleanup(); }
});

test('0.5.1 __disposeLedgers drains in-flight appends, then later appends are no-ops', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'effort-toggle-drain-'));
  try {
    const ledger = new Ledger(dir);
    const base = { ts: '2026-11-26T02:00:00Z', sessionId: 'drain', turn: 1, step: 1, model: 'glm-5', provider: 'bigmodel', tier: 'high', effort: 'high', reason: 'r', classifierSource: 'heuristic', classifierScore: 10, inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
    const writes = [];
    for (let i = 1; i <= 12; i += 1) writes.push(ledger.append({ ...base, step: i }));
    await __disposeLedgers();
    const rows = await ledger.read('drain');
    assert.equal(rows.length, 12, 'every append queued before disposal landed on disk');
    const late = await ledger.append({ ...base, step: 99 });
    assert.equal(late, false, 'an append queued after disposal is a no-op');
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 });
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
});
