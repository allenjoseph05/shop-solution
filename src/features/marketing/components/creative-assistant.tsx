"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { CREATIVE_TONES } from "../schemas/experiment.schema";
import { ExperimentProduct } from "./experiment-product";
import { ProductPicker, type PickedOffer as Offer } from "./product-picker";

type Variant = { text: string; angle: string; evidence: string[] };
type Draft = {
  offer: Offer;
  promotion: Offer["promotions"][number] | null;
  facts: { id: string; kind: string; text: string }[];
  factsVersion: string;
  variantA: Variant;
  variantB: Variant;
  hypothesis: string;
  issues: { field: string; message: string }[];
};
type Brief = {
  offerId: string;
  promotionId?: string;
  objective: string;
  tone: string;
};
type ApiError = { message: string; fieldErrors: Record<string, string[]> };

const API = "/api/v1/marketing/experiments";
const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring";
const textareaClass =
  "min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring";

async function call<T>(
  path: string,
  body?: unknown,
): Promise<{ data: T } | { error: ApiError }> {
  try {
    const response = await fetch(
      `${API}${path}`,
      body === undefined
        ? undefined
        : {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          },
    );
    const payload = await response.json().catch(() => null);
    if (response.ok && payload) return { data: payload.data as T };
    return {
      error: {
        message: payload?.error?.message ?? "Something went wrong. Try again.",
        fieldErrors: payload?.error?.fieldErrors ?? {},
      },
    };
  } catch {
    return {
      error: {
        message: "Could not reach the server. Try again.",
        fieldErrors: {},
      },
    };
  }
}

