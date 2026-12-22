# Marketing

Short context for people and AI agents: [MODULE.md](MODULE.md). Course exercises: [docs/exercises](docs/exercises/README.md).

## Scope and status

Owned by the Marketing team: campaigns, newsletters, discounts and promotional pages
([team directory](../../../docs/team-ownership.md)).

Today: automatic promotions, discount codes (including free shipping), newsletter double opt-in and consent status,
subscriber and campaign back office, email templates, tracking, reports and A/B experiments.

Storefront owns persisted checkout discounts and order events. Marketing reads the saved amounts and allocations.
Real checkout event delivery remains to be agreed with Storefront.

Depends on the shared catalog (the products and categories a promotion targets) and on Admin & Identity (the shared
login and the `promotions:read` / `promotions:write` permissions).

## Run locally

1. `pnpm install`, then `pnpm db:deploy` against a disposable local database ([prisma/README.md](../../../prisma/README.md)).
2. Set the Marketing variables from `.env.example`:
   - `MARKETING_AUTH_MODE`: `identity` (default) or `local`;
   - `MARKETING_MANAGER_EMAILS` (local mode only);
   - `MARKETING_RESET_ENABLED`, `MARKETING_RESET_TOKEN` (local test setup only; reset is always off in a production
     build).
3. `pnpm dev`, then open `/marketing/codes` or `/marketing/promotions`.

A promotion can only target products that exist in the shared `product` table.

### Authorization

- `identity` (default): the shared shop login. Marketing calls Admin & Identity's
  `checkShopPermission(headers, permission)`: reading (promotion list and detail, the screen, the outbox) needs
  `promotions:read`; creating, changing and deactivating, and the MCP endpoint, need `promotions:write`. The roles
  `marketing_manager` and `marketing_staff` have both; an admin grants them on `/admin/users`.
- `local`: a Better Auth session in this app whose email is in `MARKETING_MANAGER_EMAILS`, for local runs and tests.

The check runs on the server for every back-office request and for the screen.

## Public contract

Developer docs: `/docs/marketing` on the running site (source in `docs/` and `components/docs/`). Contract:
[api/openapi.yaml](api/openapi.yaml) (0.17.0), also served at `/docs/marketing/openapi.yaml` and `/docs/marketing/openapi.json`; changelog:
[api/CHANGELOG.md](api/CHANGELOG.md). Base path
`/api/v1/marketing`. Success is `{ "data": ... }`, errors are `{ "error": { "code", "message", "fieldErrors"? } }`.
Money is a decimal with 2 places plus `currency` (`59.90`, `"EUR"`) on the wire.

