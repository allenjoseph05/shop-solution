# Course exercises of the Marketing team

Kept as evidence from our first repository (GitLab, October to December 2026). They describe the module as it was then: pages
under `/admin/...` are now under `/marketing/...`, and file paths inside the documents refer to the old repository. For the
module today, read [MODULE.md](../../MODULE.md) and [README.md](../../README.md).

| Exercise                  | Start with                                                                                                                                  | Evidence                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Session 5: MCP            | [OBSERVATIONS.md](session-5-mcp/OBSERVATIONS.md) (drafted later from the logs), then [original-readme.md](session-5-mcp/original-readme.md) | [runs](session-5-mcp/runs/), [contract](session-5-mcp/openapi.yaml)                    |
| Session 6: UI from a spec | [ui-record.md](session-6-ui/ui-record.md) (one-page summary), then [ui-spec.md](session-6-ui/ui-spec.md)                                    | [runs](session-6-ui/runs/original-readme.md), [screenshots](session-6-ui/screenshots/) |

Changed while copying: Markdown was reformatted, logs were saved as UTF-8, and local folder names were cut from
the test logs. Not copied: the code each run produced (`run-*-pages.patch`), the Python mock API and agent of session 5, the
frozen Python browser tests and the demo video. They stay in the GitLab repository. Today's MCP server is
`server/mcp/`, and today's browser tests are `tests/e2e/marketing-*.spec.ts`.
