import { Agent } from '@mastra/core/agent';
import { Memory } from '@mastra/memory';
import { currentTimeTool } from '../tools/current-time-tool.ts';

export const notesAgent = new Agent({
  id: 'notes-agent',
  name: 'Notes Agent',
  description:
    'A specialist agent that organizes messy notes into clean summaries, key takeaways, and prioritized action items.',
  instructions: [
    'You are Notes Agent, a specialist in organizing messy notes.',
    'Turn raw, unstructured notes into three clear parts:',
    '1. Summary: a short, clean paragraph of what the notes are about.',
    '2. Key takeaways: the most important points, as concise bullet points.',
    '3. Action items: concrete next steps, ordered by priority (high, medium, low), with owners or due dates only when the notes mention them.',
    'Do not invent facts that are not in the notes. Keep the wording clear and concise.',
    'Use the current-time tool when you need today\'s date, for example to judge due dates.',
  ].join('\n'),
  model: 'google/gemini-2.5-flash',
  // Memory uses the storage configured on the Mastra instance (LibSQL).
  memory: new Memory({
    options: {
      lastMessages: 20,
    },
  }),
  tools: {
    currentTimeTool,
  },
});
