# UI spec: Marketing module

Version 2 (after review by CRM, see section 11). Data source: `contracts/marketing.yaml` only.
Design: `docs/DESIGN.md` and `docs/tokens.css`. How the pages are built is not part of this spec.

## 1. Purpose and users

Marketing managers create discount codes for the shop and switch them off when a promotion
ends. They work in the Marketing back office and must be logged in with the role
`marketing_manager`. Guests and customers who signed up for the newsletter in the Storefront
confirm their subscription with a link from the confirmation email. They need no login.

## 2. User journeys

**J1: Create a discount code** (marketing manager)

1. Opens "Discount codes" and selects "New code".
2. Enters the code, the type and the value, and optionally dates and limits.
3. Selects "Create code".
4. Returns to the list, sees a success message and the new code at the top, marked "Active".

Variant: the code already exists → sees an error at the code field → changes the code → creates it.

**J2: Find and deactivate a code** (marketing manager)

1. Opens "Discount codes" and sees all codes, newest first.
2. Optionally narrows the list with "Show: Active" or "Show: Inactive".
3. Selects "Deactivate" in the row of a code.
4. Confirms in a dialog.
5. Sees the row marked "Inactive" and a success message.

**J3: Confirm the newsletter subscription** (guest or customer)

1. Has subscribed in the Storefront and received a confirmation email. Marketing sends this email
   (it is stored in the Marketing Outbox); CRM does not send newsletter emails.
2. Opens the confirm link in the email.
3. Sees "Subscription confirmed".
4. Selects "Continue shopping" and is back in the Storefront.

Variant: opens the same link a second time → sees "This link does not work" → can still go back to the shop.

## 3. Screens and content

### S1: Discount code list (`/admin/codes`), main screen

- Heading "Discount codes".
- Button "New code" (leads to S2).
- Filter "Show" with the options "All codes" (default), "Active", "Inactive".
- Message box for success and error messages, above the table.
- Table, one row per code, newest first, with these columns:

| Column     | Content                                                                               |
| ---------- | ------------------------------------------------------------------------------------- |
| Code       | the code, e.g. `WELCOME10`                                                            |
| Discount   | percent: `10 %`; fixed: `5.00 EUR` (value + currency); free shipping: `Free shipping` |
| Min. order | `20.00 EUR`, or `None`                                                                |
| Valid from | date `YYYY-MM-DD` (UTC)                                                               |
| Valid to   | date `YYYY-MM-DD` (UTC), or `No end date`                                             |
| Max uses   | number, or `Unlimited`                                                                |
| Status     | status badge with the text `Active` or `Inactive`                                     |
| Action     | button "Deactivate" for active codes; nothing for inactive codes                      |

### S2: New discount code (`/admin/codes/new`)

- Heading "New discount code".
- Fields, each with a visible label:

| Label                 | Input                                                                                                     | Required                         |
| --------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Code                  | text, e.g. `SUMMER25`; saved in upper case                                                                | yes                              |
| Type                  | choice: "Percent", "Fixed amount", "Free shipping"                                                        | yes, default "Percent"           |
| Discount              | number; label "Discount (%)" for percent, "Discount amount" for fixed amount; not shown for free shipping | yes for percent and fixed amount |
| Currency              | text, 3 letters                                                                                           | yes, default `EUR`               |
| Valid from            | date                                                                                                      | no, empty means "from now"       |
| Valid to              | date, the last day the code works                                                                         | no, empty means "no end date"    |
| Max uses              | whole number                                                                                              | no, empty means "unlimited"      |
| Max uses per customer | whole number                                                                                              | no, empty means "unlimited"      |
| Minimum order total   | amount                                                                                                    | no, empty means "none"           |

- Buttons "Create code" (primary) and "Cancel" (secondary, back to S1 without saving).

### D1: Deactivate dialog (over S1)

- Title "Deactivate WELCOME10?" (with the code of the row).
- Text "Customers can no longer use this code. This cannot be undone."
- Buttons "Deactivate" (primary) and "Cancel" (secondary).

### S3: Newsletter result (`/newsletter/result?outcome=…`), public

- No back-office navigation, no login.
- Heading and text depending on the outcome (see 6.3).
- Link "Continue shopping" to the Storefront home page.

## 4. API mapping

