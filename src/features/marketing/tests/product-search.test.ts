import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  offers: vi.fn(),
  discovery: vi.fn(),
  db: {
    product: { findUnique: vi.fn() },
    marketingProductEmbedding: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));
vi.mock("@/server/db", () => ({ db: mocks.db }));
vi.mock("../server/session", () => ({ checkMarketingManager: mocks.session }));
vi.mock("@/features/marketplace/server", () => ({
  listDiscoveryOffers: mocks.offers,
}));
vi.mock("@/features/search-recommendations/server", () => ({
  handleDiscoveryRequest: mocks.discovery,
}));

import "@/features/search-recommendations/server"; // mocked; loaded here, not inside a timed test
import { draftCampaignRecommendationHandler } from "../server/actions/draft-campaign-recommendation";
import { embedTexts } from "../server/ai/embed-texts";
import { loadProductVectors } from "../server/campaigns/product-embeddings";
import { judgeSearches } from "../utils/recommendation-checks";
import {
  fuseRanks,
  productText,
  searchProducts,
  takeInTurn,
  wordIndex,
  wordsOf,
} from "../utils/product-search";

const product = (productId: string, name: string, description = "") => ({
  productId,
  name,
  category: "sports-outdoors",
  attributes: { Material: "Wool" } as Record<string, string>,
  description,
});
const boots = product("boots", "Hiking Boot");
const socks = product("socks", "Walking Socks");
const lamp = product("lamp", "Table Lamp");
const cable = product("cable", "HDMI Cable");

describe("scoring", () => {
  it("describes a product the same way whatever the order of its details", () => {
    const text = productText({
      ...socks,
      attributes: { Size: "M", Material: "Wool" },
      description: "Warm.",
    });
    expect(text).toBe(
      "Walking Socks. sports outdoors. Material: Wool. Size: M. Warm.",
    );
    expect(
      productText({
        ...socks,
        attributes: { Material: "Wool", Size: "M" },
        description: "Warm.",
      }),
    ).toBe(text);
  });

  it("compares words without case, accents lost or a plural s", () => {
    expect(wordsOf("Trekking POLES, Glass & Käse")).toEqual([
      "trekking",
      "pole",
      "glass",
      "käse",
    ]);
  });

  it("BM25 prefers rare words and short texts, and gives 0 without a common word", () => {
    const score = wordIndex([
      "wool socks",
      "wool socks with a very long text about many other things",
      "wool scarf",
      "wool hat",
    ]);
    const [short, long, scarf] = score("socks");
    expect(short).toBeGreaterThan(long);
    expect(scarf).toBe(0);
    const both = score("wool scarf");
    expect(both[2]).toBeGreaterThan(both[0]);
  });

  it("rank fusion puts products first that both searches find", () => {
    const [first, both, none] = fuseRanks([0.9, 0.8, 0], [0, 3, 0]);
    expect(both).toBeGreaterThan(first);
    expect(first).toBeGreaterThan(0);
    expect(none).toBe(0);
  });

  it("gives every search a turn and each product one place", () => {
    expect(takeInTurn([["a", "b", "c"], ["a", "d"], []], 3)).toEqual([
      "a",
      "b",
      "d",
    ]);
  });

  it("finds a product by meaning, and by words when it has no vector", () => {
    const vectors = new Map([
      ["socks", [1, 0]],
      ["lamp", [0, 1]],
    ]);
    const find = (text: string) =>
      searchProducts(
        [lamp, cable, socks],
        vectors,
        [{ text, vector: [1, 0] }],
        2,
      ).map((p) => p.productId);
    expect(find("warm stockings")[0]).toBe("socks");
    expect(find("hdmi")).toContain("cable");
  });

  it("works with an empty catalog", () => {
    expect(
      searchProducts([], new Map(), [{ text: "socks", vector: [1] }]),
    ).toEqual([]);
  });
});

describe("the AI's searches", () => {
  it("keeps different, short texts and at most 6", () => {
    const searches = ["Socks", " socks ", 5, "", "x".repeat(90), "b", "c", "d"];
    expect(judgeSearches({ searches }).value).toEqual(["socks", "b", "c", "d"]);
    expect(judgeSearches({ searches: [..."abcdefgh"] }).value).toHaveLength(6);
  });

  it.each([undefined, {}, { searches: "socks" }, { searches: ["socks"] }])(
    "does not use %j",
    (answer) => expect(judgeSearches(answer).value).toBeNull(),
  );
});

/** Socks and searches for socks point one way, everything else another. */
const vectorOf = (text: string) => (/sock/i.test(text) ? [3, 0, 4] : [0, 2, 0]);
const fetchMock = vi.fn();
let chat: unknown[] = [];
let embeddingStatus = 200;
type Sent = { input: string[]; messages: { content: string }[] };
const sentTo = (operation: string): Sent[] =>
  fetchMock.mock.calls
    .filter(([url]) => String(url).endsWith(operation))
    .map(([, init]) => JSON.parse(init.body));

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  chat = [];
  embeddingStatus = 200;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(async (url: string, init: { body: string }) => {
    if (url.endsWith("/embeddings")) {
      const { input } = JSON.parse(init.body) as Sent;
      const data = input.map((text, index) => ({
        index,
        embedding: vectorOf(text),
      }));
      // The order of the answer is not guaranteed.
      return Response.json(
        { data: data.reverse() },
        { status: embeddingStatus },
      );
    }
    const answer = chat.shift();
    return typeof answer === "number"
      ? Response.json({}, { status: answer })
      : Response.json({
          choices: [{ message: { content: JSON.stringify(answer) } }],
        });
  });
  vi.stubEnv("LLM_API_KEY", "secret-key");
  vi.stubEnv("LLM_BASE_URL", "https://llm.test/v1");
  vi.stubEnv("LLM_MODEL", "test-model");
  vi.stubEnv("EMBEDDING_MODEL", "test-embedding");
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.db.marketingProductEmbedding.findMany.mockResolvedValue([]);
});

