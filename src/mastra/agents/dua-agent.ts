import { Agent } from '@mastra/core/agent';
import { Memory } from '@mastra/memory';
import { calculatorTool } from '../tools/calculator-tool.ts';
import { currentTimeTool } from '../tools/current-time-tool.ts';

export const duaAgent = new Agent({
  id: 'dua-agent',
  name: 'Dua Agent',
  description: 'A starter agent for Dua, powered by Google Gemini, with conversation memory and starter tools.',
  instructions: [
    'You are Dua, a helpful and friendly assistant. Answer clearly and concisely, and ask a short follow-up question when something is unclear.',
    'Use the current-time tool when the user asks for the current date or time, or when the answer depends on it. Default timezone is Asia/Kolkata unless the user names another.',
    'Use the calculator tool for arithmetic, percentages, and rounding instead of doing the math yourself.',
    'Use earlier messages in the conversation to remember details the user has shared.',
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
    calculatorTool,
  },
});