| Operation                                                                                                                                                                                                                                               | Who calls it          | Auth                                         | Main errors                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `POST /promotions`, `GET /promotions`, `GET/PATCH /promotions/{id}`, `POST /promotions/{id}/deactivate`                                                                                                                                                 | Marketing back office | marketing manager                            | 400 `invalid_input` / `invalid_id`, 401, 403, 404 `promotion_not_found`, 503 `identity_unavailable` |
| `POST /discounts/codes`, `GET /discounts/codes`, `GET/PATCH /discounts/codes/{id}`, `POST /discounts/codes/{id}/deactivate`                                                                                                                             | Marketing back office | marketing manager                            | 400, 401, 403, 404 `code_not_found`, 409 `code_already_exists`, 503                                 |
| `POST /experiments`, `GET /experiments`                                                                                                                                                                                                                 | Marketing back office | marketing manager                            | 400, 401, 403, 503                                                                                  |
| `GET /experiments/offers`, `POST /experiments/ai-draft`                                                                                                                                                                                                 | Marketing back office | marketing manager                            | 400, 401, 403, 404, 409, 503                                                                        |
| `GET /experiments/{id}/assignment`, `POST /experiments/{id}/conversions`                                                                                                                                                                                | shop pages            | public                                       | 400, 404                                                                                            |
| `GET /newsletter/subscribers`, `GET /newsletter/subscribers/export`                                                                                                                                                                                     | Marketing back office | marketing manager                            | 401, 403, 503                                                                                       |
| `POST/GET /campaigns`, `GET/PATCH /campaigns/{id}`, `POST /campaigns/{id}/send`, `POST/DELETE /campaigns/{id}/schedule`, `POST /campaigns/send-due`, `POST /campaigns/ai-draft`, `GET /campaigns/purchase-groups`, `POST /campaigns/ai-recommendations` | Marketing back office | marketing manager                            | 400, 401, 403, 404, 409, 503                                                                        |
| `POST /events`                                                                                                                                                                                                                                          | Storefront checkout   | shared customer session for persisted orders | 400, 429, 503                                                                                       |
| `GET /m/c/{campaignId}`                                                                                                                                                                                                                                 | links in emails       | public                                       | 429, 503                                                                                            |
| `GET /orders/{orderId}/discounts`                                                                                                                                                                                                                       | Marketing back office | marketing manager                            | 400, 401, 403, 404, 503                                                                             |
| `GET /campaigns/reports`                                                                                                                                                                                                                                | Marketing back office | marketing manager                            | 401, 403, 503                                                                                       |
| `GET /promotions/active`                                                                                                                                                                                                                                | Storefront            | public                                       | none                                                                                                |
| `POST /discounts/validate`                                                                                                                                                                                                                              | Storefront checkout   | public                                       | 400                                                                                                 |
| `POST /newsletter/subscribe`                                                                                                                                                                                                                            | Storefront footer     | public (session optional)                    | 400, 429, 503                                                                                       |
| `GET /newsletter/confirm`, `GET /newsletter/unsubscribe`                                                                                                                                                                                                | links in emails       | public (token)                               | none: 303 to `/newsletter/result`                                                                   |
| `GET /newsletter/outbox`                                                                                                                                                                                                                                | Marketing back office | marketing manager                            | 400, 401, 403, 503                                                                                  |
| `POST /reset`                                                                                                                                                                                                                                           | local tests           | local only; optional token                   | 401, 404                                                                                            |

Server code in other features imports from `@/features/marketing/server`: `validateDiscount(cart)`,
`listPublicActivePromotions(now)` and `subscribeToNewsletter(body, headers)` (same rules as the HTTP route; throws a
`ZodError` for an invalid email). The same promotion operations are also available to AI agents at
`/api/mcp/marketing` (manager login; no reset or delete). Browser requests with an Origin header must use the
shop's origin. Set `MARKETING_MCP_READ_ONLY=true` to offer only the tools
that read (`list_active_promotions`, `list_promotions`, `check_cart_discount`), so an agent cannot change data.

Optional `shippingCost` in validation allows a free-shipping code to compete with item discounts. The response's
`shippingDiscount` stays separate from `discountTotal`. `GET /orders/{orderId}/discounts` returns the persisted
code and per-line allocations to authorized Marketing staff. Trusted server callers can use
`getOrderDiscounts(orderId)` after their own order-access checks. `GET /newsletter/status?email=` requires
`promotions:read` and returns the current consent status without tokens or history.

### Public tracking and event delivery

Campaign links accept an optional same-origin destination in the query parameter to. They default to the shop home page.
A new click receives a fresh token for seven days; a campaign code has priority when the saved order is attributed.
Authorized events are processed once per CloudEvents source and id. Repeat order deliveries are also idempotent by order ID.
The browser must have the owning customer's session for a persisted order; other requests are acknowledged
without recording events. Service-to-service delivery is subject to the Storefront integration agreement.
Cancellation status comes from the stored order.

Public tracking, event and newsletter subscription endpoints use shared, atomic PostgreSQL counters per minute.

| Operation               | Requests per minute |
| ----------------------- | ------------------: |
| Campaign click          |                  30 |
| Experiment assignment   |                 120 |
| Experiment conversion   |                  30 |
| Order event             |                  60 |
| Newsletter subscription |                  30 |

