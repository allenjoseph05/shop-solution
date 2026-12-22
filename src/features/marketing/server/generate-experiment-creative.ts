import "server-only";

import { z } from "zod";
import {
  buildMessages,
  checkCreative,
  completeEvidence,
  creativeOutputSchema,
  type CreativeIssue,
  type CreativeOutput,
  type Fact,
} from "../utils/experiment-creative";

// The only place where the creative assistant talks to the AI provider. It receives product facts and
// the brief, never customer data, and saves nothing.

const reply = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string() }) }))
    .min(1),
});

export type CreativeResult =
  | { ok: true; draft: CreativeOutput; issues: CreativeIssue[] }
  | { ok: false; reason: "not_configured" | "unavailable" | "unusable" };

/** HTTPS, or a provider on this machine (a test double or an SSH tunnel). */
function providerUrl(value: string | undefined) {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  return url.protocol === "https:" || (url.protocol === "http:" && local)
    ? `${value.replace(/\/+$/, "")}/chat/completions`
    : null;
}

export async function generateExperimentCreative(
  brief: { objective: string; tone: string },
  facts: Fact[],
  // The provider allows one request per second.
  { timeoutMs = 20_000, retryDelayMs = 1_100 } = {},
): Promise<CreativeResult> {
  const { LLM_API_KEY, LLM_BASE_URL, LLM_MODEL } = process.env;
  const url = providerUrl(LLM_BASE_URL);
  if (!LLM_API_KEY || !url || !LLM_MODEL)
    return { ok: false, reason: "not_configured" };

  const schema = creativeOutputSchema(facts);
  let best: Extract<CreativeResult, { ok: true }> | null = null;
  let problems: string[] = [];
  // One retry that tells the model what was wrong.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt)
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    let answer: unknown;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${LLM_API_KEY}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: LLM_MODEL,
          messages: buildMessages(brief, facts, problems),
          response_format: { type: "json_object" },
          max_completion_tokens: 800,
        }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) return best ?? { ok: false, reason: "unavailable" };
      answer = await response.json();
    } catch {
      return best ?? { ok: false, reason: "unavailable" };
    }
    const draft = parseDraft(answer, schema);
    if (!draft) {
      problems = [
        "The answer did not match the JSON format, the length limit or the fact IDs.",
      ];
      continue;
    }
    for (const variant of [draft.variantA, draft.variantB])
      variant.factIds = completeEvidence(variant.text, variant.factIds, facts);
    const issues = checkCreative(
      draft.variantA.text,
      draft.variantB.text,
      facts,
    );
    if (!best || issues.length < best.issues.length)
      best = { ok: true, draft, issues };
    if (!issues.length) break;
    problems = issues.map((issue) => `${issue.field}: ${issue.message}`);
  }
  return best ?? { ok: false, reason: "unusable" };
}

function parseDraft(
  answer: unknown,
  schema: ReturnType<typeof creativeOutputSchema>,
) {
  const parsed = reply.safeParse(answer);
  if (!parsed.success) return null;
  try {
    const draft = schema.safeParse(
      JSON.parse(parsed.data.choices[0].message.content),
    );
    return draft.success ? draft.data : null;
  } catch {
    return null;
  }
}
