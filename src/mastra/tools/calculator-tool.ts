import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

/**
 * Safe math expression evaluator using a recursive-descent parser.
 * No eval / new Function: only numbers, operators and a small allow-list of functions.
 *
 * Grammar:
 *   expression := term (('+' | '-') term)*
 *   term       := unary (('*' | '/' | '%') unary | 'of' unary | implicit-multiply)*
 *   unary      := ('+' | '-') unary | power
 *   power      := postfix ('^' unary)?          (right-associative)
 *   postfix    := primary '%'*                  (postfix % divides by 100)
 *   primary    := number | '(' expression ')' | name | func '(' args ')'
 */

export class CalculatorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CalculatorError';
  }
}

type Token =
  | { type: 'number'; value: number }
  | { type: 'op'; value: string }
  | { type: 'ident'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const MAX_EXPRESSION_LENGTH = 500;

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const match = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(input.slice(i));
      if (!match) throw new CalculatorError('Invalid number in expression.');
      const value = Number(match[0]);
      if (!Number.isFinite(value)) throw new CalculatorError('Number is too large.');
      tokens.push({ type: 'number', value });
      i += match[0].length;
      continue;
    }
    if (/[a-z_]/i.test(ch)) {
      const match = /^[a-z_][a-z0-9_]*/i.exec(input.slice(i))!;
      tokens.push({ type: 'ident', value: match[0].toLowerCase() });
      i += match[0].length;
      continue;
    }
    if ('+-*/%^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '\u00d7') { tokens.push({ type: 'op', value: '*' }); i++; continue; }
    if (ch === '\u00f7') { tokens.push({ type: 'op', value: '/' }); i++; continue; }
    if (ch === '(') { tokens.push({ type: 'lparen' }); i++; continue; }
    if (ch === ')') { tokens.push({ type: 'rparen' }); i++; continue; }
    if (ch === ',') { tokens.push({ type: 'comma' }); i++; continue; }
    throw new CalculatorError('Unexpected character "' + ch + '".');
  }
  return tokens;
}

const FUNCTIONS: Record<string, { minArgs: number; maxArgs: number; fn: (...args: number[]) => number }> = {
  round: {
    minArgs: 1,
    maxArgs: 2,
    fn: (x, d = 0) => {
      const f = 10 ** Math.trunc(d);
      return Math.round(x * f) / f;
    },
  },
  floor: { minArgs: 1, maxArgs: 1, fn: Math.floor },
  ceil: { minArgs: 1, maxArgs: 1, fn: Math.ceil },
  abs: { minArgs: 1, maxArgs: 1, fn: Math.abs },
  sqrt: { minArgs: 1, maxArgs: 1, fn: Math.sqrt },
  min: { minArgs: 1, maxArgs: 20, fn: (...a) => Math.min(...a) },
  max: { minArgs: 1, maxArgs: 20, fn: (...a) => Math.max(...a) },
};

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

class Parser {
  private pos = 0;
  private readonly tokens: Token[];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private isOp(...ops: string[]): boolean {
    const t = this.peek();
    return !!t && t.type === 'op' && ops.includes(t.value);
  }

  private isIdent(name: string): boolean {
    const t = this.peek();
    return !!t && t.type === 'ident' && t.value === name;
  }

  parse(): number {
    if (this.tokens.length === 0) throw new CalculatorError('Expression is empty.');
    const value = this.expression();
    if (this.pos < this.tokens.length) {
      throw new CalculatorError('Unexpected input after the end of the expression.');
    }
    return value;
  }

