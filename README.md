# mastra-Dua

A minimal [Mastra](https://mastra.ai) TypeScript starter for Dua, using **Google Gemini** through Mastra's built-in model router (`google/gemini-2.5-flash`), with **conversation memory** (LibSQL), two starter **tools**, a specialist **notes agent**, and a multi-step **brief workflow**.

## Project structure

```
src/mastra/
  index.ts                       # Mastra instance: registers agents, briefWorkflow + LibSQL storage
  agents/dua-agent.ts            # Dua agent (Google Gemini) with memory and tools
  agents/notes-agent.ts          # Notes specialist agent (Google Gemini) with memory
  workflows/brief-workflow.ts    # Two-step workflow: prepare notes -> structured brief
  tools/current-time-tool.ts     # Current date/time in any IANA timezone
  tools/calculator-tool.ts       # Safe math expression evaluator (no eval)
tests/                        # Unit tests (node --test)
.env.example                  # Placeholders for env vars
```

## Requirements

- Node.js >= 22.13.0

## Setup

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Create your local env file and add your Gemini API key (get one from [Google AI Studio](https://aistudio.google.com/app/apikey)):

   ```bash
   cp .env.example .env
   # then edit .env and set GOOGLE_GENERATIVE_AI_API_KEY=<your key>
   ```

   Never commit `.env` or `mastra.db`; both are ignored by git.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts `mastra dev` with Mastra Studio at http://localhost:4111 |
| `npm run build` | Builds the project with `mastra build` (output in `.mastra/`) |
| `npm run typecheck` | Type-checks with `tsc --noEmit` |
| `npm test` | Runs the unit tests with Node's built-in test runner |
| `npm start` | Runs the built server (`mastra start`) |

## Conversation memory

`duaAgent` has Mastra `Memory` attached (`lastMessages: 20`), so it remembers earlier messages in the same conversation thread in Mastra Studio and API calls.

Memory is persisted by the `LibSQLStore` configured in `src/mastra/index.ts`:

- By default it uses a local file, `file:./mastra.db`, so `npm run dev` works with no external setup.
- To use Turso/LibSQL instead, set `MASTRA_DB_URL` (for example `libsql://<your-db>.turso.io`) and `MASTRA_DB_AUTH_TOKEN` in `.env`.

To use memory from the API, call the agent with a `memory` option containing a `thread` and `resource` ID. Mastra Studio does this automatically per chat.

## Starter tools

| Tool | ID | What it does |
| --- | --- | --- |
| `currentTimeTool` | `current-time` | Returns the current date and time for an IANA timezone (default `Asia/Kolkata`), as a readable local time plus an ISO 8601 UTC timestamp. Invalid timezones return an error message and fall back to `Asia/Kolkata`. No network calls. |
| `calculatorTool` | `calculator` | Safely evaluates math expressions with a small recursive-descent parser (no `eval` or `new Function`). Supports `+ - * / %` (modulo), `^`, parentheses, percentages (`18% of 2500`, `250 + 18%`), and `round`, `floor`, `ceil`, `abs`, `sqrt`, `min`, `max`. Invalid expressions return `ok: false` with an error message. |

Both tools are registered on `duaAgent`, and its instructions tell it when to use them.

## Notes agent and brief workflow

**`notesAgent`** (`src/mastra/agents/notes-agent.ts`) is a second, specialist agent powered by `google/gemini-2.5-flash`, with `Memory` (`lastMessages: 20`) and `currentTimeTool`. It focuses on turning messy notes into a clean summary, key takeaways, and prioritized action items.

**`briefWorkflow`** (`src/mastra/workflows/brief-workflow.ts`) is a two-step Mastra workflow built with `createWorkflow` / `createStep`:

- **Input:** `{ rawNotes: string, timezone?: string }` (timezone defaults to `Asia/Kolkata`).
- **Step 1, `prepare-notes`:** deterministic and offline. It normalizes whitespace, strips bullets, splits the notes into lines, counts lines and words, detects explicit TODO/action lines, and adds the current timestamp in the chosen timezone.
- **Step 2, `generate-brief`:** calls `notesAgent` with structured output and validates the result.
- **Output:** `{ summary: string, actionItems: string[], generatedAt: string, wordCount: number }`.

Run it from Mastra Studio (Workflows tab) or from code:

```ts
import { mastra } from './src/mastra/index.ts';

const workflow = mastra.getWorkflow('briefWorkflow');
const run = await workflow.createRun();
const result = await run.start({ inputData: { rawNotes: '- TODO: send budget\nDiscuss pricing' } });
if (result.status === 'success') console.log(result.result);
```

Step 2 needs `GOOGLE_GENERATIVE_AI_API_KEY`. The unit tests mock `notesAgent`, so `npm test` runs offline without a key.

## Changing the model

Edit the `model` field in `src/mastra/agents/dua-agent.ts`. Any `google/<model>` ID from Mastra's provider registry works, for example `google/gemini-3.8-flash`.

## Learn more

- [Mastra docs](https://mastra.ai/docs/)
- [Mastra memory](https://mastra.ai/docs/memory/overview)
- [Mastra tools](https://mastra.ai/docs/agents/using-tools)
