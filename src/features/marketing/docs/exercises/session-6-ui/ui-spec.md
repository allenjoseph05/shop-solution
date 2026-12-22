# UI spec: Marketing module

Version 6 (after review by CRM, the agent builds, ticket MAR-18, the Storefront embed test and pagination, see section 11). Data source:
`contracts/marketing.yaml` only. Design: `docs/DESIGN.md` and `docs/tokens.css`, including its
section "Using it in this project". How the pages are built otherwise is not part of this spec.

Done means: every screen and state below has been opened and clicked in a real browser against the
running app, and every acceptance criterion in section 9 holds there, not only in unit tests.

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

**J4: Find subscribers and export them** (marketing manager)

1. Opens "Subscribers" and sees all subscribers, newest first.
2. Narrows the list with "Status" and/or types part of an email address into "Search" and selects "Search".
3. Selects "Export CSV" and gets a file with exactly the subscribers of the current filter and search.

**J5: Sign up for the newsletter** (guest, on a shop page)

1. Sees the newsletter form, embedded in a Storefront page (or on our demo page).
2. Enters an email address and selects "Subscribe".
3. Sees "Please check your inbox", gets the confirmation email and continues with J3.

Variant: enters an address that is not valid → sees an error at the field → corrects it → subscribes.

## 3. Screens and content

### S1: Discount code list (`/admin/codes`), main screen

- Heading "Discount codes".
- Button "New code" (leads to S2).
- Filter "Show" with the options "All codes" (default), "Active", "Inactive".
- Message box for success and error messages, above the table.
- Table, one row per code, newest first, 20 rows per page (see "Pages" below), with these columns:

| Column     | Content                                                                               |
| ---------- | ------------------------------------------------------------------------------------- |
| Code       | the code, e.g. `WELCOME10`                                                            |
| Discount   | percent: `10 %`; fixed: `5.00 EUR` (value + currency); free shipping: `Free shipping` |
| Min. order | `20.00 EUR`, or `None`                                                                |
| Valid from | date `YYYY-MM-DD` (UTC)                                                               |
| Valid to   | date `YYYY-MM-DD` (UTC), or `No end date`                                             |
| Max uses   | number, or `Unlimited`                                                                |
| Scope      | `Whole cart`, or `Scope: N products, M categories` (MAR-21); the IDs as a tooltip     |
| Status     | status badge with the text `Active` or `Inactive`                                     |
| Action     | button "Deactivate" for active codes; nothing for inactive codes                      |

### Pages (S1 and S4)

- Each list shows 20 rows per page. Below the table: button "Previous", the text "Page {n}", button
  "Next", inside a navigation region named "Pages".
- "Previous" is not shown on page 1; "Next" is not shown when no further rows exist. When everything
  fits on page 1, the whole control is hidden.
- Changing the filter, the status or the search goes back to page 1. A deactivation keeps the page.
- "Export CSV" always exports all matches, not only the page shown.

### Back-office layout (all `/admin` pages)

- The left navigation stays in place while the page scrolls: "Log out" is always visible at its
  bottom on screens 768 px and wider, without scrolling.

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
| Limit to product IDs  | comma-separated IDs, trimmed, duplicates removed (MAR-21)                                                 | no; both empty = whole cart      |
| Limit to category IDs | comma-separated IDs, as above (MAR-21)                                                                    | no                               |

- Buttons "Create code" (primary) and "Cancel" (secondary, back to S1 without saving).

### D1: Deactivate dialog (over S1)

- Title "Deactivate WELCOME10?" (with the code of the row).
- Text "Customers can no longer use this code. This cannot be undone."
- Buttons "Deactivate" (primary) and "Cancel" (secondary).

### S3: Newsletter result (`/newsletter/result?outcome=…`), public

- No back-office navigation, no login.
- Heading and text depending on the outcome (see 6.3).
- Link "Continue shopping" to the Storefront home page.

### S4: Subscribers (`/admin/subscribers`)

- Heading "Subscribers".
- Search form: field "Search" (text, hint "Part of an email address or a customer ID") and button "Search".
- Filter "Status" with the options "All statuses" (default), "Pending", "Subscribed", "Unsubscribed".
  Changing it reloads the list at once; the search text is kept.
- Link "Export CSV": downloads the subscribers of the current status and search.
- Message box, above the table.
- Table, one row per subscriber, newest first, at most 100 rows:

