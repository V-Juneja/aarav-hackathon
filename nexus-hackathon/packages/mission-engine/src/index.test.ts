import { describe, it, expect } from 'vitest';
import { canTransition, assertTransition } from './index.js';

describe('missions', () => {
  it('allows primary flow', () => expect(canTransition('ACCEPTED', 'IN_PROGRESS')).toBe(true));
  it('blocks reopening resolved', () => expect(() => assertTransition('RESOLVED', 'OPEN')).toThrow());
});
