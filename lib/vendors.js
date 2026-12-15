/**
 * 0.4.2 — vendor families.
 *
 * The authoritative answer to "what levels does this model accept" is the host
 * `llm` service (`resolveModelInfo(...).reasoning.efforts`). This module exists
 * for the two moments that answer is not available:
 *
 *   1. the probe has not come back yet (the claim path must decide
 *      synchronously, before the host reads the step's selection), and
 *   2. the host has no `llm` service at all (dsh <0.2).
 *
 * In both cases a guess is only allowed when the family match is CONFIDENT:
 * `vendorLadder()` answers for `high` confidence families and returns null for
 * everything else, which is how "never write a level onto a route we have not
 * verified" survives. `medium`/`low` rows are diagnostics only — they power
 * `/effort status` and the forced-thinking clamp, never a scheduled write.
 *
 * Kept dependency-free (only the effort policy it already shares) so it stays
 * unit-testable in isolation.
 */
import { isForcedThinkingModel } from './effort.js';
/**
 * Family table. `provider`/`model` are matched case-insensitively against the
 * route's own strings; provider wins a tie (a route names its adapter).
 *
 * `spellings` is what the family's levels are called upstream; `confidence`
 * says how sure we are that dsh's adapter for it exposes exactly those ids.
 */
export const VENDOR_FAMILIES = [
    {
        id: 'glm',
        label: '智谱 GLM',
        provider: /zhipu|bigmodel|glm/i,
        model: /(^|[/:.])glm|glm[-_. ]?\d|\bglm\b/i,
        spellings: ['low', 'high', 'max'],
        confidence: 'high',
        note: 'GLM-4.5+ 原生三档；GLM-5.3/4.7 强制思考，off 会被 API 拒绝',
    },
    {
        id: 'deepseek',
        label: 'DeepSeek',
        provider: /deepseek/i,
        model: /deepseek|reasoner/i,
        spellings: ['low', 'high', 'max'],
        confidence: 'high',
        note: 'dsh 核心三档；reasoner 路由由适配器决定是否暴露',
    },
    {
        id: 'openai',
        label: 'OpenAI',
        provider: /openai|azure/i,
        model: /gpt-?5|gpt-?4\.1|(^|[/:.])o[134](-|$)|codex/i,
        spellings: ['minimal', 'low', 'medium', 'high'],
        confidence: 'medium',
        note: 'gpt-5 / o 系列为 minimal→high；medium 由上游接受，插件自身不发',
    },
    {
        id: 'anthropic',
        label: 'Anthropic Claude',
        provider: /anthropic|claude/i,
        model: /claude|sonnet|opus|haiku/i,
        spellings: ['low', 'medium', 'high'],
        confidence: 'medium',
        note: 'extended thinking 预算档位，档名随适配器而定',
    },
    {
        id: 'gemini',
        label: 'Google Gemini',
        provider: /google|gemini|vertex/i,
        model: /gemini/i,
        spellings: ['low', 'high'],
        confidence: 'medium',
        note: 'thinking budget 两档',
    },
    {
        id: 'qwen',
        label: '通义千问 Qwen',
        provider: /qwen|dashscope|aliyun/i,
        model: /qwen/i,
        spellings: ['low', 'high', 'max'],
        confidence: 'medium',
        note: 'enable_thinking + 档位，随适配器而定',
    },
    {
        id: 'kimi',
        label: '月之暗面 Kimi',
        provider: /moonshot|kimi/i,
        model: /kimi|moonshot/i,
        spellings: ['low', 'high', 'max'],
        confidence: 'medium',
        note: 'thinking 开关型，档名待适配器确认',
    },
    {
        id: 'minimax',
        label: 'MiniMax',
        provider: /minimax/i,
        model: /minimax|abab/i,
        spellings: ['low', 'high', 'max'],
        confidence: 'medium',
        note: '与 dsh 核心三档同形',
    },
    {
        id: 'grok',
        label: 'xAI Grok',
        provider: /xai|grok/i,
        model: /grok/i,
        spellings: ['low', 'high'],
        confidence: 'medium',
        note: '两档',
    },
    {
        id: 'local',
        label: '本地推理（Ollama / vLLM / LM Studio）',
        provider: /ollama|lmstudio|llama\.cpp|vllm|local/i,
        model: /llama|mistral|phi|gemma|qwen|deepseek/i,
        spellings: null,
        confidence: 'low',
        note: '多数本地运行时没有 reasoning 档位，探测失败即视为无档位',
    },
];
const UNKNOWN_VENDOR = {
    id: 'unknown',
    label: '未识别的供应商',
    spellings: null,
    confidence: 'low',
    note: '没有家族知识可用：只信探测结果，探测不到就不写',
};
/**
 * Find the family a route belongs to.
 *
 * @returns always an object — `UNKNOWN_VENDOR` when nothing matches.
 */
export function vendorFor(provider, model) {
    const p = typeof provider === 'string' ? provider : '';
    const m = typeof model === 'string' ? model : '';
    if (p === '' && m === '')
        return UNKNOWN_VENDOR;
    let best = null;
    let bestScore = 0;
    for (const family of VENDOR_FAMILIES) {
        let score = 0;
        if (family.provider && p !== '' && family.provider.test(p))
            score += 2;
        if (family.model && m !== '' && family.model.test(m))
            score += 1;
        if (score > bestScore) {
            best = family;
            bestScore = score;
        }
    }
    return best === null ? UNKNOWN_VENDOR : best;
}
/**
 * A ladder we are willing to schedule on with no probe answer.
 *
 * @returns the family's levels for high-confidence families, else null.
 */
export function vendorLadder(provider, model) {
    const family = vendorFor(provider, model);
    if (family.confidence !== 'high' || !Array.isArray(family.spellings) || family.spellings.length === 0)
        return null;
    return family.spellings.slice();
}
/**
 * Does this route belong to a family that cannot switch thinking off?
 *
 * The model-id regex in effort.js already covers the known GLM case; this adds
 * the provider-aware half so a route spelled without the family token still
 * clamps.
 */
export function isForcedThinkingRoute(provider, model) {
    if (isForcedThinkingModel(model))
        return true;
    const family = vendorFor(provider, model);
    return family.id === 'glm' && isForcedThinkingModel(model);
}
/**
 * One-line description for `/effort status`.
 * @returns e.g. `zhipu-glm (high)` or `unknown (low)`.
 */
export function describeVendor(provider, model) {
    const family = vendorFor(provider, model);
    return `${family.id} (${family.confidence})`;
}
