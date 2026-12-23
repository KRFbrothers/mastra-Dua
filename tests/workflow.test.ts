process.env.MASTRA_DB_URL = ':memory:';

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mastra } from '../src/mastra/index.ts';
import {
  briefSchema,
  briefWorkflow,
  buildBriefPrompt,
  generateBriefStep,
  normalizeNotes,
  prepareNotes,
  prepareNotesStep,
  resolveTimezone,
  workflowInputSchema,
} from '../src/mastra/workflows/brief-workflow.ts';

const RAW = [
  '  Meeting notes   ',
  '',
  '- Launch page redesign next week',
  '* TODO: send budget to finance',
  '1. Action: book venue',
  '\tDiscuss pricing   with team',
].join('\n');

describe('prepare notes (deterministic)', () => {
  it('normalizes whitespace, strips bullets and splits lines', () => {
    const n = normalizeNotes(RAW);
    assert.deepEqual(n.lines, [
      'Meeting notes',
      'Launch page redesign next week',
      'TODO: send budget to finance',
      'Action: book venue',
      'Discuss pricing with team',
    ]);
    assert.equal(n.lineCount, 5);
    assert.equal(n.normalizedNotes.split('\n').length, 5);
  });

  it('counts words', () => {
    assert.equal(normalizeNotes('one two   three\n- four').wordCount, 4);
    assert.equal(normalizeNotes('   \n  ').wordCount, 0);
  });

  it('detects explicit TODO / action lines', () => {
    const n = normalizeNotes(RAW);
    assert.deepEqual(n.actionLines, ['TODO: send budget to finance', 'Action: book venue']);
    assert.deepEqual(normalizeNotes('- [ ] call supplier\nplain line').actionLines, ['call supplier']);
  });

  it('resolves timezones with Asia/Kolkata fallback', () => {
    assert.equal(resolveTimezone(undefined), 'Asia/Kolkata');
    assert.equal(resolveTimezone('America/New_York'), 'America/New_York');
    assert.equal(resolveTimezone('Not/AZone'), 'Asia/Kolkata');
  });

  it('attaches a timestamp in the chosen timezone', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const p = prepareNotes({ rawNotes: RAW }, now);
    assert.equal(p.timezone, 'Asia/Kolkata');
    assert.equal(p.generatedAtIso, '2026-01-01T00:00:00.000Z');
    assert.match(p.generatedAt, /5:30/);
    const ny = prepareNotes({ rawNotes: RAW, timezone: 'UTC' }, now);
    assert.equal(ny.timezone, 'UTC');
  });

  it('validates workflow input', () => {
    assert.equal(workflowInputSchema.safeParse({ rawNotes: '' }).success, false);
    assert.equal(workflowInputSchema.safeParse({ rawNotes: 'hello' }).success, true);
  });

  it('builds a prompt containing the notes and detected actions', () => {
    const prompt = buildBriefPrompt(prepareNotes({ rawNotes: RAW }));
    assert.match(prompt, /Launch page redesign next week/);
    assert.match(prompt, /- TODO: send budget to finance/);
  });
});

describe('brief workflow steps', () => {
  it('runs prepareNotesStep directly without an API key', async () => {
    const out = (await prepareNotesStep.execute!({
      inputData: { rawNotes: RAW },
      mastra,
    } as never)) as ReturnType<typeof prepareNotes>;
    assert.equal(out.lineCount, 5);
    assert.equal(out.timezone, 'Asia/Kolkata');
    assert.equal(out.actionLines.length, 2);
  });

  it('runs generateBriefStep with a mocked notesAgent', async () => {
    const agent = mastra.getAgent('notesAgent');
    const original = agent.generate;
    let capturedPrompt = '';
    (agent as unknown as { generate: unknown }).generate = async (prompt: string) => {
      capturedPrompt = prompt;
      return { object: { summary: '  Redesign planning.  ', actionItems: ['Send budget to finance ', '', 'Book venue'] } };
    };
    try {
      const prepared = prepareNotes({ rawNotes: RAW }, new Date('2026-01-01T00:00:00.000Z'));
      const out = (await generateBriefStep.execute!({ inputData: prepared, mastra } as never)) as unknown;
      const brief = briefSchema.parse(out);
      assert.equal(brief.summary, 'Redesign planning.');
      assert.deepEqual(brief.actionItems, ['Send budget to finance', 'Book venue']);
      assert.equal(brief.wordCount, prepared.wordCount);
      assert.equal(brief.generatedAt, prepared.generatedAt);
      assert.match(capturedPrompt, /book venue/i);
    } finally {
      (agent as unknown as { generate: unknown }).generate = original;
    }
  });

  it('runs the whole workflow end-to-end with a mocked notesAgent', async () => {
    const agent = mastra.getAgent('notesAgent');
    const original = agent.generate;
    (agent as unknown as { generate: unknown }).generate = async () => ({
      object: { summary: 'Planning the redesign.', actionItems: ['Book venue'] },
    });
    try {
      const run = await briefWorkflow.createRun();
      const result = await run.start({ inputData: { rawNotes: RAW, timezone: 'UTC' } });
      assert.equal(result.status, 'success', JSON.stringify(result));
      if (result.status === 'success') {
        const brief = briefSchema.parse(result.result);
        assert.equal(brief.summary, 'Planning the redesign.');
        assert.deepEqual(brief.actionItems, ['Book venue']);
        assert.ok(brief.wordCount > 0);
      }
    } finally {
      (agent as unknown as { generate: unknown }).generate = original;
    }
  });

  it('rejects an agent response that does not match the brief schema', async () => {
    const agent = mastra.getAgent('notesAgent');
    const original = agent.generate;
    (agent as unknown as { generate: unknown }).generate = async () => ({ object: { summary: 42 } });
    try {
      const prepared = prepareNotes({ rawNotes: RAW });
      await assert.rejects(async () => generateBriefStep.execute!({ inputData: prepared, mastra } as never));
    } finally {
      (agent as unknown as { generate: unknown }).generate = original;
    }
  });
});

describe('registration', () => {
  it('registers notesAgent with Gemini, memory and currentTimeTool', async () => {
    const agent = mastra.getAgent('notesAgent');
    assert.equal(agent.id, 'notes-agent');
    const model = (await agent.getModel()) as { modelId?: string; provider?: string };
    assert.equal(model.modelId, 'gemini-2.5-flash');
    assert.match(String(model.provider), /google/);
    const tools = await agent.listTools();
    const ids = Object.values(tools).map((t) => (t as { id?: string }).id);
    assert.ok(ids.includes('current-time'), 'missing current-time tool: ' + ids.join(','));
    assert.ok(await agent.getMemory(), 'notesAgent should have memory');
  });

  it('registers briefWorkflow', () => {
    const wf = mastra.getWorkflow('briefWorkflow');
    assert.equal(wf.id, 'brief-workflow');
  });

  it('keeps duaAgent registered', () => {
    assert.equal(mastra.getAgent('duaAgent').id, 'dua-agent');
  });
});
