import { describe, expect, it } from 'vitest';
import { evaluateExpression, factorial } from '@/lib/tools/math';

describe('expression parser', () => {
  it('follows operator precedence', () => {
    expect(evaluateExpression('2+3*4')).toBe(14);
    expect(evaluateExpression('(2+3)*4')).toBe(20);
    expect(evaluateExpression('10-4/2')).toBe(8);
  });

  it('supports powers, functions and constants', () => {
    expect(evaluateExpression('2^3')).toBe(8);
    expect(evaluateExpression('sqrt(16)')).toBe(4);
    expect(evaluateExpression('sin(90)')).toBeCloseTo(1, 6);
    expect(evaluateExpression('log(100)')).toBe(2);
    expect(evaluateExpression('pi')).toBeCloseTo(Math.PI, 6);
  });

  it('computes factorials', () => {
    expect(factorial(0)).toBe(1);
    expect(factorial(5)).toBe(120);
  });

  it('rejects invalid expressions', () => {
    expect(() => evaluateExpression('2+')).toThrow();
    expect(() => evaluateExpression('(1+2')).toThrow();
    expect(() => evaluateExpression('hello world')).toThrow();
  });
});
