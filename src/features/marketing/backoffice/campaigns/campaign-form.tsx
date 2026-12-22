"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import {
  inputBox,
  primaryButton,
  secondaryButton,
} from "../shared/token-classes";
import { MessageBox, type Message } from "../discounts/message-box";
import { cn } from "@/shared/utils/cn";
import {
  createCampaign,
  loginUrl,
  updateCampaign,
  type CampaignDetail,
} from "./campaign-client";
import {
  emptyValues,
  firstErrorField,
  isUnchanged,
  mapApiFieldErrors,
  toCampaignBody,
  validateCampaignForm,
  type CampaignFormValues,
  type FieldErrors,
  type FieldName,
} from "./campaign-form-values";
import { setCampaignFlash } from "./campaign-flash";
import { CampaignPreview } from "./campaign-preview";
import { RecommendationsPanel } from "./recommendations-panel";
import { AiDraftPanel } from "./ai-draft-panel";
import type { CampaignDraftSuggestion } from "./campaign-draft.schema";
import { campaignTexts as texts } from "./campaign-texts";

// A new saved version (after a save or a refetch) is shown by remounting the form with a new `key`.
type Props = {
  /** Set when editing a draft; without it the form creates a new draft. */
  campaignId?: string;
  saved?: CampaignFormValues;
  onSaved?: (campaign: CampaignDetail) => void;
  /** The draft is no longer editable (409 not_editable): the page should reload it. */
  onNotEditable?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
};

const fieldId = (field: keyof FieldErrors) => `campaign-form-${field}`;

