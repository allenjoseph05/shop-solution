# Marketing module: MCP-capable API (session 5)

| File                      | What                                                                                          |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| `openapi.yaml`            | Contract v1.0.0, 5 operations (list/get/create discount code, validate code, order discounts) |
| `marketing_api.py`        | FastAPI mock, data in memory, all business rules, logs every request                          |
| `marketing_mcp_server.py` | MCP server (stdio), 5 tools + resource `erp://marketing/openapi`, translates only             |
| `stufe4_mcp_agent.py`     | Stage 4 agent (rebuilt from the slides; swap for the official one if available)               |

## Start

```bash
pip install openai "mcp[cli]" fastapi uvicorn pyyaml httpx

# Terminal 1: API  -> http://localhost:8000/docs
python marketing_api.py

# Optional: inspect the MCP server (needs Node.js)
mcp dev marketing_mcp_server.py

# Terminal 2: agent (PowerShell: $env:CHAT_AI_API_KEY="...")
export CHAT_AI_API_KEY=...
python stufe4_mcp_agent.py "Which discount codes are active right now?"
```

Model: `CHAT_AI_MODEL` (default `qwen3-30b-a3b-instruct-2507`). If Chat AI says the model is
unknown, check the exact model ID in the Chat AI docs and set it.

## Test data

| ID           | Code      | Rule          | Notes                                       |
| ------------ | --------- | ------------- | ------------------------------------------- |
| DC-1001      | WELCOME10 | 10 %          | min order 20 EUR                            |
| DC-1002      | FIVEOFF   | 5 EUR off     | valid until 2026-12-31                      |
| DC-1003      | SUMMER25  | 25 %          | **active but expired** (trap for the model) |
| DC-1004      | OLDCODE   | 3 EUR off     | deactivated                                 |
| order O-5001 |           | 5.99 discount | any other order ID returns 404              |

## Part 4 prompts

1. Happy path: `Create a 10% discount code SPRING10 valid until 31 December 2026.`
2. Error case: `What are the details of discount code DC-2000?` and `What discount did order O-9999 get?`
3. Several steps: `List the active discount codes, then check whether each one works for a 15 euro cart.`

## Observation table (fill in after the runs)

| Observation                                       | Happy path | Error case | Several steps |
| ------------------------------------------------- | ---------- | ---------- | ------------- |
| Which tools were called, in which order?          |            |            |               |
| Did the API log show the expected requests?       |            |            |               |
| Was the final answer correct?                     |            |            |               |
| Did the model report errors, or invent something? |            |            |               |
| What did you change in a description afterwards?  |            |            |               |

Expected in the several-steps run: WELCOME10 fails with `min_order_not_reached`, SUMMER25 with
`code_expired` (although `active` is true), FIVEOFF gives 5.00 EUR off.

## Changes after the review with CRM

- (fill in: e.g. customerId format confirmed as `c-<number>`)
- Deviation from the main contract: mock IDs use the `DC-` prefix instead of UUIDs, so the
  model can recognise them; the real Next.js API keeps UUIDs.
