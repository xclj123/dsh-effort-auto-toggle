/**
 * Offline tests for the vendor family table (0.4.2).
 *
 * The rule the module exists for: a guess is only allowed when the family match
 * is CONFIDENT. Everything else must answer null, so the caller falls back to
 * "do not schedule" instead of writing a level the route may not accept.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeVendor, isForcedThinkingRoute, VENDOR_FAMILIES, vendorFor, vendorLadder } from '../lib/vendors.js';

test('0.4.2 vendors: the table itself is well formed', () => {
  const ids = new Set();
  for (const family of VENDOR_FAMILIES) {
    assert.equal(ids.has(family.id), false, `${family.id} is declared twice`);
    ids.add(family.id);
    assert.ok(family.provider instanceof RegExp || family.model instanceof RegExp, `${family.id} matches nothing`);
    assert.ok(['high', 'medium', 'low'].includes(family.confidence), `${family.id} has an unknown confidence`);
    if (family.confidence === 'high')
      assert.ok(Array.isArray(family.spellings) && family.spellings.length > 0, `${family.id} is high but lists no levels`);
  }
});

test('0.4.2 vendors: provider wins a tie, and both halves are case-insensitive', () => {
  assert.equal(vendorFor('bigmodel', 'glm-5.3').id, 'glm');
  assert.equal(vendorFor('BIGMODEL', 'GLM-5.3').id, 'glm');
  assert.equal(vendorFor('openai', 'glm-5.3').id, 'openai', 'the provider string names the adapter');
});

test('0.4.2 vendors: only high-confidence families answer a ladder', () => {
  assert.deepEqual(vendorLadder('bigmodel', 'glm-5.3'), ['low', 'high', 'max']);
  assert.deepEqual(vendorLadder('deepseek', 'deepseek-reasoner'), ['low', 'high', 'max']);
  assert.equal(vendorLadder('openai', 'gpt-5'), null, 'medium confidence is a diagnostic, not a schedule');
  assert.equal(vendorLadder('anthropic', 'claude-sonnet-4'), null);
  assert.equal(vendorLadder('ollama', 'llama3'), null);
});

test('0.4.2 vendors: an unknown route answers null, never a guess', () => {
  assert.equal(vendorLadder('', ''), null);
  assert.equal(vendorLadder('acme-gateway', 'mystery-1'), null);
  assert.equal(vendorFor('acme-gateway', 'mystery-1').id, 'unknown');
  assert.equal(describeVendor('acme-gateway', 'mystery-1'), 'unknown (low)');
});

test('0.4.2 vendors: the returned ladder is a copy the caller may mutate', () => {
  const first = vendorLadder('bigmodel', 'glm-5.3');
  first.push('ultra');
  assert.deepEqual(vendorLadder('bigmodel', 'glm-5.3'), ['low', 'high', 'max']);
});

test('0.4.2 vendors: a forced-thinking GLM route is reported as such', () => {
  assert.equal(isForcedThinkingRoute('bigmodel', 'glm-5.3'), true);
  assert.equal(isForcedThinkingRoute('openai', 'gpt-5'), false);
});

test('0.4.2 vendors: describeVendor names the family and its confidence', () => {
  assert.equal(describeVendor('bigmodel', 'glm-5.3'), 'glm (high)');
  assert.equal(describeVendor('openai', 'gpt-5'), 'openai (medium)');
});
