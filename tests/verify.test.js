import test from 'node:test';
import assert from 'node:assert';
import fc from 'fast-check';
import { verifyShas } from '../server/verify.js';
const hex = fc.stringMatching(/^[0-9a-f]{40}$/);
test('verified shas are always a subset of allowed shas', () => {
  fc.assert(fc.property(fc.array(hex, { minLength: 1, maxLength: 10 }), fc.array(fc.string(), { maxLength: 10 }), (allowed, junk) => {
    const out = verifyShas([...junk, allowed[0].slice(0, 8)], allowed);
    return out.every((s) => allowed.includes(s)) && out.includes(allowed[0]);
  }));
});
test('fabricated shas are rejected', () => {
  assert.deepStrictEqual(verifyShas(['deadbeef'], ['a'.repeat(40)]), []);
});
