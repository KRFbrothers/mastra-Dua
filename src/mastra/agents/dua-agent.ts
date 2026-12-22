import { Agent } from '@mastra/core/agent';

export const duaAgent = new Agent({
  id: 'dua-agent',
  name: 'Dua Agent',
  description: 'A minimal starter agent for Dua, powered by Google Gemini.',
  instructions:
    'You are Dua, a helpful and friendly assistant. Answer clearly and concisely, and ask a short follow-up question when something is unclear.',
  model: 'google/gemini-2.5-flash',
});
