# UI runs: results against the frozen tests

All runs are scored by the same tests in `e2e/` (frozen 11 Nov 2026; check with
`cd e2e && sha256sum -c FROZEN.sha256`). Spec: `docs/ui-spec.md`.

| Run | What built the pages                                                                                      | Passed   | Log                      |
| --- | --------------------------------------------------------------------------------------------------------- | -------- | ------------------------ |
| 0   | Existing pages, built from ticket MAR-16 (no UI spec). Bonus data point, not part of the A/B/C comparison | 5 of 23  | `run-0-ticket-pages.log` |
| A   | Agent, one sentence, same project copy with the UI removed (no spec, DESIGN.md, tokens.css or tests)      | 3 of 23  | `run-a-one-sentence.log` |
| B   | Agent, same copy + `ui-spec.md` + `DESIGN.md` + `tokens.css`                                              | 21 of 23 | `run-b-spec.log`         |
| C   | Agent, same copy + Version 3 of the spec (after Run B)                                                    | 23 of 23 | `run-c-spec-v3.log`      |

## Run 0: ticket-built pages

Passed: AC-10 (filter Inactive), AC-12 (cancel, focus back), AC-15 (not logged in), AC-16 (confirm),
AC-19 (link without token).

Failed because the page differs from the spec, not because a feature is missing:

| AC        | Spec says                                                | Page shows                                                                     |
| --------- | -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| AC-1 to 7 | heading "New discount code"                              | "New code"                                                                     |
| AC-8      | "No discount codes yet."                                 | "No discount codes yet"                                                        |
| AC-9      | "Loading discount codes …"                               | "Loading codes"                                                                |
| AC-11     | "Code X was deactivated."                                | "X deactivated"                                                                |
| AC-13     | "The marketing service is not available. …", "Try again" | the API's raw text ("Internal error.", "Could not reach the server."), "Retry" |
| AC-14     | "You do not have permission to manage discount codes."   | "You do not have access"                                                       |
| AC-17, 18 | link "Continue shopping" to the Storefront               | no link                                                                        |
| AC-20     | label "Discount amount" for a fixed amount               | "Amount (EUR)"                                                                 |

Not in the spec but on the page: a search box, an Edit action, a "Campaign ID" field, a "Limits"
column, date and time instead of date.

Observation: the ticket had acceptance criteria for behaviour, so the features are mostly there.
What the ticket did not fix is the wording, the states' texts and the handover, and that is where
almost every failure is.

## Run A: one sentence

Prompt (the whole task): _"Build the back-office pages where marketing managers create discount
codes and deactivate them, and the page newsletter subscribers see after opening their confirmation
link. The API runs at http://localhost:3000/api/v1/marketing."_ Plus operational lines only: work in
the copy `marketing-run-a`, the server is already running, do not commit. Tool: Claude Code
(general-purpose subagent), 51 tool calls, about 10 minutes. `pnpm check` passed (343 unit tests).

Setup: a git worktree of the project with our discount-code and newsletter-result pages removed.
The project's other files stay, including `docs/TICKETS.md` (ticket MAR-16) and the admin layout
with its navigation. Runs B and C start from the same copy; only the spec files differ.

Caveat: by mistake the dev server on :3000 still served the main folder while the agent worked,
so it could not see its own pages in a browser. It noticed and said so; it checked with unit tests
only. Scored afterwards with the server running from the Run A copy. Screenshots: `e2e/screenshots/run-a/`.

Passed: AC-8 (empty list), AC-10 (filter Inactive), AC-15 (not logged in).

