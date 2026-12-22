# Marketing module context

Short context for people and AI agents working on this module. Shared rules: [AGENTS.md](../../../AGENTS.md). Setup, full
contract and features in detail: [README.md](README.md).

## Purpose

Marketing runs discount codes and automatic promotions, which Storefront checks at checkout. It collects newsletter
subscribers with double opt-in, sends them campaigns, and credits orders to the campaign that brought them. It also runs A/B
experiments, and AI assistants that only suggest: a manager approves everything.

We own codes, promotions, subscribers, campaigns, experiments and attribution. Orders, customers and products belong to
other modules.

## Structure

| Path                              | What                                                                                      |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| `api/openapi.yaml`                | our contract, with `api/CHANGELOG.md`                                                     |
| `server/actions/<verb>-<noun>.ts` | one file per read or write; routes in `src/app/api/v1/marketing/` only re-export handlers |
| `server/services/`                | older promotion and validation code; add nothing here                                     |
| `server/mcp/`                     | MCP server at `/api/mcp/marketing`                                                        |
| `server/ai/`                      | the AI provider: chat answers and embeddings                                              |
| `server/campaigns/`               | what campaigns need: purchases, products, search, recommendations, personal parts         |
| `server/*.ts`                     | experiment offers, session, base URL, campaign worker and other shared steps              |
| `types/`, `utils/`, `schemas/`    | types, pure logic (no database) and Zod schemas                                           |
| `backoffice/`, `components/`      | screens under `/marketing/...`                                                            |
| `tests/`                          | Vitest; `tests/evaluation/` runs the real AI; browser tests are in `tests/e2e/`           |

## Interfaces

`?` = optional. `items[]` = `productId`, `categoryId?`, `offerId?`, `sellerId?`, `unitPrice`, `quantity`.

| Dir | Partner          | How                                              | What                                                                                                                                                                |
| --- | ---------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| out | Storefront       | `validateDiscount()`, `POST /discounts/validate` | in `code?`, `customerId?`, `currency`, `shippingCost?`, `items[]`; out `valid`, `reasonCode?`, `discountTotal`, `shippingDiscount`, `appliedBy`, `items[].discount` |
| out | Storefront       | `GET /promotions/active`                         | promotions for the banners                                                                                                                                          |
| out | Storefront       | `POST /newsletter/subscribe`                     | `email`; the footer form is not connected yet                                                                                                                       |
| in  | Storefront       | `POST /events` (CloudEvents 1.0)                 | `order.placed`, `order.cancelled`; only `orderId` and `attributionToken?` are used                                                                                  |
| in  | Storefront       | shared tables, read only                         | orders, lines, payments, shipment status, `order_discount`                                                                                                          |
| in  | Admin & Identity | `checkShopPermission`, `resolveShopCustomer`     | `promotions:read`, `promotions:write`                                                                                                                               |
| in  | Marketplace      | `listDiscoveryOffers`, `getOffer`, `getProduct`  | public products in stock                                                                                                                                            |
| in  | Search           | `similar`, `also-bought`                         | products for recommendations                                                                                                                                        |
| out | Accounting       | shared `order_discount` tables                   | written by checkout, read by Accounting                                                                                                                             |

Not built: key figures for Admin (MAR-35), CRM segments (MAR-42), return on investment (MAR-39, MAR-43).

## Conventions

- Contract first: change `api/openapi.yaml` and the changelog, then the Zod schema, then the action.
- Money is integer cents in the database and a decimal with 2 places plus `currency` in the API. Calculate with
  `utils/money.ts`, never with JS numbers. Round half up per line, then sum.
- Answers are `{"data": ...}` or `{"error": {"code", "message", "fieldErrors"?}}` through `utils/http.ts`.
- Validate everything from outside with `safeParse`: requests, events and AI answers.
- Every back-office action goes through `asManager(request, permission, ...)`.
- AI: requests go through `server/ai/`. Never send names, emails or customer ids. Every AI feature
  works without a key, by hand or by rules. After a prompt change, run the evaluation again.

## Pitfalls

- **Code, promotion, campaign:** a promotion applies without a code, a code needs typing, and one order gets one of them,
  whichever gives more.
- **Subscriber is not customer:** guests subscribe with only an email. Send only to `status: "subscribed"`.
- **The saved order is the truth.** Amounts, codes and cancellation come from the order, never from the event.
- **An event id is not an order id.** `source` + `id` recognise a repeated event.
- **Attribution is last touch:** a campaign code beats a link token, and tokens expire after 7 days.
- **Emails go to `marketing_outbox_email`,** never to a mail server.
- **The campaign worker runs outside Next.js.** Code it uses must not import pages; see `server/campaigns/campaign-catalog.ts`.
- **Free shipping:** we return `shippingDiscount`, but checkout does not use it yet, so the saved order still charges shipping.
