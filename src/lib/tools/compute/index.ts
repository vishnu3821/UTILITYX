import type { ComputeFn } from '../types';
import { CALCULATOR_COMPUTE } from './calculators';
import { FINANCE_COMPUTE } from './finance';
import { EDUCATION_COMPUTE } from './education';

/** All synchronous/async client form computations, keyed by tool op. */
export const FORM_COMPUTE: Record<string, ComputeFn> = {
  ...CALCULATOR_COMPUTE,
  ...FINANCE_COMPUTE,
  ...EDUCATION_COMPUTE,
};
