# Agent observations (Part 4)

**Draft, written on 22 December 2026 from the saved logs, not during the runs.** The person who ran the agent should check it.

- **Runs:** probably 9 November 2026, the start date of the code created in run A. Added to GitLab on 10 November.
- **Model:** not in the logs. The default in the [readme](original-readme.md) is `qwen3-30b-a3b-instruct-2507`.
- **Evidence:** the agent's output in [run-a](runs/run-a.txt), [run-b](runs/run-b.txt) and [run-c](runs/run-c.txt), and the
  requests the API received in [api-log](runs/api-log.txt). One run each.
- **Prompts:** not in the logs either. They are taken from the readme and match the calls.

| Observation                                       | Happy path (run A)                                                    | Error case (run B)                                | Several steps (run C)                                                                                    |
| ------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Prompt                                            | Create a 10% discount code SPRING10 valid until 31 December 2026.     | What are the details of discount code DC-2000?    | List the active discount codes, then check whether each one works for a 15 euro cart.                    |
| Which tools were called, in which order?          | `create_discount_code`                                                | `get_discount_code`                               | `list_discount_codes`, then `validate_discount_code` four times: SPRING10, SUMMER25, FIVEOFF, WELCOME10  |
| Did the API log show the expected requests?       | Yes: one `POST /discounts/codes`, 201                                 | Yes: one `GET /discounts/codes/DC-2000`, 404      | Yes: `GET /discounts/codes?active=true`, then four `POST /discounts/validate`, all 200                   |
| Was the final answer correct?                     | Yes: code, 10 %, start and end date and status match the API's answer | Yes: the code does not exist                      | Yes: SPRING10 saves 1.50 EUR, FIVEOFF 5.00 EUR; SUMMER25 has expired and WELCOME10 needs at least 20 EUR |
| Did the model report errors, or invent something? | No error. Nothing invented                                            | It reported the 404 and did not guess any details | It gave the reason for both invalid codes. Nothing invented                                              |
| What did you change in a description afterwards?  | Nothing recorded                                                      | Nothing recorded                                  | Nothing recorded. **Team: please confirm.** The server file did not change after its first commit        |

## What we can learn from the logs

1. **The model turned everyday words into the right parameters.** "31 December 2026" became `2026-12-31`, and "a 15 euro cart"
   became one item of 15.00 EUR, as the description of `validate_discount_code` suggests.
2. **It did not fall for the trap.** SUMMER25 is `active` but expired. The model checked it with the API and reported
   `code_expired`. The description of `list_discount_codes` warns about this, but one run cannot show that the warning was the
   reason.
3. **The error text was enough for an honest answer.** The API's 404 names the problem and shows what an ID looks like.

## What was not tested

- The second error prompt, "What discount did order O-9999 get?", is in neither log. `get_order_discounts` was never called.
- Every prompt ran once, so we do not know how reliable the results are.
- SPRING10 appears in run C because run A had created it: the test data was not reset in between.
- The agent's output cuts each API answer after 300 characters. WELCOME10's minimum of 20 EUR is therefore not visible in run C;
  it was checked against the mock's test data.
