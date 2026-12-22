import { AsyncLocalStorage } from "node:async_hooks";
import { writeFileSync } from "node:fs";
import { embeddingVersion } from "../../server/embed-texts";
import { generateCampaignRecommendation } from "../../server/generate-campaign-recommendation";
import { searchCatalog } from "../../server/search-catalog";
import { MAX_RECOMMENDATIONS } from "../../utils/campaign-personalisation";
import {
  MAX_CANDIDATES,
  RECOMMENDATION_PROMPT_VERSION,
  selectCandidates,
  standardMessage,
  toCandidates,
  type CatalogProduct,
} from "../../utils/campaign-recommendation";
import { MAX_SHORTLIST } from "../../utils/product-search";
import { embedProducts } from "./embed-products";
import { BIG_CATALOG } from "./other-products";
import {
  CATALOG,
  CHECK_CASES,
  EMAIL,
  RECOMMENDATION_CASES,
  type RecommendationCase,
} from "./recommendation-cases";

// Runs the configured models on the made-up purchases and writes the report (MAR-72, MAR-73). The rules and
// the product search are compared on a small and a bigger catalog. From the repo root:
//   node --env-file=.env --conditions=react-server --import tsx src/features/marketing/tests/evaluation/run-recommendation-live.ts

// "tuning" (default) while changing the prompt, "check" to test it on purchases it was not tuned on.
const SET = process.argv[2] === "check" ? "check" : "tuning";
const ABOUT_SET = {
  tuning:
    "The prompt was improved with these purchases, so expect slightly worse results on others.",
  check:
    "The prompt was not tuned on these purchases, but two earlier versions were run on them, so they are not completely unseen.",
};
const REPORT = `src/features/marketing/docs/recommendation-evaluation-${SET}.md`;
const SETUPS = [
  { label: "Rules", catalog: CATALOG, search: false },
  { label: "Search", catalog: CATALOG, search: true },
  { label: "Rules", catalog: BIG_CATALOG, search: false },
  { label: "Search", catalog: BIG_CATALOG, search: true },
].map((setup) => ({
  ...setup,
  name: `${setup.label}, ${setup.catalog.length} products`,
}));
// The provider allows one request per second; an answer takes two, with the search four.
const START_EVERY_MS = 3_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Like Search's "similar": the same category, then shared details. The sample catalog has no orders. */
function similar(source: CatalogProduct) {
  const shared = (product: CatalogProduct) =>
    Object.entries(source.attributes).filter(
      ([key, value]) => product.attributes[key] === value,
    ).length;
  return CATALOG.filter(
    (p) => p.category === source.category && p.productId !== source.productId,
  )
    .sort((a, b) => shared(b) - shared(a))
    .map((p) => p.productId);
}

const score = (names: string[], { best, fits }: RecommendationCase) => ({
  fitting: names.filter((n) => best.includes(n) || fits.includes(n)).length,
  hasBest: names.some((n) => best.includes(n)),
});

const counter = new AsyncLocalStorage<{ calls: number }>();
const realFetch = globalThis.fetch;
globalThis.fetch = (...args) => {
  counter.getStore()!.calls++;
  return realFetch(...args);
};

const vectors = await embedProducts(BIG_CATALOG);
const loadVectors = async () => vectors;

const cases = Object.entries(
  SET === "check" ? CHECK_CASES : RECOMMENDATION_CASES,
).map(([name, item]) => {
  const known = CATALOG.find((p) => p.name === item.purchased);
  if (!known) throw new Error(`Not in the sample catalog: ${item.purchased}`);
  return {
    name,
    item,
    purchased: { ...known, attributes: item.attributes ?? known.attributes },
    alike: similar(known),
  };
});

/** The same steps as the route: the search, or the rules when it is off or fails. */
async function recommend(
  { item, purchased, alike }: (typeof cases)[number],
  { catalog, search }: (typeof SETUPS)[number],
) {
  const found = search
    ? await searchCatalog(purchased, catalog, loadVectors).catch(() => null)
    : null;
  const candidates = found
    ? toCandidates(found.products, [])
    : selectCandidates(purchased.productId, catalog, {
        boughtTogether: [],
        similar: alike.slice(0, 10),
      });
  const result = await generateCampaignRecommendation(
    item.email ?? EMAIL,
    purchased,
    candidates,
  );
  return { result, fellBack: search && !found };
}

counter.enterWith({ calls: 0 });
const runs = await Promise.all(
  cases
    .flatMap((entry) => SETUPS.map((setup) => ({ entry, setup })))
    .map(async ({ entry, setup }, index) => {
      await sleep(index * START_EVERY_MS);
      const count = { calls: 0 };
      const start = performance.now();
      const answer = await counter.run(count, () => recommend(entry, setup));
      const ms = Math.round(performance.now() - start);
      return { ...entry, setup, ...count, ms, ...answer };
    }),
);

