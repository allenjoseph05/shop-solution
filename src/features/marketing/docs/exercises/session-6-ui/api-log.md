# API calls during the demo walkthrough

Recorded by `e2e/demo/walkthrough.py` in the browser. Compare with section 4 of `docs/ui-spec.md`.

| Method | Operation                                                     | Status                |
| ------ | ------------------------------------------------------------- | --------------------- |
| POST   | `/dev/login`                                                  | 200                   |
| GET    | `/me`                                                         | 200                   |
| GET    | `/discounts/codes`                                            | 200                   |
| POST   | `/discounts/codes`                                            | 409                   |
| POST   | `/discounts/codes`                                            | 201                   |
| GET    | `/discounts/codes?active=true`                                | 200                   |
| POST   | `/discounts/codes/{id}/deactivate`                            | 200                   |
| GET    | `/discounts/codes`                                            | no answer (simulated) |
| POST   | `/newsletter/subscribe`                                       | 202                   |
| GET    | `/newsletter/subscribers?limit=101`                           | 200                   |
| GET    | `/newsletter/subscribers?limit=101&q=demo-0404%40example.com` | 200                   |
| GET    | `/newsletter/confirm?token=…`                                 | 303                   |
