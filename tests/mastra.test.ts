// Use an in-memory database so tests never create a local mastra.db file.
process.env.MASTRA_DB_URL = ':memory:';

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';
import { mastra } from '../src/mastra/index.ts';

describe('mastra instance', () => {
  it('registers duaAgent', () => {
    const agent = mastra.getAgent('duaAgent');
    assert.equal(agent.id, 'dua-agent');
  });

  it('configures conversation memory on duaAgent', async () => {
    const agent = mastra.getAgent('duaAgent');
    const memory = await agent.getMemory();
    assert.ok(memory, 'duaAgent should have memory configured');
  });

  it('registers currentTimeTool and calculatorTool on duaAgent', async () => {
    const agent = mastra.getAgent('duaAgent');
    const tools = await agent.listTools();
    const ids = Object.values(tools).map((t) => (t as { id?: string }).id);
    assert.ok(ids.includes('current-time'), 'missing current-time tool: ' + ids.join(','));
    assert.ok(ids.includes('calculator'), 'missing calculator tool: ' + ids.join(','));
  });

  it('registers notesAgent', () => {
    assert.equal(mastra.getAgent('notesAgent').id, 'notes-agent');
  });

  it('registers briefWorkflow', () => {
    assert.equal(mastra.getWorkflow('briefWorkflow').id, 'brief-workflow');
  });

  it('configures storage on the Mastra instance', () => {
    assert.ok(mastra.getStorage(), 'Mastra should have storage configured');
  });

  it('does not create a local mastra.db during tests', () => {
    assert.equal(existsSync('mastra.db'), false);
  });
});
