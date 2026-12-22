# Keyboard-only walkthrough

Automated with `e2e/demo/walkthrough.py`: only Tab, Enter, Escape, arrow keys and typing.

| Step                                                       | Worked | Note                             |
| ---------------------------------------------------------- | ------ | -------------------------------- |
| S1: Tab reaches the navigation entry 'Discount codes'      | yes    |                                  |
| S1: Tab reaches 'New code'                                 | yes    |                                  |
| S1: Enter on 'New code' opens S2                           | yes    |                                  |
| S2: Tab reaches 'Code'                                     | yes    |                                  |
| S2: Tab reaches 'Type'                                     | yes    |                                  |
| S2: arrow keys change 'Type' and back to 'Percent'         | yes    |                                  |
| S2: Tab reaches 'Discount (%)'                             | yes    |                                  |
| S2: Enter submits; back on S1 with the success message     | yes    |                                  |
| S1: Tab reaches the row's 'Deactivate'                     | yes    | the new code is in the first row |
| D1: dialog opens with focus on 'Cancel'                    | yes    |                                  |
| D1: Escape closes it, focus back on the row's 'Deactivate' | yes    |                                  |
| D1: Tab reaches 'Deactivate' in the dialog                 | yes    |                                  |
| D1: Enter deactivates; success message shown               | yes    |                                  |
| S5: Tab reaches 'Email address'                            | yes    |                                  |
| S5: Enter subscribes; focus on the success heading         | yes    |                                  |
| S4: Tab reaches 'Export CSV'                               | yes    |                                  |
| S4: Tab reaches 'Search'                                   | yes    |                                  |
| S4: Enter searches; the subscriber is found                | yes    |                                  |
| S4: Tab reaches 'Status'                                   | yes    |                                  |
| S3: Tab reaches 'Continue shopping'                        | yes    |                                  |
| S3: Enter follows 'Continue shopping'                      | yes    | opened http://localhost:3001/    |