| Column    | Content                                                              |
| --------- | -------------------------------------------------------------------- |
| Email     | the email address                                                    |
| Customer  | the customer ID, e.g. `c-42`, or `Guest`                             |
| Status    | status badge with the text `Pending`, `Subscribed` or `Unsubscribed` |
| Signed up | date `YYYY-MM-DD` (UTC)                                              |
| Confirmed | date `YYYY-MM-DD` (UTC), or `Not yet`                                |

- 20 rows per page with "Previous" and "Next" (see "Pages" above). The export always contains all matches.

### S5: Newsletter signup form (`/newsletter/signup`), public, embeddable

- Made to be shown inside another page with an `<iframe>`: no navigation, no login, fits a width
  of 320 to 600 px, transparent background, so the card of the page that embeds it shows through.
- Heading "Get our newsletter", text "Offers and news, about once a month. You can unsubscribe at any time."
- Field "Email address" (email input) and button "Subscribe".
- After success the form is replaced by the success text (6.4).

### S6: Newsletter form demo (`/newsletter/demo`), public

- Heading "Newsletter form for the shop".
- S5 embedded in an `<iframe>` titled "Newsletter signup", as a Storefront page would show it.
- Heading "Paste this into a shop page" and the HTML snippet in a code block:
  `<iframe src="{our address}/newsletter/signup" title="Newsletter signup" width="100%" height="260" style="border:0"></iframe>`,
  where `{our address}` is `APP_BASE_URL` (default `http://localhost:3000`).

## 4. API mapping

Every element below is fed by exactly this operation. A field that is not in the contract is not on the page.
The pages call these operations from the browser, under `/api/v1/marketing`, and never read the database.

