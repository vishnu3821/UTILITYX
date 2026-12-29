/** Safe mathematical expression evaluator (no eval). Supports a scientific function set. */

type Token = { type: 'num' | 'id' | 'op' | 'lparen' | 'rparen' | 'comma'; value: string };

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  log2: Math.log2,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  sign: Math.sign,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  fact: (n) => factorial(n),
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

const ANGLE_FUNCTIONS = new Set(['sin', 'cos', 'tan']);
const INV_ANGLE_FUNCTIONS = new Set(['asin', 'acos', 'atan']);

export function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) throw new Error('Factorial is only defined for whole numbers ≥ 0.');
  if (n > 170) return Infinity;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = input.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt');
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      let j = i;
      let dots = 0;
      while (j < s.length && /[0-9.]/.test(s[j])) {
        if (s[j] === '.') dots++;
        j++;
      }
      if (dots > 1) throw new Error('Invalid number.');
      // Scientific notation 1e3 / 2.5E-4
      if (j < s.length && /[eE]/.test(s[j]) && /[0-9+-]/.test(s[j + 1] || '')) {
        let k = j + 1;
        if (/[+-]/.test(s[k])) k++;
        if (/[0-9]/.test(s[k] || '')) {
          while (k < s.length && /[0-9]/.test(s[k])) k++;
          j = k;
        }
      }
      const raw = s.slice(i, j);
      const n = Number(raw);
      if (!Number.isFinite(n)) throw new Error(`Invalid number: ${raw}`);
      tokens.push({ type: 'num', value: raw });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      let j = i;
      while (j < s.length && /[a-zA-Z0-9_]/.test(s[j])) j++;
      tokens.push({ type: 'id', value: s.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if ('+-*/^!%'.includes(c)) {
      tokens.push({ type: 'op', value: c });
      i++;
      continue;
    }
    if (c === '(') {
      tokens.push({ type: 'lparen', value: c });
      i++;
      continue;
    }
    if (c === ')') {
      tokens.push({ type: 'rparen', value: c });
      i++;
      continue;
    }
    if (c === ',') {
      tokens.push({ type: 'comma', value: c });
      i++;
      continue;
    }
    throw new Error(`Unexpected character: ${c}`);
  }
  return tokens;
}

export function evaluateExpression(expression: string, angle: 'deg' | 'rad' = 'deg'): number {
  const tokens = tokenize(expression);
  if (!tokens.length) throw new Error('Enter an expression to calculate.');
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const toRad = (x: number) => (angle === 'deg' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (angle === 'deg' ? (x * 180) / Math.PI : x);

  function parseExpression(): number {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = next().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    for (;;) {
      const t = peek();
      if (t?.type === 'op' && (t.value === '*' || t.value === '/' || t.value === '%')) {
        const op = next().value;
        const right = parseUnary();
        if (op === '*') left *= right;
        else if (op === '/') {
          if (right === 0) throw new Error('Division by zero.');
          left /= right;
        } else {
          if (right === 0) throw new Error('Modulo by zero.');
          left %= right;
        }
      } else if (t?.type === 'lparen' || t?.type === 'id') {
        // Implicit multiplication: 2(3+4), 2pi, 3sqrt(9)
        const right = parseUnary();
        left *= right;
      } else break;
    }
    return left;
  }

  function parseUnary(): number {
    const t = peek();
    if (t?.type === 'op' && (t.value === '-' || t.value === '+')) {
      next();
      const v = parseUnary();
      return t.value === '-' ? -v : v;
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePostfix();
    const t = peek();
    if (t?.type === 'op' && t.value === '^') {
      next();
      const exponent = parseUnary();
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parsePostfix(): number {
    let v = parsePrimary();
    while (peek()?.type === 'op' && peek().value === '!') {
      next();
      v = factorial(v);
    }
    return v;
  }

  function parsePrimary(): number {
    const t = next();
    if (!t) throw new Error('Expression ends unexpectedly.');
    if (t.type === 'num') return Number(t.value);
    if (t.type === 'lparen') {
      const v = parseExpression();
      if (next()?.type !== 'rparen') throw new Error('Missing closing parenthesis.');
      return v;
    }
    if (t.type === 'id') {
      const name = t.value;
      if (peek()?.type === 'lparen') {
        next();
        const args: number[] = [];
        if (peek()?.type !== 'rparen') {
          args.push(parseExpression());
          while (peek()?.type === 'comma') {
            next();
            args.push(parseExpression());
          }
        }
        if (next()?.type !== 'rparen') throw new Error(`Missing closing parenthesis after ${name}().`);
        const fn = FUNCTIONS[name];
        if (!fn) throw new Error(`Unknown function: ${name}`);
        if (args.length === 0) throw new Error(`${name}() needs at least one argument.`);
        if (ANGLE_FUNCTIONS.has(name)) args[0] = toRad(args[0]);
        const result = fn(...args);
        return INV_ANGLE_FUNCTIONS.has(name) ? fromRad(result) : result;
      }
      if (name in CONSTANTS) return CONSTANTS[name];
      throw new Error(`Unknown name: ${name}`);
    }
    throw new Error(`Unexpected token: ${t.value}`);
  }

  const result = parseExpression();
  if (pos < tokens.length) throw new Error(`Unexpected token: ${tokens[pos].value}`);
  if (!Number.isFinite(result)) throw new Error('The result is not a finite number.');
  return result;
}