function Errors({ id, messages }: { id: string; messages?: string[] }) {
  return messages?.length ? (
    <ul id={id} className="grid gap-1 text-sm text-destructive">
      {messages.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  ) : null;
}

/** Choose a product, generate two messages from its facts, edit them and create the experiment. */
export function CreativeAssistant() {
  const router = useRouter();
  // A new key empties the product field after an experiment is created.
  const [round, setRound] = useState(0);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [draft, setDraft] = useState<{ brief: Brief; value: Draft } | null>(
    null,
  );
  const [busy, setBusy] = useState<"draft" | "create" | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState("");

  function start(step: typeof busy) {
    setBusy(step);
    setErrors({});
    setMessage("");
  }

  function showError(error: ApiError) {
    setErrors(error.fieldErrors);
    setMessage(error.message);
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!offer) return;
    const form = new FormData(event.currentTarget);
    const promotionId = String(form.get("promotionId") ?? "");
    const brief: Brief = {
      offerId: offer.offerId,
      ...(promotionId && { promotionId }),
      objective: String(form.get("objective")),
      tone: String(form.get("tone")),
    };
    start("draft");
    const result = await call<Draft>("/ai-draft", brief);
    setBusy(null);
    if ("error" in result) return showError(result.error);
    setDraft({ brief, value: result.data });
    const found: Record<string, string[]> = {};
    for (const issue of result.data.issues)
      (found[issue.field] ??= []).push(issue.message);
    setErrors(found);
    setMessage(
      result.data.issues.length
        ? "Draft ready. Correct the marked messages before you create the experiment."
        : "Draft ready. Read both messages and edit them if needed.",
    );
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const form = new FormData(event.currentTarget);
    const { brief, value } = draft;
    start("create");
    const result = await call<{ id: string }>("", {
      name: String(form.get("name")),
      variantA: value.variantA.text,
      variantB: value.variantB.text,
      percentA: Number(form.get("percentA")),
      creative: {
        ...brief,
        hypothesis: value.hypothesis,
        factsVersion: value.factsVersion,
        evidenceA: value.variantA.evidence,
        evidenceB: value.variantB.evidence,
      },
    });
    setBusy(null);
    if ("error" in result) return showError(result.error);
    setDraft(null);
    setOffer(null);
    setRound((now) => now + 1);
    setMessage("Experiment created. It is the first one in the list below.");
    router.refresh();
  }

  const edit = (change: Partial<Draft>) =>
    setDraft((now) => now && { ...now, value: { ...now.value, ...change } });

  return (
    <div className="grid gap-6">
      <form onSubmit={generate} noValidate className="grid gap-4">
        <ProductPicker
          key={round}
          disabled={busy !== null}
          onPick={(picked) => {
            setOffer(picked);
            setDraft(null);
            setErrors({});
            setMessage("");
          }}
        />
        {offer && (
          <>
            <div className="grid gap-1">
              <Label htmlFor="creative-promotion">Promotion (optional)</Label>
              <select
                key={offer.offerId}
                id="creative-promotion"
                name="promotionId"
                className={selectClass}
              >
                <option value="">No promotion</option>
                {offer.promotions.map((p) => (
                  <option key={p.promotionId} value={p.promotionId}>
                    {`${p.name} (${p.label})`}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor="creative-objective">Objective</Label>
              <Input
                id="creative-objective"
                name="objective"
                maxLength={200}
                placeholder="For example: more students add it to the cart"
                aria-invalid={Boolean(errors.objective)}
                aria-describedby="creative-objective-hint creative-objective-error"
              />
              <p
                id="creative-objective-hint"
                className="text-sm text-muted-foreground"
              >
                The objective and the product facts go to the AI provider. Do
                not enter personal data.
              </p>
              <Errors
                id="creative-objective-error"
                messages={errors.objective}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="creative-tone">Tone</Label>
              <select id="creative-tone" name="tone" className={selectClass}>
                {CREATIVE_TONES.map((tone) => (
                  <option key={tone}>{tone}</option>
                ))}
              </select>
            </div>
            <Button
              type="submit"
              variant={draft ? "outline" : "default"}
              disabled={busy !== null}
              className="justify-self-start"
            >
              {busy === "draft" ? "Generating…" : "Generate two messages"}
            </Button>
          </>
        )}
      </form>

      {draft && (
        <form onSubmit={create} noValidate className="grid gap-5 border-t pt-5">
          <div className="grid gap-5 md:grid-cols-2">
            {(["variantA", "variantB"] as const).map((key) => {
              const variant = draft.value[key];
              const label = `Message ${key === "variantA" ? "A" : "B"}`;
              return (
                <section
                  key={key}
                  aria-label={label}
                  className="grid content-start gap-3"
                >
                  <ExperimentProduct
                    product={draft.value.offer}
                    promotion={draft.value.promotion}
                    text={variant.text}
                  />
                  <div className="grid gap-1">
                    <Label htmlFor={`creative-${key}`}>{label}</Label>
                    <textarea
                      id={`creative-${key}`}
                      className={textareaClass}
                      maxLength={300}
                      value={variant.text}
                      aria-invalid={Boolean(errors[key])}
                      aria-describedby={`creative-${key}-error`}
                      onChange={(event) =>
                        edit({
                          [key]: { ...variant, text: event.target.value },
                        })
                      }
                    />
                    <Errors
                      id={`creative-${key}-error`}
                      messages={errors[key]}
                    />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Angle: {variant.angle}. Based on facts{" "}
                    {variant.evidence.join(", ")}.
                  </p>
                </section>
              );
            })}
          </div>
          <details open className="text-sm">
            <summary className="cursor-pointer font-medium">
              Product facts from the shop
            </summary>
            <dl className="mt-2 grid gap-1">
              {draft.value.facts.map((fact) => (
                <div key={fact.id} className="flex gap-2">
                  <dt className="w-32 shrink-0 text-muted-foreground">
                    {fact.id} {fact.kind}
                  </dt>
                  <dd className="min-w-0 break-words">{fact.text}</dd>
                </div>
              ))}
            </dl>
          </details>
          <div className="grid gap-1">
            <Label htmlFor="creative-hypothesis">Hypothesis</Label>
            <textarea
              id="creative-hypothesis"
              className={textareaClass}
              maxLength={400}
              value={draft.value.hypothesis}
              onChange={(event) => edit({ hypothesis: event.target.value })}
            />
            <Errors
              id="creative-hypothesis-error"
              messages={errors["creative.hypothesis"]}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1">
              <Label htmlFor="creative-name">Experiment name</Label>
              <Input
                id="creative-name"
                name="name"
                maxLength={100}
                defaultValue={`${draft.value.offer.name.slice(0, 80)}: A/B text`}
                aria-describedby="creative-name-error"
              />
              <Errors id="creative-name-error" messages={errors.name} />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="creative-percent">Share of message A (%)</Label>
              <Input
                id="creative-percent"
                name="percentA"
                type="number"
                min={1}
                max={99}
                defaultValue={50}
                aria-describedby="creative-percent-error"
              />
              <Errors id="creative-percent-error" messages={errors.percentA} />
            </div>
          </div>
          <Button
            type="submit"
            disabled={busy !== null}
            className="justify-self-start"
          >
            {busy === "create" ? "Creating…" : "Approve and start experiment"}
          </Button>
        </form>
      )}
      <p role="status" className="text-sm">
        {message}
      </p>
    </div>
  );
}
