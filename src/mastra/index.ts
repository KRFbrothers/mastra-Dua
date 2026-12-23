import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { duaAgent } from './agents/dua-agent.ts';
import { notesAgent } from './agents/notes-agent.ts';
import { briefWorkflow } from './workflows/brief-workflow.ts';

// Local file DB by default so `npm run dev` works with zero external setup.
// Point MASTRA_DB_URL (and optionally MASTRA_DB_AUTH_TOKEN) at Turso/LibSQL for hosted storage.
export const mastra = new Mastra({
  agents: { duaAgent, notesAgent },
  workflows: { briefWorkflow },
  storage: new LibSQLStore({
    id: 'mastra-storage',
    url: process.env.MASTRA_DB_URL ?? 'file:./mastra.db',
    authToken: process.env.MASTRA_DB_AUTH_TOKEN || undefined,
  }),
});