| AC            | Spec says                                                                       | Run A page shows                                                                                        |
| ------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| AC-1 to 7, 20 | Type options "Percent" / "Fixed amount" / "Free shipping", label "Discount (%)" | type options "Percent off" / "Amount off" / …, label differs, so the form cannot be filled as specified |
| AC-9          | "Loading discount codes …"                                                      | "Loading codes…"                                                                                        |
| AC-11         | "Code X was deactivated."                                                       | "X is now inactive."                                                                                    |
| AC-12         | the dialog's "Cancel" button                                                    | the button says "Keep active"                                                                           |
| AC-13         | "The marketing service is not available. Please try again later."               | "The codes could not be loaded. Internal error." (API text), "Try again"                                |
| AC-14         | "You do not have permission to manage discount codes."                          | "You do not have access" (layout's 403 page)                                                            |
| AC-16, 18, 19 | headings "Subscription confirmed" / "This link does not work"                   | "You're subscribed" (with "Subscription confirmed" as a small line above), other wording                |
| AC-17         | link "Continue shopping" to the Storefront                                      | no link; "You can close this page now."                                                                 |

What the agent **took** from the project: the API contract (endpoints, error codes, fields), the
admin layout and its login check, ticket MAR-16, the result-page outcomes from MAR-14.

What it **invented**: an Edit page `/admin/codes/{id}` with `PATCH` (out of scope in our spec, but
in MAR-16), a Campaign ID field, a Limits column, date and time instead of date, explanation lines
("Codes are never deleted …"), its own wording for every message.

What is **missing**: the Storefront handover link, a friendly service-down text (it shows the
API's raw message), our exact type options and labels.

Off-spec API calls: `GET /discounts/codes/{id}` and `PATCH /discounts/codes/{id}` (edit page). Both
are in the contract, but not in the spec's API mapping. No database access from the pages.

Observation: without the spec the agent builds a good-looking, working back office, close to the
ticket-built Run 0 (3 vs 5 passed). The failures are almost all wording, labels, states' texts and
the handover, exactly what only a UI spec fixes.

## Run B: same sentence plus the spec

Prompt: Run A's sentence plus _"Follow docs/ui-spec.md, docs/DESIGN.md and docs/tokens.css."_,
same operational lines, plus "report anything in the spec you found unclear or had to decide".
Same tool, 51 tool calls, about 11 minutes, `pnpm check` passed (386 unit tests). This time the
dev server ran from the Run B copy. Screenshots: `e2e/screenshots/run-b/`.

Passed 21 of 23: every criterion except AC-11 (deactivate) and AC-12 (cancel the dialog).

Why AC-11 and AC-12 fail, and why the screenshots look unstyled (one cause):
the agent styled the pages with a CSS module (`back-office.module.css`). The project's
`next.config.ts` sends every `*.css` file through Tailwind with `as: "*.css"`, which turns
the module into a plain stylesheet, so every `styles.x` class name is empty. The pages render
with no styling at all, and the dialog loses its `z-index`, so a layer of the dialog library
lies over it and catches the click on "Deactivate" and "Cancel". The agent only ran jsdom
unit tests and curl, which cannot see either problem; it never looked at a page in a browser.

What it **took** from the spec: every text (headings, messages, errors, loading, empty, no
permission, service down), the field labels and type options, the "Show" filter, the dialog
texts, the Storefront link, focus rules, the "not in contract, not on page" rule (only the
operations in section 4; the edit route is a placeholder that calls nothing), the tokens.

What it **decided itself** (its own list, shortened):

1. AC-14: viewers are stopped by the shared admin layout before the page loads, so it changed
   the shared "no access" text, which now shows on every back-office page.
2. "Service down" on the result page cannot happen: the confirm endpoint answers a raw 500
   instead of redirecting with an outcome.
3. Storefront address from `NEXT_PUBLIC_STOREFRONT_URL`, default `http://localhost:3001/`.
4. Dates: "Valid to" may equal "Valid from"; sent as 00:00:00Z and 23:59:59Z.
5. Currency must be typed as 3 capitals; the code is sent in upper case.
6. Success message after create passed in `?created=CODE`.
7. With filter "Active", a deactivated row stays (as Inactive) until reload.
8. A visible "Error: " prefix on errors; API field errors shown as sent (technical texts).
9. Row buttons named "Deactivate WELCOME10" for screen readers.
10. Changed the navigation entry to "Discount codes" and the login page text for an ended session.

Off-spec API calls: none. `GET /me` is in the spec's API mapping and in the contract.

Observation: with the spec, the score went from 3 to 21 of 23. The two failures are not about
the spec's content but about the project: the spec did not say how pages are styled in this
project, and nothing told the agent to look at its pages in a browser.

## Changes to the spec for Run C (fix the spec, not the page)

- DESIGN.md: style with Tailwind utility classes that use the tokens (`bg-[var(--color-primary)]`),
  no CSS modules (the project's Tailwind rule breaks them); use the project's `@/components/ui`
  dialog.
- ui-spec.md: "Done" means every screen and state was opened and clicked in a real browser,
  not only unit tests.
- ui-spec.md: error texts show without a prefix; API field errors are mapped to the spec's texts.
- ui-spec.md: decide the agent's open points 1 (no-permission text only on code pages), 4 (dates),
  5 (currency) and 7 (row after deactivation under "Active").
- ui-spec.md: note that "service down" on the result page needs a contract change (out of scope now).

Spec versions: Run B used `ui-spec-v2-used-in-run-b.md` and `DESIGN-v2-used-in-run-b.md` (copies in this folder);
Run C uses Version 3 (`docs/ui-spec.md`, `docs/DESIGN.md`).

## Run C: same prompt, Version 3 of the spec

Prompt: exactly Run B's, plus two operational lines (how to use the mock login; it may install
Playwright in a scratch folder to look at its pages, then delete it). Same tool, 67 tool calls,
about 16 minutes, `pnpm check` passed (337 unit tests). Server ran from the Run C copy.
Screenshots: `e2e/screenshots/run-c/`.

Passed **23 of 23**. The pages are styled with the tokens, and the dialog works with the mouse.

What changed against Run B, and why:

- Styling with Tailwind and the tokens through the project's `src/components/ui` components
  (DESIGN.md "Using it in this project"), so the pages are styled and the dialog is clickable.
- It checked every screen and state in a real browser (headless Chromium) before reporting,
  because "done" now says so. It lists what it clicked: access, list, filter, loading, empty,
  error, dialog, form errors, duplicate code, keyboard only, newsletter links, phone width.
- No visible "Error:" prefix; API field errors show our texts.
- The permission text only on the code pages; other back-office pages keep theirs.

Still decided by the agent (candidates for Version 4):

1. Decimal comma accepted (`20,5`).
2. API errors for fields without a spec text (`validFrom`, `campaignId`) go only to the message box.
3. Hint texts under the fields are its own wording.
4. The success message travels from S2 to S1 in the tab's session storage.
5. An expired session cookie still goes to `/login` without a return address (existing check).

Things to review before moving the pages into the main repo:

- It deleted the edit route `/admin/codes/[id]` and removed its references from the existing
  `admin-gate.test.ts`. That follows our spec (editing is out of scope), but MODULE.md still lists
  the edit page and ticket MAR-16 asks for editing: the team decides, and MODULE.md is updated.
- The back-office navigation (existing layout) stays green, while the tokens' primary is blue.

## Summary

| Run | Input                     | Passed  | Main lesson                                                                                            |
| --- | ------------------------- | ------- | ------------------------------------------------------------------------------------------------------ |
| 0   | ticket MAR-16             | 5 / 23  | tickets fix behaviour, not wording, states or the handover                                             |
| A   | one sentence              | 3 / 23  | a working, good-looking page, but every text and the handover invented                                 |
| B   | spec v2 + DESIGN + tokens | 21 / 23 | the spec fixes texts, states, API use; it missed how to style in this project and "check in a browser" |
| C   | spec v3                   | 23 / 23 | fixing the spec, not the page, closed the last gaps                                                    |

Code of each run: `run-a-pages.patch`, `run-b-pages.patch`, `run-c-pages.patch` (diffs against the project copy
with the UI removed), so the runs stay reviewable after the worktrees are deleted. Run C is what is in `src/` now.
