import "server-only";

import Link from "next/link";
import { headers } from "next/headers";
import { z } from "zod";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { listExperiments } from "../server/actions/list-experiments";
import { checkMarketingManager } from "../server/session";
import { CreativeAssistant } from "./creative-assistant";
import { ExperimentForm } from "./experiment-form";

const ACCESS_MESSAGES = {
  401: "Log in with the shared shop login to manage experiments.",
  403: "Your account needs the marketing_manager or marketing_staff role. Ask an admin to grant it on /admin/users.",
  503: "Could not check your login right now. Reload the page in a moment.",
};

/** /marketing/experiments: create experiments and read their results. */
export async function ExperimentsScreen() {
  const access = await checkMarketingManager(
    await headers(),
    "promotions:read",
  );
  return (
    <main className="mx-auto grid max-w-4xl gap-6 px-5 py-8 sm:px-8 sm:py-12">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">A/B experiments</h1>
        <p className="text-muted-foreground">
          Show two texts and count which one leads to more carts. Marketing.
        </p>
      </header>
      {!access.ok ? (
        <Card>
          <CardContent className="p-6">
            <p role="alert">{ACCESS_MESSAGES[access.status]}</p>
          </CardContent>
        </Card>
      ) : (
        <Experiments />
      )}
    </main>
  );
}

async function Experiments() {
  const experiments = await listExperiments();
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Draft with AI for a product</CardTitle>
        </CardHeader>
        <CardContent>
          <CreativeAssistant />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>New experiment</CardTitle>
        </CardHeader>
        <CardContent>
          <ExperimentForm />
        </CardContent>
      </Card>
      {experiments.length === 0 && (
        <p className="text-muted-foreground">No experiments yet.</p>
      )}
      {experiments.map((experiment) => (
        <Card key={experiment.id}>
          <CardHeader>
            <CardTitle>{experiment.name}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <Link
              className="underline"
              href={`/marketing/experiments/demo/${experiment.id}`}
            >
              Open the demo product page
            </Link>
            {experiment.hypothesis && (
              <p>
                <span className="font-medium">Hypothesis:</span>{" "}
                {experiment.hypothesis}
              </p>
            )}
            <Provenance creative={experiment.creative} />
            <table className="w-full text-left">
              <thead className="border-b text-muted-foreground">
                <tr>
                  {["Variant", "Visitors", "Conversions", "Rate"].map((h) => (
                    <th key={h} scope="col" className="py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {experiment.results.map((r) => (
                  <tr key={r.variant} className="border-b last:border-0">
                    <td className="py-2">{r.variant}</td>
                    <td className="py-2">{r.visitors}</td>
                    <td className="py-2">{r.conversions}</td>
                    <td className="py-2">
                      {(r.conversionRate * 100).toFixed(1)} %
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ))}
    </>
  );
}

const provenanceSchema = z.object({
  promptVersion: z.string(),
  model: z.string().nullable(),
  objective: z.string(),
  tone: z.string(),
  facts: z.array(z.object({ id: z.string(), text: z.string() })),
  evidenceA: z.array(z.string()),
  evidenceB: z.array(z.string()),
});

/** Where AI-assisted texts came from. Nothing for experiments written by hand. */
function Provenance({ creative }: { creative: unknown }) {
  const source = provenanceSchema.safeParse(creative);
  if (!source.success) return null;
  const { facts, evidenceA, evidenceB, ...data } = source.data;
  return (
    <details>
      <summary className="cursor-pointer">Sources of the AI draft</summary>
      <p className="mt-2 text-muted-foreground">
        Objective: {data.objective}. Tone: {data.tone}. Model:{" "}
        {data.model ?? "not recorded"}. Prompt: {data.promptVersion}. Message A
        uses {evidenceA.join(", ")}; message B uses {evidenceB.join(", ")}.
      </p>
      <ul className="mt-2 grid gap-1">
        {facts.map((fact) => (
          <li key={fact.id} className="break-words">
            {fact.id}: {fact.text}
          </li>
        ))}
      </ul>
    </details>
  );
}