/** What the last draft stored. */
const storedRows = () =>
  mocks.db.marketingProductEmbedding.createMany.mock.calls.flatMap(
    ([{ data }]) => data,
  );

describe("product vectors", () => {
  it("have length 1 and keep the order of the texts", async () => {
    expect(await embedTexts(["socks", "lamp"])).toEqual([
      [0.6, 0, 0.8],
      [0, 1, 0],
    ]);
  });

  it("are stored, and only new or changed products are embedded again", async () => {
    await loadProductVectors([socks, lamp]);
    expect(sentTo("/embeddings")).toHaveLength(1);
    const rows = storedRows();
    expect(rows.map((row) => row.productId)).toEqual(["socks", "lamp"]);

    fetchMock.mockClear();
    mocks.db.marketingProductEmbedding.findMany.mockResolvedValue(rows);
    const changed = { ...lamp, description: "Now dimmable." };
    const vectors = await loadProductVectors([socks, changed, cable]);
    expect(sentTo("/embeddings")[0].input).toEqual(
      [changed, cable].map(productText),
    );
    expect([...vectors.keys()].sort()).toEqual(["cable", "lamp", "socks"]);

    fetchMock.mockClear();
    await loadProductVectors([socks]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("embeds a big catalog in parts, a limited number per draft", async () => {
    const many = Array.from({ length: 950 }, (_, i) =>
      product(`p${i}`, `Thing ${i}`),
    );
    expect((await loadProductVectors(many)).size).toBe(400);
    expect(sentTo("/embeddings").map(({ input }) => input.length)).toEqual([
      100, 100, 100, 100,
    ]);
  });

  it("does without new vectors when the provider fails", async () => {
    embeddingStatus = 500;
    expect((await loadProductVectors([socks])).size).toBe(0);
    expect(storedRows()).toEqual([]);
  });
});

describe("POST /campaigns/ai-recommendations with the product search", () => {
  const searches = { searches: ["hiking socks", "backpack", "water bottle"] };
  const choice = {
    recommendations: [
      { id: "P1", name: "Walking Socks", fit: 5, reason: "Same hikes" },
    ],
  };
  const text = { message: "Out on the trail, these go well with your boots." };
  const offer = (item: typeof socks, availability = "in_stock") => ({
    ...item,
    categorySlug: item.category,
    availability,
  });

  beforeEach(() => {
    mocks.session.mockResolvedValue({ ok: true });
    mocks.db.product.findUnique.mockResolvedValue({
      name: boots.name,
      attributes: boots.attributes,
      category: { slug: boots.category },
    });
    mocks.offers.mockResolvedValue([
      offer(boots),
      offer(lamp),
      offer(cable),
      offer(product("sold", "Sold Out Socks"), "out_of_stock"),
      offer(socks),
    ]);
    mocks.discovery.mockImplementation(async () =>
      Response.json({ data: { items: [] } }),
    );
  });

  async function draft() {
    const response = await draftCampaignRecommendationHandler(
      new Request("http://localhost/api", {
        method: "POST",
        body: JSON.stringify({
          sourceProductId: "boots",
          subject: "Winter",
          body: "Get outside.",
        }),
      }),
    );
    return { status: response.status, data: (await response.json()).data };
  }
  /** The products of the choice request, in order. */
  const listed = (request: number) =>
    sentTo("/chat/completions")[request].messages.at(-1)!.content;

  it("searches for what an owner needs and lets the AI choose from the results", async () => {
    chat = [searches, choice, text];
    const { status, data } = await draft();
    expect(status).toBe(200);
    expect(data).toMatchObject({
      products: [{ productId: "socks" }],
      searchedFor: searches.searches,
    });
    const list = listed(1);
    expect(list.indexOf("Walking Socks")).toBeLessThan(
      list.indexOf("Table Lamp"),
    );
    expect(list).not.toContain("Sold Out Socks");
    expect(storedRows().map((row) => row.productId)).not.toContain("boots");
    expect(sentTo("/embeddings").at(-1)!.input[0]).toMatch(
      /^Instruct: .+\nQuery: hiking socks$/,
    );
  });

  it("puts products bought together first", async () => {
    mocks.discovery.mockImplementation(async (kind: string) =>
      Response.json({
        data: {
          items:
            kind === "also-bought"
              ? [{ productId: "cable", name: "HDMI Cable" }]
              : [],
        },
      }),
    );
    chat = [searches, choice, text];
    await draft();
    const list = listed(1);
    expect(list.indexOf("HDMI Cable")).toBeLessThan(
      list.indexOf("Walking Socks"),
    );
  });

  it.each([
    ["no embedding model is set", () => vi.stubEnv("EMBEDDING_MODEL", ""), []],
    ["the AI names no needs", () => {}, [{ searches: [] }]],
    ["the AI cannot be reached for the needs", () => {}, [500]],
    ["embedding fails", () => (embeddingStatus = 500), [searches]],
    [
      "the stored vectors cannot be read",
      () =>
        mocks.db.marketingProductEmbedding.findMany.mockRejectedValue(
          new Error("down"),
        ),
      [searches],
    ],
  ])("uses the rules when %s", async (_, arrange, first) => {
    arrange();
    chat = [...first, choice, text];
    const { status, data } = await draft();
    expect(status).toBe(200);
    expect(data).toMatchObject({
      products: [{ productId: "socks" }],
      searchedFor: [],
    });
  });
});