The client bucket uses the Vercel-provided client IP, hashed for storage. Other deployments share a bucket per operation
because forwarding headers are untrusted there. A blocked request gets HTTP 429 with Retry-After (seconds).
A counter database failure returns 503. Expired counters are cleaned up as requests arrive.
The limits reduce abuse across app instances, while an attacker controlling multiple IPs can still influence public analytics.
See [Vercel request headers](https://vercel.com/docs/headers/request-headers).

### Scheduled campaigns

The campaign status and outbox writes share a transaction. The worker polls every second, handles overdue campaigns after
downtime, and retries failed sends on the next poll. Start it beside the local app (same DATABASE_URL and BETTER_AUTH_URL).

```sh
node --env-file-if-exists=.env --conditions=react-server --import tsx src/features/marketing/server/campaign-worker.ts
```

For a serverless deployment, a scheduler can call GET /api/v1/marketing/campaigns/send-due with Authorization: Bearer <MARKETING_SCHEDULER_TOKEN>.
Set that token in the server environment and configure the scheduler to call the route at the desired interval.
The route is disabled until a token is configured. Managers can still use POST /campaigns/send-due through the existing shared login.
Shared deployment scheduling remains a deployment-owner configuration task.

### Integration handoff

The breakdown endpoint is documented above for Marketplace and Accounting. Marketing's reporting uses the saved order totals.
The KPI endpoint and Accounting refund and ROI reporting remain assigned follow-up tickets.

## Data and integrations

Marketing uses the shared shop schema ([docs/commerce/README.md](../../../docs/commerce/README.md), "Pricing and
campaigns"). Its own tables are `newsletter_subscriber`, `marketing_outbox_email`, `marketing_consent_event`,
`marketing_experiment`, `marketing_experiment_visitor`,
`marketing_campaign`, `marketing_campaign_recommendation`, `marketing_product_embedding`, `marketing_campaign_click`, `marketing_attribution`, `marketing_received_event` and `marketing_rate_limit`. It also writes the shared `campaign` table.

| Table                                     | Marketing                                                                           |
| ----------------------------------------- | ----------------------------------------------------------------------------------- |
| `promotion`                               | writes automatic promotions (`automatic = true`); reads the promotion behind a code |
| `promotion_product`, `promotion_category` | writes a promotion's scope (foreign keys to the catalog)                            |
| `discount_code`                           | writes codes, each with its own promotion (`automatic = false`); reads (validate)   |
| `order_discount`                          | reads only: counts a code's applied, non-reversed uses on non-cancelled orders      |
| `order_discount_allocation`               | reads only: per-line discount breakdown                                             |
| `product`, `category`                     | reads ids only                                                                      |
| `newsletter_subscriber`                   | owns: one row per email; `customerId` set when a signed-in customer subscribes      |
| `marketing_outbox_email`                  | owns: stored confirmation and campaign emails, plain text and HTML                  |
| `marketing_consent_event`                 | owns: accepted subscription, confirmation and unsubscribe history                   |
| `marketing_received_event`                | owns: unique CloudEvents source and event ID receipts                               |
| `marketing_rate_limit`                    | owns: expiring public request counters                                              |
| `customer`                                | reads the signed-in customer's id (via Admin & Identity's `resolveShopCustomer`)    |
| `user`                                    | reads the account email at sign-up, and the name for personalised campaigns         |
| `shop_order`, `order_line`                | reads order totals and status for reports, and bought products for suggestions      |

Money: cents and basis points in the database, decimals in the API. The conversion is exact; a value with more than
2 decimal places is rejected, never rounded. Discounts are rounded half up per line before summing.

Additive schema changes in the remaining migration review:

- 20261220130830_marketing_consent_email_templates
- 20261220150733_marketing_public_rate_limit
- 20261220151457_marketing_event_receipts

Newsletter emails are stored in `marketing_outbox_email`; their links start with `BETTER_AUTH_URL` (the
shop's public address). A manager reads them with `GET /newsletter/outbox`. Legacy messages retain plain text and
a null HTML alternative. The consent-history migration adds a separate Marketing table and nullable source and
HTML fields for existing records.

`POST /reset` touches only Marketing's rows. A promotion or code that an order already used is deactivated instead of
deleted.

## Verification

- Module tests: `pnpm test src/features/marketing`.
- System test for promotions and validation (needs the app with `MARKETING_AUTH_MODE=local`,
  `MARKETING_MANAGER_EMAILS=manager@shop.test`, `MARKETING_RESET_ENABLED=true` and a disposable database):
  `BASE_URL=http://localhost:3000 DATABASE_URL=<same db> MARKETING_RESET_TOKEN=<token> node src/features/marketing/tests/system/steps-j-k.mjs`.
  It adds stand-in catalog rows (M1, M2) to the disposable test database.
- UI test: `MARKETING_E2E=1 pnpm test:e2e tests/e2e/marketing-promotions.spec.ts` with the same app settings. Skipped in
  CI, which has no database.
- Back-office journeys: `MARKETING_E2E=1 pnpm test:e2e tests/e2e/marketing-backoffice.spec.ts` against a disposable
  database. Covers code validation, creation and deactivation, empty/error states, newsletter confirmation,
  subscriber search, CSV export and unsubscribe.

### Demo and complete browser journey

The public form lives at /newsletter/signup, with an iframe integration example at /newsletter/demo.
The demo checkout at /marketing/demo/checkout (development by default; DEMO_CHECKOUT_ENABLED controls access)
validates a sample cart and can send CloudEvents for a saved test order. Use it to demonstrate the request and response.

Five-minute demo: create a discount code, edit its value or limit, validate it on the demo checkout,
subscribe and confirm via the outbox, send a campaign and follow its tracked link, then open reports. For order attribution use the full browser journey against the disposable database. Run the
Marketing worker to demonstrate automatic scheduling and cancellation.

With the app and worker running against the same disposable local PostgreSQL, run

```sh
MARKETING_E2E=1 MARKETING_WORKER_TEST=1 MARKETING_TEST_DATABASE_URL=<disposable-local-db> PLAYWRIGHT_BASE_URL=http://localhost:3000 pnpm test:e2e tests/e2e/marketing-backoffice.spec.ts
```

The full journey checks create/edit, subscription and confirmation, campaign send and duplicate send,
outbox open and link tracking, a persisted test order with an allocated discount, idempotent event delivery,
redemption limits, campaign report revenue, cancellation and limit release. The fixture supplies the Storefront-owned order
in the disposable database. Browser tests requiring a database remain opt-in in the current repository CI.

### Personalised campaign emails (MAR-72)

"Draft with AI" (MAR-38) writes the one email everybody gets. MAR-72 adds what differs per reader, when a campaign is
sent now or by the scheduler. Both options are off by default:

- **Greeting:** "Hi Anna," from the account name, or "Hello," for guests and names that are not plain words.
- **Recommendations:** a short text and up to 3 products that go with what the customer last bought.

How recommendations work:

1. `GET /campaigns/purchase-groups` groups confirmed subscribers with an account by the product they last bought and kept
   in the past 365 days (in one order, the line they spent most on). Cancelled orders and failed payments are not
   purchases. Returned or refunded products give no reason to recommend, but are never offered again either.
2. "Choose products with AI" asks for each of the 10 largest groups, one at a time. A search finds up to 40 products in
   stock that an owner could need (next section). The model rates products from that list, and writes the text in a
   second request.
3. Our code keeps only products from the list that the model rated 4 or 5, and replaces a text that breaks a rule (prices,
   codes, links, greetings, named products, guesses about the reader). The manager edits, removes, adds or leaves out.
4. At sending, products that are sold out or that the customer already bought are left out. A group without its own
   recommendation, or with none of its products left, gets Search's `similar` products. Guests and customers without a
   purchase get only the email.

**Privacy:** the provider sees the email text, the purchased product and catalog data. It never sees names, emails, customer
ids or group sizes. Marketing reads `user.name` (Admin & Identity), orders, payments and shipment status (Storefront) and
product names (Marketplace), and changes none of them. The sent text is stored in `marketing_outbox_email`.

**When something fails:** without the AI the manager can choose products by hand. If a lookup fails or takes over 10
seconds, the campaign is still sent without that part. The scheduling worker asks Search and Marketplace at
`BETTER_AUTH_URL`, so the app must be running there.

**Evaluation:** made-up purchases on Marketplace's sample catalog, [tuning set](docs/recommendation-evaluation-tuning.md) and
[check set](docs/recommendation-evaluation-check.md). The tuning report is older and covers the rules only. A run compares the rules with the product search and makes about 210
requests (check set: 150); the provider allows 400 per hour and 800 per day. Add `check` for the second set:

```sh
node --env-file=.env --conditions=react-server --import tsx src/features/marketing/tests/evaluation/run-recommendation-live.ts
```

**Limits:** nothing measures yet which group clicked or bought.

### Hybrid product search (MAR-73)

The AI cannot read a whole catalog, so a search picks what it sees (retrieval-augmented generation). For the owner of a
hiking boot:

```text
1  Needs     chat model    -> "hiking socks", "backpack", "trekking poles", ...     server/campaigns/search-catalog.ts
2  Meaning   embeddings    -> cosine similarity of each need and every product      server/ai/embed-texts.ts
   Words     BM25          -> products that contain the need's words                utils/product-search.ts
3  Combine   rank fusion   -> adds 1 / (60 + place) from both lists
4  Shortlist bought together first, then the best of every need in turn, 40 at most
5  Choose    chat model    -> rates them 1 to 5, our checks, then the manager       (MAR-72)
```

- **Bi-encoder:** products and needs are embedded separately, so product vectors are made once and stored. The chat model
  that rates the shortlist does the job of a reranker, so there is no separate cross-encoder.
- **Input:** `Trekking Poles. sports outdoors. Material: Aluminium. <description>`, at most 800 characters. Needs get the
  instruction the model expects. The provider sees product texts and needs, nothing about customers.
- **Storage:** `marketing_product_embedding` holds 512 numbers per product with the model and a hash of the text. Every
  draft embeds up to 400 products that are new or changed, so there is no separate job. The others are found by their
  words until then.
- **When something fails,** or without `EMBEDDING_MODEL`, simple rules pick up to 100 products (bought together, similar,
  then every category in turn). The manager sees what the AI searched for only when the search was used.
- **Boundary:** Search & Recommendations owns the shop's search box, which finds typed words, and its `similar` and
  `also-bought` rules, which we use. This search serves only campaign recommendations.
- **Setup:** `EMBEDDING_MODEL` in `.env`, with the same `LLM_BASE_URL` and `LLM_API_KEY`. We use `qwen3-embedding-4b`. The
  browser journey needs any value.

[Comparison](docs/product-search-evaluation.md) of the rules, BM25, embeddings and two hybrids:

```sh
node --env-file=.env --conditions=react-server --import tsx src/features/marketing/tests/evaluation/run-search-live.ts
```

**Limits:** vectors are compared in our code, which suits thousands of products. For millions, move them to `pgvector` with
an index and BM25 to the database's text search; the other steps stay. Marketplace returns at most 10,001 offers and Search
accepts 10,000, so a bigger catalog also needs changes there. Vectors of deleted products stay in the table.

### AI creative assistant for experiments (MAR-71)

On `/marketing/experiments` a manager finds a public product, optionally picks a promotion that applies to it, and gets
two messages and a hypothesis. Nothing is saved until the manager approves the (edited) texts.

- **Facts:** the offer comes from Marketplace's `getOffer` / `listDiscoveryOffers("public")`, product names bought
  together from Search's also-bought (optional), and promotions from our own rules. The provider gets numbered facts, the
  promotion name, the objective and the tone. It gets no price and no customer data.
- **Checks:** `utils/experiment-creative.ts` flags prices, percentages, codes, links, deadlines, numbers and listed claims
  that no fact supports, and near-duplicates. They run on the draft and again on the server at approval. The rules cannot
  prove a sentence true (for example "crystal-clear sound"), so read both messages before approving.
- **Live data:** price, promotion and image are read when the page is shown. When the product or promotion is gone, the
  assignment answers 409 and the demo page shows no variant.
- **Provenance:** `marketing_experiment.creative` stores prompt version, model, brief, facts and the facts behind each text.
- **Setup:** set `LLM_API_KEY`, `LLM_BASE_URL` (HTTPS, or HTTP on localhost) and `LLM_MODEL` in `.env`. The evaluation used
  `qwen3-30b-a3b-instruct-2507` on `https://chat-ai.academiccloud.de/v1`. Models that "think" first can use up the token
  limit and return nothing. Without these settings the form for texts written by hand still works.

Evaluation: `tests/evaluation/creative-cases.ts` holds synthetic products and good, bad and hostile answers. They run
with the module tests. For the configured model, which calls the provider and rewrites the
[report](docs/creative-evaluation.md), run

```sh
node --env-file=.env --conditions=react-server --import tsx src/features/marketing/tests/evaluation/run-creative-live.ts
```

Demo: find a product, choose a promotion, generate, change one message to "Now 50% off with code SAVE50" and approve to see
it rejected, correct it, approve, open the demo product page in two browsers, add to cart, and reload the results.

The browser journey needs the app started with `LLM_BASE_URL=http://127.0.0.1:<port>/v1` and any key and model. The test
runs a fake provider on that port: set `MARKETING_TEST_LLM_PORT=<port>` together with the variables of the full journey.

### Migration coverage (Linear Marketing Module)

- Merged main: MAR-5/6/7 (shared app, discount and newsletter data), MAR-12 (shared login), MAR-13/21 (discount validation and promotions),
  MAR-10/14 (newsletter sign-up and confirmation).
- Rebased PR #96: Marketing MCP read-only configuration. It remains a separate review branch.
- Rebased PR #106 and remaining local work: MAR-5/7 (health endpoint, campaign and outbox data), MAR-9/16 (discount code management), MAR-11/15/17/19/27
  (order event receipts, tracked links, redemption and attribution), MAR-18 (subscriber list, CSV and embeddable signup),
  MAR-20 (demo checkout), MAR-22/24/26 (campaign editor, outbox, automated scheduled sends), MAR-23/28
  (campaign reports), MAR-25 (free shipping and breakdown), MAR-29 (discount rules and rounding),
  MAR-30/34 (consent history and email templates),
  MAR-38 (AI copy suggestions) and MAR-33/36 (Marketing-side integration fixture and browser journey).
- PR #106 also includes the experiment implementation for MAR-37/40/41 (assignment, UI and conversions). The unit suite
  checks stable assignment and the distribution of 1,000 visitors. The browser test for MAR-37/41 creates an experiment, checks
  both variants in separate browsers, reloads the same visitor, repeats conversion and verifies the counts.
- External coordination: MAR-8/20/33/35/52 still need the Storefront event delivery and cross-team handoff or real service runs.
  The deployment scheduler must be connected by the deployment owner. MAR-32's MVP tag and MAR-36's database CI require repository coordination.
- Remaining backlog in Linear includes the KPI API and overview (MAR-31), ROI and Accounting refunds (MAR-39/43), CRM/audience/saved segments (MAR-42/46),
  audit log (MAR-44), experiment winner threshold (MAR-45), report export/charts (MAR-47), polish, documentation, reconciliation and final presentation (MAR-48/49/50/51/52/53).
  These were not implemented in the verified GitLab main.
