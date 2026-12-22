# Record: Marketing UI built by an agent from a spec

Session 6, Marketing team. Tool used throughout: **Claude Code** (one fresh sub-agent per run, same
prompt each time). Data source: our session 5 API (`contracts/marketing.yaml`), running for real, no mock.
Journeys: J1 create a discount code, J2 find and deactivate a code, J3 confirm the newsletter
subscription (handover to the Storefront). Scored by 23 browser tests written from the acceptance
criteria before any build and frozen (`e2e/FROZEN.sha256`). Details: `docs/ui-runs/README.md`.

| Run | Input                                                        | Tests passed |
| --- | ------------------------------------------------------------ | ------------ |
| 0   | Existing pages built from ticket MAR-16 (no UI spec)         | 5 / 23       |
| A   | One sentence                                                 | 3 / 23       |
| B   | Same sentence + `ui-spec.md` v2 + `DESIGN.md` + `tokens.css` | 21 / 23      |
| C   | Same, spec v3 (fixed after Run B)                            | **23 / 23**  |

**What the agent took from the spec (Run B and C):** every heading, label and message word for word;
all states (empty, loading, error, no permission, not logged in); the type options and the
"Discount (%)" / "Discount amount" label switch; the dialog texts and focus rules; the "Show" filter;
the "Continue shopping" link to `http://localhost:3001/`; "not in contract, not on page": the API log
of the demo (`docs/demo/api-log.md`) shows only the operations in the spec's API mapping.

**What it invented:** without the spec (Run A) everything visible: "Percent off", "X is now
inactive.", "Keep active", a raw "Internal error." as the error text, an edit page, a Campaign ID field, a Limits
column, no handover link. With the spec, only small things the spec left open: hint texts under the
fields, a decimal comma, a visible "Error:" prefix (Run B), where the success message is kept.

**What was missing:** Run A: the handover, friendly error texts, the exact labels (18 of 20 criteria
failed). Run B: styling and a working dialog. The agent used CSS modules, which this project's
Tailwind setup silently breaks, and it only ran unit tests, so it never saw the unstyled pages or the
layer covering the dialog buttons.

**What we changed in the spec (v2 → v3), not in the page:**

1. `DESIGN.md`: how to style in this project (Tailwind with the tokens, no CSS modules, use the
   project's dialog component).
2. "Done" means every screen and state was opened and clicked in a real browser.
3. "Error:" prefix for screen readers only; API field errors shown with our texts.
4. Settled what the agent had to guess: permission text only on code pages, same-day end date,
   currency in small letters, deactivated row stays until reload, the Storefront address setting.

Result: 21 → 23 of 23. The agent checked every state in a browser before reporting.

**Review by CRM** (spec section 11): no `GET /me` at Admin & Identity (JWT, JWKS) and a proposed
common cookie `erp_access_token`; who sends the confirmation email (Marketing). We also took three
gaps from their spec: loading criteria, focus after the dialog, an exact handover address.

**Our observation:** the spec decides the wording, states and handover; the ticket and the one
sentence produce working pages that fail almost every acceptance criterion on exactly those points.
And a spec must say how "done" is checked: unit tests passed in every run, including the broken one.

**After the runs, same rule:** Version 4 added the subscriber list and the embeddable signup form
(AC-21 to AC-32, tests red first). Version 5 came from embedding the form in the Storefront: a white
box in their card, so the spec asks for a transparent background (AC-33). Version 6 came from more
data: pages of 20 and a fixed navigation, so "Log out" stays in view (AC-35 to AC-39). 43 of 43 tests pass.

**Integration:** common login with Admin & Identity works: log in once in their shell, their
"Marketing" entry opens our pages, their cookie `erp_access_token` carries the login (RS256 JWT,
role `marketing_manager`). The Storefront embeds our form; "Continue shopping" leads back.

**Open:** one shared frontend app (we run our own on :3000, joined by navigation and the shared
login); the newsletter "service down" state needs a contract change.
