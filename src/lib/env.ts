import "server-only";
import { z } from "zod";

const schema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
  OPENAI_API_KEY: z.string().min(1),
});
export type LiveEnv = z.infer<typeof schema>;

/**
 * Returns the live settings, or null for demo mode.
 * Once any Supabase key is set, a missing key is an error: quietly falling back to the demo would hide it.
 * An OpenAI key alone means nothing, because Netlify adds one to every site.
 */
export function readEnv(source: Record<string, string | undefined> = process.env): LiveEnv | null {
  const keys = Object.keys(schema.shape) as (keyof LiveEnv)[];
  const missing = keys.filter((key) => !source[key]?.trim());
  if (!keys.some((key) => key.startsWith("SUPABASE_") && !missing.includes(key))) return null;
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(", ")}`);
  return schema.parse(source);
}

export const isDemo = () => readEnv() === null;
