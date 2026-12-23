import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function formatCurrentTime(timeZone: string = DEFAULT_TIMEZONE, now: Date = new Date()) {
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  }).format(now);

  return {
    timezone: timeZone,
    formatted,
    iso: now.toISOString(),
    unixMs: now.getTime(),
  };
}

export const currentTimeTool = createTool({
  id: 'current-time',
  description:
    'Returns the current date and time in a given IANA timezone (for example "Asia/Kolkata", "UTC", "America/New_York"). Defaults to Asia/Kolkata.',
  inputSchema: z.object({
    timezone: z
      .string()
      .optional()
      .describe('IANA timezone name, e.g. "Asia/Kolkata". Defaults to Asia/Kolkata.'),
  }),
  outputSchema: z.object({
    timezone: z.string(),
    formatted: z.string().describe('Human-readable local date and time.'),
    iso: z.string().describe('The same instant as an ISO 8601 UTC timestamp.'),
    unixMs: z.number().describe('Milliseconds since the Unix epoch.'),
    error: z.string().optional().describe('Set when the requested timezone is invalid.'),
  }),
  execute: async ({ timezone }) => {
    const tz = timezone?.trim() || DEFAULT_TIMEZONE;
    if (!isValidTimeZone(tz)) {
      return {
        ...formatCurrentTime(DEFAULT_TIMEZONE),
        error: `Unknown timezone "${tz}". Use an IANA timezone name such as "Asia/Kolkata" or "UTC". Showing ${DEFAULT_TIMEZONE} time instead.`,
      };
    }
    return formatCurrentTime(tz);
  },
});