Every element below is fed by exactly this operation. A field that is not in the contract is not on the page.
The pages call these operations from the browser, under `/api/v1/marketing`, and never read the database.

| Screen    | Element                      | Operation                                            | Fields                                                                                                                                   |
| --------- | ---------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| S1        | table                        | `GET /discounts/codes`                               | `code`, `type`, `value`, `currency`, `minOrderTotal`, `validFrom`, `validTo`, `maxUses`, `active`, `id` (not shown, used for the action) |
| S1        | filter "Active" / "Inactive" | `GET /discounts/codes?active=true` / `?active=false` | same                                                                                                                                     |
| D1        | "Deactivate"                 | `POST /discounts/codes/{id}/deactivate`              | response `active: false`                                                                                                                 |
| S2        | "Create code"                | `POST /discounts/codes`                              | `code`, `type`, `value`, `currency`, `validFrom`, `validTo`, `maxUses`, `maxUsesPerCustomer`, `minOrderTotal`                            |
| S2        | "Valid to"                   | same                                                 | `validTo` is the end of the chosen day, 23:59:59 UTC                                                                                     |
| all S1/S2 | logged-in check              | `GET /me` (Marketing's own, checks the common login) | `name`, `roles`                                                                                                                          |
| S3        | confirm link in the email    | `GET /newsletter/confirm?token=…`                    | redirect to S3 with `outcome`                                                                                                            |
| S3        | heading and text             | query parameter `outcome`                            | `confirmed`, `unsubscribed`, `invalid`                                                                                                   |

Not used by these pages: `GET /discounts/codes/{id}`, `PATCH /discounts/codes/{id}`, `campaignId`,
`maxUsesPerCustomer` in the table, and any count of how often a code was used (the contract has no
such field).

## 5. States

### S1: Discount code list

| State         | What the user sees                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| Empty         | Text "No discount codes yet." and the button "New code". With a filter: "No codes match this filter."  |
| Loading       | Text "Loading discount codes …" in place of the table; the filter stays usable                         |
| Error         | Message box "The marketing service is not available. Please try again later." and a button "Try again" |
| Success       | The table                                                                                              |
| No permission | Message box "You do not have permission to manage discount codes." No table, no "New code"             |
| Not logged in | Goes to the login page; after login back to S1                                                         |

### S2: New discount code

| State                         | What the user sees                                                                              |
| ----------------------------- | ----------------------------------------------------------------------------------------------- |
| Empty                         | The form with the defaults (Type "Percent", Currency `EUR`)                                     |
| Loading                       | Button "Create code" disabled with the text "Creating …"; inputs keep their values              |
| Error                         | Error text under the field concerned, or in the message box (see 6.2); inputs keep their values |
| Success                       | Back to S1 with the message "Code SUMMER25 was created." and the code at the top                |
| No permission / not logged in | as S1                                                                                           |

### D1: Deactivate dialog

| State   | What the user sees                                                                                     |
| ------- | ------------------------------------------------------------------------------------------------------ |
| Loading | Button "Deactivate" disabled with the text "Deactivating …"                                            |
| Error   | Dialog stays open with the error text (see 6.2)                                                        |
| Success | Dialog closes; row shows "Inactive", no "Deactivate" button; message "Code WELCOME10 was deactivated." |

### S3: Newsletter result

| State        | What the user sees                                                                          |
| ------------ | ------------------------------------------------------------------------------------------- |
| Success      | outcome `confirmed` (6.3)                                                                   |
| Error        | outcome `invalid`, also for a missing or unknown outcome (6.3)                              |
| Empty        | not applicable: the page always has an outcome; without one it shows `invalid`              |
| Loading      | not applicable: the browser follows the redirect; no own loading state                      |
| Service down | Heading "The newsletter service is not available", text "Please open the link again later." |

## 6. Validation and error texts

### 6.1 Checked in the form before sending (no request is sent)

| Field                           | Rule                                               | Message                                                    |
| ------------------------------- | -------------------------------------------------- | ---------------------------------------------------------- |
| Code                            | required                                           | "Enter a code."                                            |
| Code                            | 3 to 32 characters, only letters, digits, `-`, `_` | "Use 3 to 32 letters, digits, - or _."                     |
| Discount (percent)              | number above 0 and at most 100, at most 2 decimals | "Enter a percentage between 0.01 and 100."                 |
| Discount (fixed)                | number above 0, at most 2 decimals                 | "Enter an amount greater than 0, with at most 2 decimals." |
| Currency                        | 3 capital letters                                  | "Enter a 3-letter currency code, such as EUR."             |
| Valid to                        | after Valid from                                   | "The end date must be after the start date."               |
| Max uses, Max uses per customer | whole number of 1 or more                          | "Enter a whole number of 1 or more."                       |
| Max uses per customer           | not higher than Max uses                           | "Uses per customer cannot be higher than total uses."      |
| Minimum order total             | 0 or more, at most 2 decimals                      | "Enter an amount of 0 or more, with at most 2 decimals."   |

On "Create code" with errors: every error is shown under its field and the focus moves to the first field with an error.

### 6.2 Answers from the API

| Answer                                 | Where                               | Message                                                           |
| -------------------------------------- | ----------------------------------- | ----------------------------------------------------------------- |
| `409 code_already_exists`              | under "Code"                        | "This code already exists. Choose a different code."              |
| `400 invalid_input` with `fieldErrors` | under each named field; message box | field: the API message; box: "Please check the marked fields."    |
| `401`                                  | login page                          | "Your session has ended. Please log in again."                    |
| `403 forbidden`                        | message box                         | "You do not have permission to manage discount codes."            |
| `404 code_not_found` (deactivate)      | dialog                              | "This code no longer exists. Please reload the list."             |
| no answer, `500`, or unreadable answer | message box / dialog                | "The marketing service is not available. Please try again later." |

### 6.3 Newsletter result texts

| Outcome        | Heading                   | Text                                                                                                     |
| -------------- | ------------------------- | -------------------------------------------------------------------------------------------------------- |
| `confirmed`    | "Subscription confirmed"  | "Thank you. You will now receive our newsletter."                                                        |
| `unsubscribed` | "You are unsubscribed"    | "You will not receive our newsletter any more. You can subscribe again at any time."                     |
| `invalid`      | "This link does not work" | "It may have been used already or it is not complete. If you want our newsletter, please sign up again." |

## 7. Accessibility

- Every journey works with the keyboard only: Tab moves through all controls in reading order,
  Enter submits the form, Escape closes the dialog. The focus is always visible.
- Every input has a visible label connected to it; hints and errors are connected to their input.
- Errors are never shown by colour alone: each one has text, starting with "Error:" for screen readers,
  and messages appear in a live region so screen readers announce them.
- The status badge shows the words "Active" or "Inactive", not just a colour.
- The dialog takes the focus when it opens, keeps it inside, and puts it on "Cancel" first.
  After "Cancel" the focus returns to the row's "Deactivate" button; after a deactivation it moves
  to the message box.
- After "Create code" fails, the focus moves to the first field with an error.
- The table has column headers.

## 8. Navigation

- Back-office navigation entry "Discount codes" leads to S1.
- Not logged in → common login page → back to the requested page. A user who is logged in once in
  any module does not log in again here. Until Admin & Identity's login is ready we use the mock login.
- S1 → "New code" → S2 → "Create code" or "Cancel" → S1.
- S3 → "Continue shopping" → Storefront home page (address agreed with Storefront). This is the handover
  to the neighbouring module.
- Into our module: the Storefront newsletter form calls `POST /newsletter/subscribe`; the confirmation
  email leads to `GET /newsletter/confirm` and then S3.

## 9. Acceptance criteria

Test data is created through the API before each test. "Logged in" means logged in with the mock login
as `marketing_manager` unless stated otherwise.

**J1: Create a discount code**

- **AC-1** Given I am logged in, when I create the code `SUMMER25` with type "Percent" and discount `25`,
  then I am on the list, I see "Code SUMMER25 was created." and the first row shows `SUMMER25`, `25 %` and `Active`.
- **AC-2** Given the code `WELCOME10` exists, when I create `WELCOME10` again, then I see
  "This code already exists. Choose a different code." under "Code", I am still on the form, and "Code"
  still contains `WELCOME10`.
- **AC-3** Given the form is open, when I select "Create code" with an empty "Code", then I see
  "Enter a code." and no request is sent to `POST /discounts/codes`.
- **AC-4** Given the form is open, when I enter type "Percent" and discount `150` and select "Create code",
  then I see "Enter a percentage between 0.01 and 100." and no request is sent.
- **AC-5** Given the form is open, when "Valid to" is before "Valid from" and I select "Create code",
  then I see "The end date must be after the start date." and no request is sent.
- **AC-6** Given the form is open, when I select type "Free shipping", then the "Discount" field is not shown.
- **AC-7** Given the API answers slowly, when I create a valid code, then the button reads "Creating …"
  and is disabled until the list appears.

**J2: Find and deactivate a code**

- **AC-8** Given the API returns no codes, when I open "Discount codes", then I see "No discount codes yet." and the button "New code".
- **AC-9** Given the API answers slowly, when I open "Discount codes", then I see "Loading discount codes …"
  until the table appears.
- **AC-10** Given the active code `WELCOME10` and the inactive code `OLD5` exist, when I choose "Show: Inactive",
  then the table shows `OLD5` and not `WELCOME10`.
- **AC-11** Given the active code `WELCOME10` exists, when I select "Deactivate" in its row and confirm,
  then the row shows `Inactive`, it has no "Deactivate" button, and I see "Code WELCOME10 was deactivated."
- **AC-12** Given the active code `WELCOME10` exists, when I select "Deactivate" and then "Cancel",
  then the dialog closes, the row still shows `Active`, and the focus is on that row's "Deactivate" button.
- **AC-13** Given the API answers with an error or not at all, when I open "Discount codes", then I see
  "The marketing service is not available. Please try again later." and a button "Try again".
- **AC-14** Given I am logged in as `viewer`, when I open "Discount codes", then I see
  "You do not have permission to manage discount codes." and no table.
- **AC-15** Given I am not logged in, when I open "Discount codes", then I am on the login page.

**J3: Confirm the newsletter subscription**

- **AC-16** Given `anna@example.com` has subscribed and is pending, when I open the confirm link from her
  confirmation email, then I see "Subscription confirmed".
- **AC-17** Given the Storefront address is `http://localhost:3001/`, when I see any newsletter result,
  then the link "Continue shopping" leads to `http://localhost:3001/` in the same tab.
- **AC-18** Given the confirm link was used once, when I open it again, then I see "This link does not work"
  and the link "Continue shopping".
- **AC-19** Given a confirm link without a token, when I open it, then I see "This link does not work".

**All journeys**

- **AC-20** Given only the keyboard is used, when I create a code, deactivate it and confirm a subscription,
  then every step is reachable with Tab and operated with Enter, Escape or the arrow keys (to change "Type"),
  and "Continue shopping" is followed with Enter.

## 10. Out of scope

- Editing a code after creating it, and deleting codes (codes are never deleted).
- Reactivating a deactivated code (the contract has no operation for it).
- Linking a code to a campaign: there is no operation to list campaigns yet, and a raw ID field is not usable.
- Showing how often a code has been used: the contract has no such field.
- Campaigns, subscribers, reports and KPI pages; the KPI dashboard belongs to Admin & Identity.
- The newsletter sign-up form: it belongs to the Storefront.
- Searching, sorting by column, paging and exporting the code list.
- Our own login screen design: the login is common to all modules (Admin & Identity); we use the mock
  login until theirs is ready.

## 11. Review and changes

Version 2, after the review by CRM (11 Nov 2026).

Feedback from CRM:

1. Login: Admin & Identity's contract has no `GET /me`; login is `POST /auth/login` with a JWT that each
   module verifies itself (`GET /.well-known/jwks.json`). CRM proposes that all modules keep the token in
   the same cookie `erp_access_token`, so a user logs in only once.
2. The spec did not say who sends the confirmation email. CRM sends only order and shipping confirmations
   and ticket replies.

What we changed:

- J3 now says that Marketing sends the confirmation email (feedback 2).
- Navigation now describes one common login for all modules; the mock stays until Admin & Identity's
  login is ready. Our `GET /me` stays, because it is Marketing's own operation; behind it we will verify
  the common token (feedback 1). The cookie name is waiting for confirmation in the admin channel.

Found while reviewing CRM's spec (their spec had these, ours did not):

- No criterion tested the loading state: added AC-7 and AC-9.
- The focus after closing the dialog was not testable: added it to AC-12 and to Accessibility.
- The handover criterion named no address: AC-17 now gives the exact link target.
