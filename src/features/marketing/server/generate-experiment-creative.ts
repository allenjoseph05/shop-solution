import "server-only";

import {
  buildMessages,
  checkCreative,
  completeEvidence,
  creativeOutputSchema,
  type CreativeIssue,
  type CreativeOutput,
  type Fact,
} from "../utils/experiment-creative";
import { askLlm } from "./ai/ask-llm";

export type CreativeResult =
  | { ok: true; draft: CreativeOutput; issues: CreativeIssue[] }
  | { ok: false; reason: "not_configured" | "unavailable" | "unusable" };

/** Two messages and a hypothesis from product facts and the brief. Remaining issues are shown to the manager. */
export async function generateExperimentCreative(
  brief: { objective: string; tone: string },
  facts: Fact[],
  timing?: { timeoutMs?: number; retryDelayMs?: number },
): Promise<CreativeResult> {
  const schema = creativeOutputSchema(facts);
  const result = await askLlm(
    (problems) => buildMessages(brief, facts, problems),
    (answer) => {
      const parsed = schema.safeParse(answer);
      if (!parsed.success)
        return {
          value: null,
          problems: [
            "The answer did not match the JSON format, the length limit or the fact IDs.",
          ],
        };
      const draft = parsed.data;
      for (const variant of [draft.variantA, draft.variantB])
        variant.factIds = completeEvidence(
          variant.text,
          variant.factIds,
          facts,
        );
      const issues = checkCreative(
        draft.variantA.text,
        draft.variantB.text,
        facts,
      );
      return {
        value: { draft, issues },
        problems: issues.map((issue) => `${issue.field}: ${issue.message}`),
      };
    },
    timing,
  );
  return result.ok ? { ok: true, ...result.value } : result;
}