const percent = (part: number, all: number) =>
  `${part} of ${all} (${all ? Math.round((100 * part) / all) : 0} %)`;
/** One line of the summary: how many products fit, and how many lists have an obvious match. */
const line = (
  name: string,
  lists: { names: string[]; item: RecommendationCase }[],
) => {
  const scores = lists.map(({ names, item }) => score(names, item));
  const picks = lists.reduce((sum, { names }) => sum + names.length, 0);
  const fitting = scores.reduce((sum, s) => sum + s.fitting, 0);
  const best = scores.filter((s) => s.hasBest).length;
  return `| ${name} | ${percent(fitting, picks)} | ${percent(best, lists.length)} |`;
};
const namesOf = ({ result }: (typeof runs)[number]) =>
  result.ok ? result.products.map((p) => p.name) : [];

const summary = [
  "| Shortlist from | Chosen products that fit | Lists with an obvious match |",
  "| --- | --- | --- |",
  ...SETUPS.map((setup) =>
    line(
      setup.name,
      runs
        .filter((run) => run.setup === setup)
        .map((run) => ({ names: namesOf(run), item: run.item })),
    ),
  ),
  line(
    "No AI: Search's similar products",
    cases.map(({ alike, item }) => ({
      names: alike
        .slice(0, MAX_RECOMMENDATIONS)
        .map((id) => CATALOG.find((p) => p.productId === id)!.name),
      item,
    })),
  ),
].join("\n");
const rows = runs.map((run) => {
  const names = namesOf(run);
  const { fitting, hasBest } = score(names, run.item);
  const chosen = run.result.ok
    ? names.join(", ") || "none"
    : `- (${run.result.reason})`;
  return `| ${run.name} | ${run.setup.name}${run.fellBack ? " (fell back to rules)" : ""} | ${chosen} | ${fitting} of ${names.length} | ${hasBest ? "yes" : "no"} | ${run.calls} |`;
});
const samples = runs.flatMap(({ setup, item, result }) =>
  setup === SETUPS[1] && result.ok && result.message
    ? [`- **${item.purchased}:** ${result.message}`]
    : [],
);
const usable = runs.filter(({ result }) => result.ok);
const ownText = usable.filter(
  ({ result, item }) =>
    result.ok &&
    result.message &&
    result.message !== standardMessage(item.purchased),
).length;
const times = (search: boolean) => {
  const all = runs
    .filter(({ setup }) => setup.search === search)
    .map(({ ms }) => ms)
    .sort((a, b) => a - b);
  return `median ${all[Math.floor(all.length / 2)]} ms, slowest ${all.at(-1)} ms`;
};
writeFileSync(
  REPORT,
  `# Campaign recommendations: live evaluation

Written by \`tests/evaluation/run-recommendation-live.ts\` on ${new Date().toISOString().slice(0, 10)}. Made-up purchases, no customer data. The small
catalog is Marketplace's sample catalog, the bigger one adds made-up products that fit no purchase. The fitting products
per case were written down before the model ran ([cases](../tests/evaluation/recommendation-cases.ts)); that is one person's
judgement, not sales data. ${ABOUT_SET[SET]}

- Models: \`${process.env.LLM_MODEL}\` with prompt \`${RECOMMENDATION_PROMPT_VERSION}\`, embeddings \`${embeddingVersion()}\`
- The rules (MAR-72) give the AI up to ${MAX_CANDIDATES} products, the search (MAR-73) ${MAX_SHORTLIST}
- Usable answers: ${percent(usable.length, runs.length)}. Searches that fell back to the rules: ${runs.filter((run) => run.fellBack).length}
- Texts by the AI that passed every check: ${percent(ownText, usable.length)}; the others got the standard sentence
- Time with rules: ${times(false)}. With the search: ${times(true)}. Stored product embeddings are not counted

${summary}

Every setup ran once per purchase, so differences of a few products can be chance. The checks recognise unknown products,
prices, codes, links, deadlines, greetings, named products and a list of claims. They do not judge taste or prove a sentence
true, so a manager reviews every group.

| Case | Shortlist from | Chosen | Fit | Obvious match | Calls |
| --- | --- | --- | --- | --- | --- |
${rows.join("\n")}

## Texts (search, small catalog)

${samples.join("\n")}
`,
);
console.log(
  summary,
  `\n${usable.length}/${runs.length} usable, report: ${REPORT}`,
);
