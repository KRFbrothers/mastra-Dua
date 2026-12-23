// Use an in-memory database so tests never create a local mastra.db file.
process.env.MASTRA_DB_URL = ':memory:';

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { currentTimeTool, formatCurrentTime, isValidTimeZone } from '../src/mastra/tools/current-time-tool.ts';
import { calculatorTool, evaluateExpression, CalculatorError } from '../src/mastra/tools/calculator-tool.ts';

type TimeResult = {
  timezone: string;
  formatted: string;
  iso: string;
  unixMs: number;
  error?: string;
};

type CalcResult = {
  expression: string;
  ok: boolean;
  result?: number;
  error?: string;
};

async function runTime(input: { timezone?: string }): Promise<TimeResult> {
  return (await currentTimeTool.execute!(input, {} as never)) as TimeResult;
}

async function runCalc(expression: string): Promise<CalcResult> {
  return (await calculatorTool.execute!({ expression }, {} as never)) as CalcResult;
}

describe('currentTimeTool', () => {
  it('defaults to Asia/Kolkata', async () => {
    const out = await runTime({});
    assert.equal(out.timezone, 'Asia/Kolkata');
    assert.equal(out.error, undefined);
    assert.ok(out.formatted.length > 0);
    assert.equal(new Date(out.iso).toISOString(), out.iso);
    assert.ok(Math.abs(out.unixMs - Date.now()) < 5000);
  });

  it('supports other valid IANA timezones', async () => {
    for (const tz of ['UTC', 'America/New_York', 'Europe/London', 'Asia/Tokyo']) {
      const out = await runTime({ timezone: tz });
      assert.equal(out.timezone, tz);
      assert.equal(out.error, undefined);
    }
  });

  it('reports invalid timezones and falls back to Asia/Kolkata', async () => {
    const out = await runTime({ timezone: 'Mars/Olympus' });
    assert.equal(out.timezone, 'Asia/Kolkata');
    assert.match(out.error ?? '', /Unknown timezone/);
  });

  it('validates timezone names', () => {
    assert.equal(isValidTimeZone('Asia/Kolkata'), true);
    assert.equal(isValidTimeZone('Not/AZone'), false);
  });

  it('formats a fixed instant in IST', () => {
    const out = formatCurrentTime('Asia/Kolkata', new Date('2026-01-01T00:00:00.000Z'));
    assert.equal(out.iso, '2026-01-01T00:00:00.000Z');
    assert.match(out.formatted, /5:30/);
  });
});

describe('calculatorTool', () => {
  const cases: Array<[string, number]> = [
    ['1 + 2', 3],
    ['10 - 4 - 3', 3],
    ['2 + 3 * 4', 14],
    ['(2 + 3) * 4', 20],
    ['2 ^ 3 ^ 2', 512],
    ['-3 ^ 2', -9],
    ['10 / 4', 2.5],
    ['0.1 + 0.2', 0.3],
    ['2(3 + 4)', 14],
    ['18% of 2500', 450],
    ['250 + 18%', 250.18],
    ['10 % 3', 1],
    ['round(3.14159, 2)', 3.14],
    ['round(2.5)', 3],
    ['max(1, 5, 3) + min(2, 4)', 7],
    ['sqrt(81)', 9],
    ['6 \u00d7 7', 42],
  ];

  for (const [expr, expected] of cases) {
    it('evaluates ' + expr, async () => {
      const out = await runCalc(expr);
      assert.equal(out.ok, true, out.error);
      assert.equal(out.result, expected);
    });
  }

  const invalid = [
    '',
    '2 +',
    '(2 + 3',
    '2 + 3)',
    '1 / 0',
    'foo(2)',
    'process.exit(1)',
    '2; 3',
    'alert(1)',
    '__proto__',
    'constructor',
  ];

  for (const expr of invalid) {
    it('rejects ' + JSON.stringify(expr), async () => {
      if (expr === '') {
        assert.throws(() => evaluateExpression(expr), CalculatorError);
        return;
      }
      const out = await runCalc(expr);
      assert.equal(out.ok, false);
      assert.equal(out.result, undefined);
      assert.ok(out.error && out.error.length > 0);
    });
  }

  it('rejects overly long expressions', () => {
    assert.throws(() => evaluateExpression('1+'.repeat(300) + '1'), CalculatorError);
  });
});
