/**
 * Vendor families for dsh-effort-auto-toggle (0.4.2).
 *
 * The authoritative answer to "what levels does this model accept" is the host
 * `llm` service (`resolveModelInfo(...).reasoning.efforts`). This module covers
 * the two moments that answer is not available: the probe has not come back yet
 * (the claim path must decide synchronously), and hosts with no `llm` service
 * at all. A guess is only allowed for `high` confidence families.
 */
/** How sure we are that dsh's adapter for a family exposes exactly these ids. */
export type VendorConfidence = 'high' | 'medium' | 'low';
export interface VendorFamily {
    /** Stable id, also what `describeVendor()` prints. */
    id: string;
    /** Human label, Chinese. */
    label: string;
    /** Matched against the route's provider string (worth 2 points). */
    provider: RegExp | null;
    /** Matched against the route's model string (worth 1 point). */
    model: RegExp | null;
    /** The family's level ids, or null when the family has no dial we trust. */
    spellings: string[] | null;
    confidence: VendorConfidence;
    /** One line of why this row looks the way it does. */
    note: string;
}
export declare const VENDOR_FAMILIES: VendorFamily[];
/** Find the family a route belongs to; always answers, `unknown` when nothing matches. */
export declare function vendorFor(provider: string | undefined, model: string | undefined): VendorFamily;
/**
 * A ladder safe to schedule on with no probe answer.
 *
 * @returns a fresh array for `high` confidence families, otherwise null.
 */
export declare function vendorLadder(provider: string | undefined, model: string | undefined): string[] | null;
/** Does this route belong to a family that cannot switch thinking off? */
export declare function isForcedThinkingRoute(provider: string | undefined, model: string | undefined): boolean;
/** One-line description for `/effort status`, e.g. `glm (high)`. */
export declare function describeVendor(provider: string | undefined, model: string | undefined): string;