  private expression(): number {
    let left = this.term();
    while (this.isOp('+', '-')) {
      const op = (this.tokens[this.pos++] as { value: string }).value;
      const right = this.term();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  private term(): number {
    let left = this.unary();
    for (;;) {
      if (this.isOp('*', '/', '%')) {
        const op = (this.tokens[this.pos++] as { value: string }).value;
        const right = this.unary();
        if ((op === '/' || op === '%') && right === 0) throw new CalculatorError('Division by zero.');
        left = op === '*' ? left * right : op === '/' ? left / right : left % right;
      } else if (this.isIdent('of')) {
        // e.g. "20% of 500"
        this.pos++;
        left = left * this.unary();
      } else if (this.startsPrimary()) {
        // implicit multiplication, e.g. "2(3 + 4)"
        left = left * this.unary();
      } else {
        return left;
      }
    }
  }

  private nextIsIdent(name: string): boolean {
    const t = this.tokens[this.pos + 1];
    return !!t && t.type === 'ident' && t.value === name;
  }

  private nextIsOperand(): boolean {
    const t = this.tokens[this.pos + 1];
    if (!t) return false;
    if (t.type === 'number' || t.type === 'lparen' || t.type === 'ident') return true;
    return t.type === 'op' && (t.value === '-' || t.value === '+');
  }

  private startsPrimary(): boolean {
    const t = this.peek();
    if (!t) return false;
    if (t.type === 'number' || t.type === 'lparen') return true;
    return t.type === 'ident' && t.value !== 'of';
  }

  private unary(): number {
    if (this.isOp('+')) {
      this.pos++;
      return this.unary();
    }
    if (this.isOp('-')) {
      this.pos++;
      return -this.unary();
    }
    return this.power();
  }

  private power(): number {
    const base = this.postfix();
    if (this.isOp('^')) {
      this.pos++;
      const exponent = this.unary();
      return base ** exponent;
    }
    return base;
  }

  private postfix(): number {
    let value = this.primary();
    // Postfix % (percent) only when it is not followed by another operand;
    // otherwise "10 % 3" is the modulo operator, handled in term().
    while (this.isOp('%') && (!this.nextIsOperand() || this.nextIsIdent('of'))) {
      this.pos++;
      value = value / 100;
    }
    return value;
  }

  private primary(): number {
    const t = this.peek();
    if (!t) throw new CalculatorError('Unexpected end of expression.');
    if (t.type === 'number') {
      this.pos++;
      return t.value;
    }
    if (t.type === 'lparen') {
      this.pos++;
      const value = this.expression();
      if (this.peek()?.type !== 'rparen') throw new CalculatorError('Missing closing parenthesis.');
      this.pos++;
      return value;
    }
    if (t.type === 'ident') {
      this.pos++;
      if (Object.hasOwn(CONSTANTS, t.value) && this.peek()?.type !== 'lparen') return CONSTANTS[t.value];
      const fn = Object.hasOwn(FUNCTIONS, t.value) ? FUNCTIONS[t.value] : undefined;
      if (!fn) throw new CalculatorError('Unknown function or name "' + t.value + '".');
      if (this.peek()?.type !== 'lparen') throw new CalculatorError('Function "' + t.value + '" needs parentheses.');
      this.pos++;
      const args: number[] = [];
      if (this.peek()?.type !== 'rparen') {
        args.push(this.expression());
        while (this.peek()?.type === 'comma') {
          this.pos++;
          args.push(this.expression());
        }
      }
      if (this.peek()?.type !== 'rparen') {
        throw new CalculatorError('Missing closing parenthesis after "' + t.value + '(".');
      }
      this.pos++;
      if (args.length < fn.minArgs || args.length > fn.maxArgs) {
        throw new CalculatorError('Function "' + t.value + '" got ' + args.length + ' argument(s).');
      }
      return fn.fn(...args);
    }
    throw new CalculatorError('Unexpected token in expression.');
  }
}

/** Clean up floating point noise such as 0.1 + 0.2 = 0.30000000000000004. */
function cleanFloat(n: number): number {
  return Number(n.toPrecision(12));
}

export function evaluateExpression(expression: string): number {
  if (expression.length > MAX_EXPRESSION_LENGTH) {
    throw new CalculatorError('Expression is too long (max ' + MAX_EXPRESSION_LENGTH + ' characters).');
  }
  const result = new Parser(tokenize(expression)).parse();
  if (!Number.isFinite(result)) throw new CalculatorError('Result is not a finite number.');
  return cleanFloat(result);
}

export const calculatorTool = createTool({
  id: 'calculator',
  description:
    'Safely evaluates a math expression and returns the numeric result. Supports + - * / % (modulo), ^ (power), parentheses, percentages (e.g. "18% of 2500", "250 + 18%"), and round(x, decimals), floor, ceil, abs, sqrt, min, max.',
  inputSchema: z.object({
    expression: z.string().min(1).describe('Math expression, e.g. "(1200 + 350) * 1.18" or "18% of 2500".'),
  }),
  outputSchema: z.object({
    expression: z.string(),
    ok: z.boolean(),
    result: z.number().optional(),
    error: z.string().optional(),
  }),
  execute: async ({ expression }) => {
    try {
      return { expression, ok: true, result: evaluateExpression(expression) };
    } catch (err) {
      if (err instanceof CalculatorError) return { expression, ok: false, error: err.message };
      throw err;
    }
  },
});