| Screen    | Element                      | Operation                                                           | Fields                                                                                                                                                                |
| --------- | ---------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1        | table                        | `GET /discounts/codes?limit=21&offset={20 × (page − 1)}`            | `code`, `type`, `value`, `currency`, `minOrderTotal`, `validFrom`, `validTo`, `maxUses`, `productIds`, `categoryIds`, `active`, `id` (not shown, used for the action) |
| S1        | filter "Active" / "Inactive" | same, with `active=true` / `active=false`                           | same                                                                                                                                                                  |
| S1, S4    | "Previous", "Next"           | same, with the `offset` of that page                                | 21 asked for 20 shown, so the page knows a next page exists                                                                                                           |
| D1        | "Deactivate"                 | `POST /discounts/codes/{id}/deactivate`                             | response `active: false`                                                                                                                                              |
| S2        | "Create code"                | `POST /discounts/codes`                                             | `code`, `type`, `value`, `currency`, `validFrom`, `validTo`, `maxUses`, `maxUsesPerCustomer`, `minOrderTotal`                                                         |
| S2        | "Valid to"                   | same                                                                | `validTo` is the end of the chosen day, 23:59:59 UTC                                                                                                                  |
| all S1/S2 | logged-in check              | `GET /me` (Marketing's own, checks the common login)                | `name`, `roles`                                                                                                                                                       |
| S3        | confirm link in the email    | `GET /newsletter/confirm?token=…`                                   | redirect to S3 with `outcome`                                                                                                                                         |
| S3        | heading and text             | query parameter `outcome`                                           | `confirmed`, `unsubscribed`, `invalid`                                                                                                                                |
| S4        | table                        | `GET /newsletter/subscribers?limit=21&offset={20 × (page − 1)}`     | `email`, `customerId`, `status`, `createdAt`, `consentAt`                                                                                                             |
| S4        | "Status", "Search"           | same, with `status=…` and `q=…`                                     | same                                                                                                                                                                  |
| S4        | "Export CSV"                 | `GET /newsletter/subscribers/export` with the same `status` and `q` | the CSV file                                                                                                                                                          |
| S4        | logged-in check              | `GET /me`                                                           | `name`, `roles`                                                                                                                                                       |
| S5        | "Subscribe"                  | `POST /newsletter/subscribe`                                        | in: `email`; out: `status` (`pending` or `subscribed`)                                                                                                                |
| S6        | none                         | none: shows S5 and the snippet                                      |                                                                                                                                                                       |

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

| State   | What the user sees                                                                                                                                                                       |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading | Button "Deactivate" disabled with the text "Deactivating …"                                                                                                                              |
| Error   | Dialog stays open with the error text (see 6.2)                                                                                                                                          |
| Success | Dialog closes; row shows "Inactive", no "Deactivate" button; message "Code WELCOME10 was deactivated." The row stays in place until the list is loaded again, also under "Show: Active". |

### S3: Newsletter result

| State        | What the user sees                                                                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Success      | outcome `confirmed` (6.3)                                                                                                                                                             |
| Error        | outcome `invalid`, also for a missing or unknown outcome (6.3)                                                                                                                        |
| Empty        | not applicable: the page always has an outcome; without one it shows `invalid`                                                                                                        |
| Loading      | not applicable: the browser follows the redirect; no own loading state                                                                                                                |
| Service down | not reachable yet: if the confirm operation fails it answers `500` instead of redirecting, so S3 never gets this case. Needs an outcome `unavailable` in the contract (later ticket). |

### S4: Subscribers

| State         | What the user sees                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| Empty         | "No subscribers yet." With a status or search: "No subscribers match this search."                     |
| Loading       | Text "Loading subscribers …" in place of the table; search and filter stay usable                      |
| Error         | Message box "The marketing service is not available. Please try again later." and a button "Try again" |
| Success       | The table                                                                                              |
| No permission | Message box "You do not have permission to view subscribers." No table, no "Export CSV"                |
| Not logged in | Goes to the login page; after login back to S4                                                         |

### S5: Newsletter signup form

| State                         | What the user sees                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Empty                         | The form with an empty "Email address"                                                                             |
| Loading                       | Button "Subscribe" disabled with the text "Subscribing …"; the input keeps its value                               |
| Error                         | Error text under the field (6.4), or in a message box above the form for service errors; the input keeps its value |
| Success                       | The success text (6.4) instead of the form                                                                         |
| No permission / not logged in | not applicable: public                                                                                             |

## 6. Validation and error texts

### 6.1 Checked in the form before sending (no request is sent)

| Field                           | Rule                                                                                                     | Message                                                    |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Code                            | required                                                                                                 | "Enter a code."                                            |
| Code                            | 3 to 32 characters, only letters, digits, `-`, `_`                                                       | "Use 3 to 32 letters, digits, - or _."                     |
| Discount (percent)              | number above 0 and at most 100, at most 2 decimals                                                       | "Enter a percentage between 0.01 and 100."                 |
| Discount (fixed)                | number above 0, at most 2 decimals                                                                       | "Enter an amount greater than 0, with at most 2 decimals." |
| Currency                        | 3 letters; small letters are turned into capitals (`eur` → `EUR`)                                        | "Enter a 3-letter currency code, such as EUR."             |
| Valid to                        | on or after Valid from (the same day is a one-day code); if Valid from is empty, on or after today (UTC) | "The end date must be after the start date."               |
| Max uses, Max uses per customer | whole number of 1 or more                                                                                | "Enter a whole number of 1 or more."                       |
| Max uses per customer           | not higher than Max uses                                                                                 | "Uses per customer cannot be higher than total uses."      |
| Minimum order total             | 0 or more, at most 2 decimals                                                                            | "Enter an amount of 0 or more, with at most 2 decimals."   |

On "Create code" with errors: every error is shown under its field and the focus moves to the first field with an error.

### 6.2 Answers from the API

| Answer                                 | Where                                         | Message                                                                                                                                    |
| -------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `409 code_already_exists`              | under "Code"                                  | "This code already exists. Choose a different code."                                                                                       |
| `400 invalid_input` with `fieldErrors` | under each named field; message box           | field: the text from 6.1 for that field (not the API's technical message); box: "Please check the marked fields."                          |
| `400` without `fieldErrors`            | message box                                   | "The marketing service is not available. Please try again later."                                                                          |
| `401`                                  | login page                                    | "Your session has ended. Please log in again."                                                                                             |
| `403 forbidden`                        | message box (in the dialog when deactivating) | "You do not have permission to manage discount codes." Shown on the discount code pages only; other back-office pages keep their own text. |
| `404 code_not_found` (deactivate)      | dialog                                        | "This code no longer exists. Please reload the list."                                                                                      |
| no answer, `500`, or unreadable answer | message box / dialog                          | "The marketing service is not available. Please try again later."                                                                          |

### 6.3 Newsletter result texts

| Outcome        | Heading                   | Text                                                                                                     |
| -------------- | ------------------------- | -------------------------------------------------------------------------------------------------------- |
| `confirmed`    | "Subscription confirmed"  | "Thank you. You will now receive our newsletter."                                                        |
| `unsubscribed` | "You are unsubscribed"    | "You will not receive our newsletter any more. You can subscribe again at any time."                     |
| `invalid`      | "This link does not work" | "It may have been used already or it is not complete. If you want our newsletter, please sign up again." |

### 6.4 Subscribers and signup form texts

| Where | Situation                                                                                             | Message                                                                                                                      |
| ----- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| S4    | `403` from any call                                                                                   | "You do not have permission to view subscribers."                                                                            |
| S4    | no answer, `500`, unreadable answer, `400`                                                            | "The marketing service is not available. Please try again later."                                                            |
| S5    | "Email address" empty (checked before sending)                                                        | "Enter your email address."                                                                                                  |
| S5    | not an email address, e.g. no `@` (checked before sending; also for `400 invalid_input` from the API) | "Enter a valid email address, such as name@example.com."                                                                     |
| S5    | answer `status: pending`                                                                              | heading "Please check your inbox", text "We sent a confirmation link to {email}. Your subscription starts when you open it." |
| S5    | answer `status: subscribed`                                                                           | heading "You are already subscribed", text "{email} already receives our newsletter."                                        |
| S5    | no answer, `500`, unreadable answer                                                                   | "The newsletter service is not available. Please try again later."                                                           |

## 7. Accessibility

- Every journey works with the keyboard only: Tab moves through all controls in reading order,
  Enter submits the form, Escape closes the dialog. The focus is always visible.
- Every input has a visible label connected to it; hints and errors are connected to their input.
- Errors are never shown by colour alone: each one has text. The visible text is exactly the message
  from section 6; a prefix "Error:" is for screen readers only (visually hidden). Messages appear in a
  live region so screen readers announce them.
- Row buttons may carry the code in their accessible name for screen readers ("Deactivate WELCOME10"),
  as long as the visible text is "Deactivate".
- The status badge shows the words "Active" or "Inactive", not just a colour.
- The dialog takes the focus when it opens, keeps it inside, and puts it on "Cancel" first.
  After "Cancel" the focus returns to the row's "Deactivate" button; after a deactivation it moves
  to the message box.
- After "Create code" fails, the focus moves to the first field with an error.
- The table has column headers.
- S4: "Search" submits with Enter. S5: Enter in "Email address" submits; after success the focus
  moves to the success heading, so screen readers announce it.
- S6: the `<iframe>` has the title "Newsletter signup".
- Pages: "Previous" and "Next" are buttons reachable with Tab; after a page change the focus moves to
  the table, so keyboard users start reading the new page at the top.

## 8. Navigation

- Back-office navigation entry "Discount codes" leads to S1.
- Not logged in → common login page → back to the requested page. A user who is logged in once in
  any module does not log in again here. Until Admin & Identity's login is ready we use the mock login.
- S1 → "New code" → S2 → "Create code" or "Cancel" → S1.
- S3 → "Continue shopping" → Storefront home page (address agreed with Storefront), read from the setting
  `NEXT_PUBLIC_STOREFRONT_URL`, default `http://localhost:3001/`. This is the handover to the neighbouring module.
- Into our module: the Storefront shows our form S5 in an `<iframe>` (snippet on S6); it calls
  `POST /newsletter/subscribe`; the confirmation email leads to `GET /newsletter/confirm` and then S3.
  Because the form is our page in a frame, the Storefront needs no CORS access to our API.
- Back-office navigation entry "Subscribers" leads to S4.
- Our start page `/` leads straight to the back-office overview `/admin` (not logged in → login first).
  Shop customers never open it; they only see S5 in the Storefront and S3.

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

**J4: Find subscribers and export them**

- **AC-21** Given the subscribers `anna@example.com` (subscribed) and `ben@example.com` (pending) exist,
  when I open "Subscribers", then both rows are shown with their status `Subscribed` and `Pending`.
- **AC-22** Given the same subscribers, when I choose "Status: Pending", then the table shows `ben@example.com`
  and not `anna@example.com`.
- **AC-23** Given the same subscribers, when I enter `anna` in "Search" and select "Search", then the table
  shows `anna@example.com` and not `ben@example.com`.
- **AC-24** Given no subscriber matches, when I search for `nobody-xyz`, then I see "No subscribers match this search."
- **AC-25** Given the API answers with an error or not at all, when I open "Subscribers", then I see
  "The marketing service is not available. Please try again later." and a button "Try again".
- **AC-26** Given I am logged in as `viewer`, when I open "Subscribers", then I see
  "You do not have permission to view subscribers." and no table.
- **AC-27** Given I searched for `anna`, when I select "Export CSV", then a file `subscribers.csv` is downloaded
  whose first line is `email,customerId,status,createdAt,consentAt,unsubscribedAt` and that contains
  `anna@example.com` and not `ben@example.com`.

**J5: Sign up for the newsletter**

- **AC-28** Given the form is open, when I enter a new address and select "Subscribe", then I see
  "Please check your inbox", and the subscriber exists with status `pending`.
- **AC-29** Given the form is open, when I select "Subscribe" with `anna-at-example.com`, then I see
  "Enter a valid email address, such as name@example.com." and no request is sent.
- **AC-30** Given the API answers slowly, when I subscribe, then the button reads "Subscribing …" and is disabled.
- **AC-31** Given the API does not answer, when I subscribe, then I see
  "The newsletter service is not available. Please try again later." and the input keeps its value.
- **AC-32** Given the demo page is open, when I look at it, then it shows the form inside a frame titled
  "Newsletter signup" and the snippet to paste, and subscribing inside the frame works.

**Version 5 additions**

- **AC-33** Given the form S5 is open, when I look at its page background, then it is transparent
  (no own background colour), so it blends into the Storefront's card.
- **AC-34** Given I am logged in, when I open our start page `/`, then I land on `/admin`.

**Version 6 additions**

- **AC-35** Given 25 codes were just created, when I open "Discount codes", then I see 20 rows starting
  with the newest of them, "Page 1" and "Next", and no "Previous".
- **AC-36** Given 25 codes were just created, when I select "Next", then page 2 starts with the 5 oldest
  of them, and I see "Page 2" and "Previous".
- **AC-37** Given I am on page 2 of the codes, when I change "Show" to "Active", then I am on page 1.
- **AC-38** Given 25 subscribers match a search, when I select "Next", then I see 5 rows and "Page 2".
- **AC-39** Given a window 768 px wide and 600 px high and a list longer than the window, when I scroll
  to the bottom of the page, then "Log out" is still visible.

## 10. Out of scope

- Editing a code after creating it, and deleting codes (codes are never deleted).
- Reactivating a deactivated code (the contract has no operation for it).
- Linking a code to a campaign: there is no operation to list campaigns yet, and a raw ID field is not usable.
- Showing how often a code has been used: the contract has no such field.
- Campaigns, reports and KPI pages; the KPI dashboard belongs to Admin & Identity.
- Changing or deleting subscribers in the back office (people unsubscribe themselves with the link).
- Passing a `customerId` into the embedded form: anyone could change it in the frame address.
  Logged-in customers subscribe through the Storefront calling our API with their `customerId`.
- Searching, sorting by column and exporting the code list (paging is built since Version 6).
- Our own login screen design: the login is common to all modules (Admin & Identity); the mock login
  stays only as a fallback for tests and demos.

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

Version 3, after the first agent build from this spec (Run B, 12 Nov 2026; `docs/ui-runs/README.md`).
The acceptance criteria and the frozen tests did not change; only unclear points were settled.

- "Done" now means checked in a real browser (top of the spec). Run B's pages passed their unit tests
  but had no styling and a dialog whose buttons could not be clicked.
- DESIGN.md says how to style in this project (Tailwind with the tokens, no CSS modules, the project's
  dialog component).
- The "Error:" prefix is for screen readers only; API field errors use our texts from 6.1.
- Decided what the agent had to guess: the no-permission text only on discount code pages; Valid to
  may be the same day as Valid from; currency in small letters is accepted; a deactivated row stays
  until reload; the Storefront address setting; the newsletter "service down" state needs a contract change.

Version 4, for ticket MAR-18 (MKT-14), 12 Nov 2026: added J4 (subscriber list, filter, search, CSV
export) and J5 (embeddable signup form) with screens S4 to S6, states, texts 6.4 and AC-21 to AC-32.
The contract got `GET /newsletter/subscribers` and `GET /newsletter/subscribers/export`. The signup
form moved from "out of scope" to S5: the ticket asks for a form the Storefront can paste in, so we
own the form and the Storefront only embeds it. J1 to J3 and AC-1 to AC-20 are unchanged.
Version 5, 14 Nov 2026, after embedding S5 in the Storefront's home page on :3001: S5 showed as a
white box inside the Storefront's card, and our start page `/` still showed the setup placeholder.
S5 now has a transparent background (AC-33) and `/` leads to `/admin` (AC-34). The Storefront drops its
own heading above the frame, since S5 has one. Texts, states and AC-1 to AC-32 are unchanged.
Version 6, 15 Nov 2026, from using the pages with more data: long lists meant scrolling, and "Log out"
scrolled away with the navigation. Both lists now have pages of 20 (section "Pages", AC-35 to AC-38),
and the navigation stays in place (AC-39). The contract got `limit` and `offset` on
`GET /discounts/codes` and `offset` on `GET /newsletter/subscribers`. The S4 note "Showing the first
100 subscribers" is replaced by the pages. AC-1 to AC-34 are unchanged.
Candidate for Version 7: editing a code (ticket MAR-16, `PATCH /discounts/codes/{id}`).
