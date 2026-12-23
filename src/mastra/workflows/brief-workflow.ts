import { createStep, createWorkflow } from '@mastra/core/workflows';
import { z } from 'zod';
import { DEFAULT_TIMEZONE, formatCurrentTime, isValidTimeZone } from '../tools/current-time-tool.ts';

export const DEFAULT_WORKFLOW_TIMEZONE = DEFAULT_TIMEZONE;

const BULLET_PREFIX = /^(?:[-*\u2022\u2023\u25E6\u2043\u2219]|\d+[.)]|\[[ xX]?\])\s+/;
const CHECKBOX_PREFIX = /^\[[ xX]?\]\s*/;
const ACTION_LINE =
  /^(?:todo|to-do|to do|action(?: item)?|follow[- ]?up|next step|task)\b|\b(?:todo|action item)\s*:|\[[ ]\]/i;

export const workflowInputSchema = z.object({
  rawNotes: z.string().min(1).describe('Messy notes to turn into a brief.'),
  timezone: z
    .string()
    .optional()
    .describe('IANA timezone for the brief timestamp, e.g. "Asia/Kolkata". Defaults to Asia/Kolkata.'),
});

export const preparedNotesSchema = z.object({
  normalizedNotes: z.string().describe('Cleaned notes, one item per line, bullet markers removed.'),
  lines: z.array(z.string()).describe('The cleaned non-empty lines.'),
  lineCount: z.number().int(),
  wordCount: z.number().int(),
  actionLines: z.array(z.string()).describe('Lines that look like explicit TODO / action items.'),
  timezone: z.string(),
  generatedAt: z.string().describe('Human-readable timestamp in the chosen timezone.'),
  generatedAtIso: z.string().describe('The same instant as an ISO 8601 UTC timestamp.'),
});

export const briefSchema = z.object({
  summary: z.string(),
  actionItems: z.array(z.string()),
  generatedAt: z.string(),
  wordCount: z.number().int(),
});

export type PreparedNotes = z.infer<typeof preparedNotesSchema>;
export type Brief = z.infer<typeof briefSchema>;

/** Resolve a requested timezone, falling back to Asia/Kolkata when missing or invalid. */
export function resolveTimezone(timezone?: string): string {
  const tz = timezone?.trim();
  return tz && isValidTimeZone(tz) ? tz : DEFAULT_WORKFLOW_TIMEZONE;
}

/** Deterministically clean raw notes: normalize whitespace, strip bullets, split into lines. */
export function normalizeNotes(rawNotes: string) {
  // Clean whitespace first, then detect TODO/action lines BEFORE stripping bullet or
  // checkbox markers, so "- [ ] call supplier" is still recognised as an action.
  const cleaned = rawNotes
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0);

  const lines: string[] = [];
  const actionLines: string[] = [];
  for (const line of cleaned) {
    const isAction = ACTION_LINE.test(line.replace(BULLET_PREFIX, '')) || /^[-*\u2022]?\s*\[ \]/.test(line);
    const text = line.replace(BULLET_PREFIX, '').replace(CHECKBOX_PREFIX, '').trim();
    if (!text) continue;
    lines.push(text);
    if (isAction) actionLines.push(text);
  }

  const normalizedNotes = lines.join('\n');
  const words = normalizedNotes.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

  return { normalizedNotes, lines, lineCount: lines.length, wordCount: words.length, actionLines };
}

export function prepareNotes(
  input: z.infer<typeof workflowInputSchema>,
  now: Date = new Date(),
): PreparedNotes {
  const timezone = resolveTimezone(input.timezone);
  const time = formatCurrentTime(timezone, now);
  return {
    ...normalizeNotes(input.rawNotes),
    timezone,
    generatedAt: time.formatted,
    generatedAtIso: time.iso,
  };
}

/** Prompt given to notesAgent for the structured brief. */
export function buildBriefPrompt(prepared: PreparedNotes): string {
  const detected = prepared.actionLines.length
    ? prepared.actionLines.map((l) => '- ' + l).join('\n')
    : '(none detected)';
  return [
    'Turn the following notes into a brief.',
    'Return:',
    '- summary: a short, clean summary of the notes (2-4 sentences).',
    '- actionItems: concrete action items ordered by priority (high first). Include every detected TODO/action line. Use an empty list if there are none.',
    'Do not invent facts that are not in the notes.',
    '',
    'Brief generated at: ' + prepared.generatedAt + ' (' + prepared.timezone + ')',
    '',
    'Detected TODO/action lines:',
    detected,
    '',
    'Notes:',
    prepared.normalizedNotes,
  ].join('\n');
}

const briefFromAgentSchema = z.object({
  summary: z.string(),
  actionItems: z.array(z.string()),
});

export const prepareNotesStep = createStep({
  id: 'prepare-notes',
  description: 'Cleans the raw notes, counts lines/words, detects TODO lines, and adds a timestamp.',
  inputSchema: workflowInputSchema,
  outputSchema: preparedNotesSchema,
  execute: async ({ inputData }) => prepareNotes(inputData),
});

export const generateBriefStep = createStep({
  id: 'generate-brief',
  description: 'Uses notesAgent to turn the prepared notes into a structured brief.',
  inputSchema: preparedNotesSchema,
  outputSchema: briefSchema,
  execute: async ({ inputData, mastra }) => {
    // notesAgent is registered on the Mastra instance under the key "notesAgent".
    const agent = mastra.getAgent('notesAgent');
    const response = await agent.generate(buildBriefPrompt(inputData), {
      structuredOutput: { schema: briefFromAgentSchema },
    });
    const brief = briefFromAgentSchema.parse(response.object);

    return briefSchema.parse({
      summary: brief.summary.trim(),
      actionItems: brief.actionItems.map((item) => item.trim()).filter((item) => item.length > 0),
      generatedAt: inputData.generatedAt,
      wordCount: inputData.wordCount,
    });
  },
});

export const briefWorkflow = createWorkflow({
  id: 'brief-workflow',
  description: 'Turns messy raw notes into a structured brief (summary + prioritized action items).',
  inputSchema: workflowInputSchema,
  outputSchema: briefSchema,
})
  .then(prepareNotesStep)
  .then(generateBriefStep)
  .commit();