export function CampaignForm({
  campaignId,
  saved = emptyValues,
  onSaved,
  onNotEditable,
  onDirtyChange,
}: Props) {
  const router = useRouter();
  const editing = campaignId !== undefined;
  const ownPath = editing
    ? `/marketing/campaigns/${campaignId}`
    : "/marketing/campaigns/new";
  const [values, setValues] = useState<CampaignFormValues>(saved);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<Message | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [appliedSuggestion, setAppliedSuggestion] =
    useState<CampaignDraftSuggestion | null>(null);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const formRef = useRef<HTMLFormElement>(null);

  const unchanged = isUnchanged(values, saved);
  const needsEdit =
    appliedSuggestion !== null &&
    values.subject.trim() === appliedSuggestion.subject &&
    values.body.trim() === appliedSuggestion.body;

  function applySuggestion(suggestion: CampaignDraftSuggestion) {
    setValues((current) => ({ ...current, ...suggestion }));
    setAppliedSuggestion(suggestion);
    setErrors({});
    setTab("write");
  }

  useEffect(() => {
    onDirtyChange?.(!unchanged);
  }, [unchanged, onDirtyChange]);

  function update(field: FieldName, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function showErrors(next: FieldErrors) {
    setErrors(next);
    const first = firstErrorField(next);
    if (first) {
      setTab("write");
      requestAnimationFrame(() =>
        formRef.current
          ?.querySelector<HTMLElement>(`#${fieldId(first)}`)
          ?.focus(),
      );
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || drafting || unchanged || needsEdit) return;
    const localErrors = validateCampaignForm(values);
    if (firstErrorField(localErrors)) {
      setMessage(null);
      showErrors(localErrors);
      return;
    }

    setErrors({});
    setMessage(null);
    setSubmitting(true);
    const body = toCampaignBody(values);
    const result = editing
      ? await updateCampaign(campaignId, body)
      : await createCampaign(body);
    setSubmitting(false);

    if (result.ok) {
      if (editing) {
        onSaved?.(result.data); // the page shows "Changes saved." and remounts the form
      } else {
        // Reset, so going back to "New campaign" starts empty, then open the draft to preview and send.
        setValues(emptyValues);
        setAppliedSuggestion(null);
        setCampaignFlash(texts.created(result.data.name));
        onSaved?.(result.data);
        router.push(`/marketing/campaigns/${result.data.id}`);
      }
      return;
    }

    const error = result.error;
    if (error.kind === "unauthorized") router.push(loginUrl(ownPath));
    else if (error.kind === "invalid") {
      setMessage({ kind: "error", text: texts.checkFields });
      showErrors(mapApiFieldErrors(error.fieldErrors, values));
    } else if (error.kind === "conflict" && error.code === "not_editable") {
      setMessage({ kind: "error", text: texts.notEditable });
      onNotEditable?.();
    } else if (error.kind === "forbidden")
      setMessage({ kind: "error", text: texts.forbidden });
    else setMessage({ kind: "error", text: texts.unavailable });
  }

  const tabButton = (name: "write" | "preview", label: string) => (
    <button
      aria-selected={tab === name}
      className={cn(
        "min-h-10 flex-1 border-b-2 px-[var(--space-3)] font-medium",
        tab === name
          ? "border-[var(--color-primary)] text-[var(--color-primary)]"
          : "border-transparent",
      )}
      onClick={() => setTab(name)}
      role="tab"
      type="button"
    >
      {label}
    </button>
  );

  return (
    <form
      className="flex flex-col gap-[var(--space-3)]"
      noValidate
      onSubmit={submit}
      ref={formRef}
    >
      <MessageBox message={message} />

      <AiDraftPanel onApply={applySuggestion} disabled={submitting} />

      <div className="grid gap-[var(--space-3)] md:grid-cols-2">
        <TextField
          error={errors.name}
          field="name"
          label="Name"
          hint="Only shown in the back-office."
          onChange={(v) => update("name", v)}
          value={values.name}
        />
        <TextField
          error={errors.subject}
          field="subject"
          label="Subject"
          hint="The subject line subscribers see."
          onChange={(v) => update("subject", v)}
          value={values.subject}
        />
      </div>

      {/* TODO(MKT-22): scheduled sends (scheduledAt) belong to MAR-26; no schedule field until then. */}

      <div className="flex md:hidden" role="tablist" aria-label="Editor">
        {tabButton("write", "Write")}
        {tabButton("preview", "Preview")}
      </div>

      <div className="grid gap-[var(--space-3)] md:grid-cols-2">
        <div
          className={cn(
            "flex flex-col gap-[var(--space-1)]",
            tab === "write" ? "" : "hidden md:flex",
          )}
        >
          <Label
            className="text-[length:var(--font-size-body)] font-medium"
            htmlFor={fieldId("body")}
          >
            Email text
          </Label>
          <p
            className="text-sm text-[var(--color-muted)]"
            id={`${fieldId("body")}-hint`}
          >
            Plain text. Addresses starting with http:// or https:// become
            links.
          </p>
          <textarea
            aria-describedby={[
              `${fieldId("body")}-hint`,
              errors.body ? `${fieldId("body")}-error` : null,
            ]
              .filter(Boolean)
              .join(" ")}
            aria-invalid={errors.body ? true : undefined}
            className={cn(inputBox, "min-h-72 font-mono text-sm")}
            id={fieldId("body")}
            name="body"
            onChange={(event) => update("body", event.target.value)}
            value={values.body}
          />
          <FieldError error={errors.body} field="body" />
        </div>
        <div className={tab === "preview" ? "" : "hidden md:block"}>
          <CampaignPreview
            body={values.body}
            greetByName={values.greetByName}
            recommendations={values.recommendations}
            subject={values.subject}
            suggestProducts={values.suggestProducts}
          />
        </div>
      </div>

      <fieldset className="flex flex-col gap-[var(--space-1)]">
        <legend className="font-medium">{texts.personal.legend}</legend>
        <p className="text-sm text-[var(--color-muted)]">
          {texts.personal.hint}
        </p>
        {(["greetByName", "suggestProducts"] as const).map((option) => (
          <label
            className="flex min-h-10 items-center gap-[var(--space-2)]"
            key={option}
          >
            <input
              checked={values[option]}
              name={option}
              onChange={(event) => {
                const { checked } = event.target;
                setValues((current) => ({ ...current, [option]: checked }));
              }}
              type="checkbox"
            />
            {texts.personal[option]}
          </label>
        ))}
      </fieldset>

      {values.suggestProducts ? (
        <div id={fieldId("recommendations")} tabIndex={-1}>
          <RecommendationsPanel
            disabled={submitting}
            email={{ subject: values.subject, body: values.body }}
            onBusyChange={setDrafting}
            onChange={(change) => {
              setErrors((now) => ({ ...now, recommendations: undefined }));
              setValues((current) => ({
                ...current,
                recommendations: change(current.recommendations),
              }));
            }}
            value={values.recommendations}
          />
          <FieldError error={errors.recommendations} field="recommendations" />
        </div>
      ) : null}

      {needsEdit ? (
        <p role="status" className="text-sm text-[var(--color-muted)]">
          Edit the suggested subject or email text before saving.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-[var(--space-2)]">
        <Button
          className={primaryButton}
          disabled={submitting || drafting || unchanged || needsEdit}
          type="submit"
        >
          {submitting ? "Saving …" : editing ? "Save changes" : "Save draft"}
        </Button>
        {editing ? (
          <Button
            className={secondaryButton}
            disabled={submitting || drafting || unchanged}
            onClick={() => {
              setValues(saved);
              setErrors({});
              setAppliedSuggestion(null);
            }}
            type="button"
          >
            Discard changes
          </Button>
        ) : (
          <Button
            className={secondaryButton}
            onClick={() => router.push("/marketing/campaigns")}
            type="button"
          >
            Cancel
          </Button>
        )}
      </div>
      {editing ? null : (
        <p className="text-sm text-[var(--color-muted)]">{texts.sendLater}</p>
      )}
    </form>
  );
}

function FieldError({
  field,
  error,
}: {
  field: keyof FieldErrors;
  error?: string;
}) {
  return (
    <p
      aria-live="polite"
      className="text-sm text-[var(--color-error)]"
      id={`${fieldId(field)}-error`}
    >
      {error ? (
        <>
          <span className="sr-only">Error: </span>
          {error}
        </>
      ) : null}
    </p>
  );
}

type TextFieldProps = {
  field: FieldName;
  label: string;
  hint: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
};

function TextField({
  field,
  label,
  hint,
  value,
  error,
  onChange,
}: TextFieldProps) {
  const id = fieldId(field);
  return (
    <div className="flex flex-col gap-[var(--space-1)]">
      <Label
        className="text-[length:var(--font-size-body)] font-medium"
        htmlFor={id}
      >
        {label}
      </Label>
      <p className="text-sm text-[var(--color-muted)]" id={`${id}-hint`}>
        {hint}
      </p>
      <Input
        aria-describedby={[`${id}-hint`, error ? `${id}-error` : null]
          .filter(Boolean)
          .join(" ")}
        aria-invalid={error ? true : undefined}
        className={inputBox}
        id={id}
        name={field}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      />
      <FieldError error={error} field={field} />
    </div>
  );
}
