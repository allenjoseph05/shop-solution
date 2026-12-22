import type { Fact } from "./experiment-creative";

// Rules shared by the AI assistants for experiments (MAR-71) and campaign recommendations (MAR-72).

const LINK =
  /https?:|www\.|<[^>]*>|\S@\S|\b[\w-]+\.(?:com|net|org|de|eu|io|shop|store|info)\b/i;
const MONEY = /[%€$£]|\b(?:eur|euros?|usd|dollars?|percent|prozent|cents?)\b/i;
const CODE_WORD =
  /\b(?:promo ?codes?|discount codes?|codes?|vouchers?|coupons?|gutschein\w*)\b/i;
const CODE_TOKEN = /\b(?=[A-Z0-9-]*[A-Z])(?=[A-Z0-9-]*\d)[A-Z0-9-]{4,}\b/g;
const TIME =
  /\b(?:last chance|limited time|hurry|today only|only today|this week(?:end)? only|while stocks last|(?:ends?|until|expires?) (?:soon|today|tonight|tomorrow|midnight|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\d)|(?:only|just) \d+ left|\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.(?:\d{2,4})?|\d{1,2}(?:st|nd|rd|th)?\.? (?:january|february|march|april|may|june|july|august|september|october|november|december))\b/i;
const DISCOUNT =
  /\b(?:sale|discount(?:s|ed)?|deals?|bargains?|reduced|half[- ]price|on offer|special offer|rabatt|savings|save (?:money|big|now|up)|cheap(?:er|est)?|lowest)\b/i;
const FREE = /\bfree (?:shipping|delivery|gift|returns?|trial)\b|\bfor free\b/i;
const NUMBER_WORD =
  /\b(?:ten|twenty|thirty|forty|fifty|sixty|ninety|hundred|thousand|million)\b/gi;
// Claims a shop must be able to prove: allowed only when a fact says the same.
const PROVABLE = [
  "warranty",
  "guarantee",
  "garantie",
  "returns",
  "shipping",
  "delivery",
  "in stock",
  "certified",
  "organic",
  "eco-friendly",
  "sustainable",
  "recycled",
  "vegan",
  "waterproof",
  "handmade",
  "award",
  "best-sell",
  "bestsell",
  "best sell",
  "top-rated",
  "top rated",
  "number one",
  "clinically",
  "lifetime",
  "limited edition",
];

/** The numbers in a text, with a decimal point. */
export const numbers = (value: string) =>
  (value.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, "."));

/**
 * Finds claims in AI text that no fact supports, as far as rules can recognise them. It cannot prove a
 * sentence true, so a manager still reads every text.
 */
export function checkClaims(text: string, facts: Fact[]): string[] {
  const all = facts.map((fact) => fact.text).join("\n");
  const lower = text.toLowerCase();
  const allLower = all.toLowerCase();
  const hasPromotion = facts.some((fact) => fact.kind === "promotion");
  // A seller's description may contain a made-up code, so it does not vouch for one.
  const modelNames = facts
    .filter((fact) => fact.kind !== "description")
    .map((fact) => fact.text)
    .join("\n");
  const issues: string[] = [];
  if (LINK.test(text)) issues.push("Remove links, email addresses and HTML.");
  if (MONEY.test(text))
    issues.push(
      "Remove prices and percentages. The page shows the live price and promotion.",
    );
  if (CODE_WORD.test(text)) issues.push("Remove the discount code.");
  for (const token of new Set(text.match(CODE_TOKEN) ?? []))
    if (!modelNames.includes(token))
      issues.push(`"${token}" looks like a code and is not in the facts.`);
  if (TIME.test(text)) issues.push("Remove deadlines, dates and urgency.");
  if (!hasPromotion && DISCOUNT.test(text))
    issues.push("It mentions a discount, but no promotion is chosen.");
  if (FREE.test(text)) issues.push("Remove the promise of something free.");
  const supported = new Set(numbers(all));
  for (const number of new Set(numbers(text)))
    if (!supported.has(number))
      issues.push(`The number ${number} is not in the facts.`);
  for (const word of new Set(lower.match(NUMBER_WORD) ?? []))
    if (!allLower.includes(word))
      issues.push(`The number "${word}" is not in the facts.`);
  for (const claim of PROVABLE)
    if (lower.includes(claim) && !allLower.includes(claim))
      issues.push(`The claim "${claim}" is not in the facts.`);
  return issues;
}
