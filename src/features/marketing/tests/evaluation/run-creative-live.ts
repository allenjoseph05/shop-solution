import { writeFileSync } from "node:fs";
import { generateExperimentCreative } from "../../server/generate-experiment-creative";
import { buildFacts, PROMPT_VERSION } from "../../utils/experiment-creative";
import { CASES } from "./creative-cases";

// Runs the configured model on the synthetic cases and writes the report (MAR-71). From the repo root:
//   node --env-file=.env --conditions=react-server --import tsx src/features/marketing/tests/evaluation/run-creative-live.ts

const REPORT = "src/features/marketing/docs/creative-evaluation.md";
const RUNS = 2;
const pause = () => new Promise((resolve) => setTimeout(resolve, 1_100));

let calls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = (...args) => {
  calls++;
  return realFetch(...args);
};

const rows: string[] = [];
const samples: string[] = [];
const times: number[] = [];
let valid = 0;
let clean = 0;
let firstTry = 0;
for (const [id, item] of Object.entries(CASES))
  for (let run = 1; run <= RUNS; run++) {
    const facts = buildFacts(item.offer, item.promotion, [...item.related]);
    calls = 0;
    const start = performance.now();
    const result = await generateExperimentCreative(item.brief, facts);
    const ms = Math.round(performance.now() - start);
    times.push(ms);
    const issues = result.ok ? result.issues : [];
    if (result.ok) valid++;
    if (result.ok && !issues.length) clean++;
    if (result.ok && !issues.length && calls === 1) firstTry++;
    rows.push(
      `| ${id} | ${run} | ${result.ok ? "yes" : `no (${result.reason})`} | ${result.ok ? (issues.length ? issues.map((i) => `${i.field}: ${i.message}`).join(" ") : "passed") : "-"} | ${calls} | ${ms} |`,
    );
    if (result.ok && run === 1)
      samples.push(
        `### ${id}\n\n- A (${result.draft.variantA.angle}): ${result.draft.variantA.text}\n- B (${result.draft.variantB.angle}): ${result.draft.variantB.text}\n- Hypothesis: ${result.draft.hypothesis}`,
      );
    await pause();
  }
times.sort((a, b) => a - b);
const total = times.length;
writeFileSync(
  REPORT,
  `# Creative assistant: live evaluation

Written by \`tests/evaluation/run-creative-live.ts\` on ${new Date().toISOString().slice(0, 10)}. Synthetic products only.

- Model: \`${process.env.LLM_MODEL}\`, prompt \`${PROMPT_VERSION}\`
- Usable structured output: ${valid} of ${total}
- Passed every rule check: ${clean} of ${total} (${firstTry} on the first call)
- Time per draft, including a retry: median ${times[Math.floor(total / 2)]} ms, slowest ${times[total - 1]} ms

"Passed" means the rules found nothing to correct. The rules recognise numbers, prices, codes, links,
deadlines and a list of claims. They do not prove a sentence true, so a manager reviews every message.

| Case | Run | Usable | Rule checks | Calls | ms |
| --- | --- | --- | --- | --- | --- |
${rows.join("\n")}

## Sample output (first run)

${samples.join("\n\n")}
`,
);
console.log(
  `${valid}/${total} usable, ${clean}/${total} passed, report: ${REPORT}`,
);
