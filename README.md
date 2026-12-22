# mastra-Dua

A fresh, minimal [Mastra](https://mastra.ai) TypeScript starter for Dua, using **Google Gemini** through Mastra's built-in model router (`google/gemini-2.5-flash`).

## Project structure

```
src/mastra/
  index.ts              # Mastra instance, registers duaAgent
  agents/dua-agent.ts   # Minimal Dua agent (Google Gemini)
.env.example            # Placeholder for the Gemini API key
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

   Never commit `.env`; it is ignored by git.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts `mastra dev` with Mastra Studio at http://localhost:4111 |
| `npm run build` | Builds the project with `mastra build` (output in `.mastra/`) |
| `npm run typecheck` | Type-checks with `tsc --noEmit` |
| `npm start` | Runs the built server (`mastra start`) |

## Changing the model

Edit the `model` field in `src/mastra/agents/dua-agent.ts`. Any `google/<model>` ID from Mastra's provider registry works, for example `google/gemini-3.8-flash`.

## Learn more

- [Mastra docs](https://mastra.ai/docs/)
- [Mastra models](https://mastra.ai/models)
