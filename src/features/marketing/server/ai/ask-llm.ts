import "server-only";

import { z } from "zod";
import { postToAi } from "./ai-provider";

// One JSON answer from the chat model, for Marketing's assistants (MAR-71, MAR-72, MAR-73). It saves nothing,
// and callers never pass customer data to it.

export type LlmMessage = { role: string; content: string };
/** What the caller found in an answer: null when it cannot be used, and what is wrong with it. */
export type Verdict<T> = { value: T | null; problems: string[] };
export type LlmFailure = {
  ok: false;
  reason: "not_configured" | "unavailable" | "unusable";
};
export type LlmResult<T> =
  { ok: true; value: T; problems: string[] } | LlmFailure;

const reply = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string() }) }))
    .min(1),
});

/** The JSON the model wrote, or undefined when the answer has none. */
function parseAnswer(answer: unknown): unknown {
  const parsed = reply.safeParse(answer);
  if (!parsed.success) return undefined;
  try {
    return JSON.parse(parsed.data.choices[0].message.content);
  } catch {
    return undefined;
  }
}

/**
 * Asks for one JSON answer. An answer with problems is asked for once more, telling the model what was
 * wrong; the answer with the fewest problems wins.
 */
export async function askLlm<T>(
  buildMessages: (problems: string[]) => LlmMessage[],
  judge: (answer: unknown) => Verdict<T>,
  // The provider allows one request per second.
  {
    timeoutMs = 20_000,
    retryDelayMs = 1_100,
    attempts = 2,
    temperature = undefined as number | undefined,
  } = {},
): Promise<LlmResult<T>> {
  const { LLM_MODEL } = process.env;
  const post = postToAi("chat/completions");
  if (!post || !LLM_MODEL) return { ok: false, reason: "not_configured" };

  let best: Extract<LlmResult<T>, { ok: true }> | null = null;
  let problems: string[] = [];
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (attempt > 1)
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    let answer: unknown;
    try {
      const response = await post(
        {
          model: LLM_MODEL,
          messages: buildMessages(problems),
          response_format: { type: "json_object" },
          max_completion_tokens: 1_200,
          temperature,
        },
        timeoutMs,
      );
      if (response.status === 429 && attempt < attempts) continue;
      if (!response.ok) return best ?? { ok: false, reason: "unavailable" };
      answer = await response.json();
    } catch {
      return best ?? { ok: false, reason: "unavailable" };
    }
    const verdict = judge(parseAnswer(answer));
    problems = verdict.problems;
    if (
      verdict.value !== null &&
      (!best || problems.length < best.problems.length)
    )
      best = { ok: true, value: verdict.value, problems };
    if (best && !best.problems.length) break;
  }
  return best ?? { ok: false, reason: "unusable" };
}
