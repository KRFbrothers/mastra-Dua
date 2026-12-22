import { Mastra } from '@mastra/core/mastra';
import { duaAgent } from './agents/dua-agent';

export const mastra = new Mastra({
  agents: { duaAgent },
});
