import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MarketplaceError extends Error {
    constructor(readonly status: number) {
      super("Marketplace");
    }
  }
  return {
    MarketplaceError,
    getOffer: vi.fn(),
    listDiscoveryOffers: vi.fn(),
    discovery: vi.fn(),
    promotions: vi.fn(),
    generate: vi.fn(),
    session: vi.fn(),
    db: {
      category: { findMany: vi.fn() },
      marketingExperiment: { create: vi.fn(), findUnique: vi.fn() },
      marketingExperimentVisitor: { upsert: vi.fn() },
    },
  };
});
vi.mock("@/server/db", () => ({ db: mocks.db }));
vi.mock("@/features/marketplace/server", () => ({
  getOffer: mocks.getOffer,
  listDiscoveryOffers: mocks.listDiscoveryOffers,
  MarketplaceError: mocks.MarketplaceError,
}));
vi.mock("@/features/search-recommendations/server", () => ({
  handleDiscoveryRequest: mocks.discovery,
}));
vi.mock("../server/repositories/promotion-repository", () => ({
  listActivePromotions: mocks.promotions,
}));
vi.mock("../server/generate-experiment-creative", () => ({
  generateExperimentCreative: mocks.generate,
}));
vi.mock("../server/session", () => ({ checkMarketingManager: mocks.session }));
vi.mock("../server/actions/check-public-rate-limit", () => ({
  checkPublicRateLimit: async () => null,
}));

import { assignExperimentVariantHandler } from "../server/actions/assign-experiment-variant";
import { createExperimentHandler } from "../server/actions/create-experiment";
import { draftExperimentCreativeHandler } from "../server/actions/draft-experiment-creative";
import { listExperimentOffersHandler } from "../server/actions/list-experiment-offers";

const url = "http://localhost/api/v1/marketing/experiments";
const post = (body: unknown) =>
  new Request(url, { method: "POST", body: JSON.stringify(body) });
const offer = {
  offerId: "o1",
  productId: "p1",
  name: "Steel bottle 750 ml",
  description: "Keeps drinks cold for 24 hours.",
  categorySlug: "outdoor",
  attributes: {},
  priceMinor: 1990,
  maximumPriceMinor: 1990,
  currency: "EUR",
  availability: "in_stock",
  images: [{ imageKey: "k", imageUrl: "https://img.test/1.jpg" }],
};
const promotion = {
  id: "promo1",
  name: "Outdoor weeks",
  type: "percent",
  value: "10",
  validFrom: new Date("2020-01-01"),
  validTo: null,
  active: true,
  productIds: [],
  categoryIds: ["c1"],
};
const brief = { offerId: "o1", objective: "More carts", tone: "friendly" };
const texts = {
  variantA: "Cold drinks for 24 hours.",
  variantB: "Your steel companion for every hike.",
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ ok: true });
  mocks.getOffer.mockResolvedValue(offer);
  mocks.promotions.mockResolvedValue([promotion]);
  mocks.db.category.findMany.mockResolvedValue([{ id: "c1", slug: "outdoor" }]);
  mocks.db.marketingExperiment.create.mockImplementation(async ({ data }) => ({
    id: "e1",
    ...data,
  }));
  mocks.discovery.mockImplementation(async () =>
    Response.json({ data: { items: [{ name: "Bottle brush" }] } }),
  );
  mocks.generate.mockResolvedValue({
    ok: true,
    issues: [],
    draft: {
      variantA: { text: texts.variantA, angle: "Benefit", factIds: ["F2"] },
      variantB: { text: texts.variantB, angle: "Occasion", factIds: ["F1"] },
      hypothesis: "The benefit wins.",
    },
  });
});

async function draft(body: object = brief) {
  const response = await draftExperimentCreativeHandler(post(body));
  return { status: response.status, body: await response.json() };
}

async function approve(change: object = {}, creative: object = {}) {
  const { body } = await draft();
  const response = await createExperimentHandler(
    post({
      name: "Bottle",
      ...texts,
      creative: {
        ...brief,
        hypothesis: body.data.hypothesis,
        factsVersion: body.data.factsVersion,
        evidenceA: body.data.variantA.evidence,
        evidenceB: body.data.variantB.evidence,
        ...creative,
      },
      ...change,
    }),
  );
  return { status: response.status, body: await response.json() };
}

describe("choosing a product", () => {
  it("lists public offers by name with the promotions that apply", async () => {
    mocks.listDiscoveryOffers.mockResolvedValue([
      offer,
      { ...offer, offerId: "o2", name: "Lamp", categorySlug: "home" },
    ]);
    const all = await listExperimentOffersHandler(new Request(`${url}/offers`));
    const [lamp, bottle] = (await all.json()).data;
    expect(mocks.listDiscoveryOffers).toHaveBeenCalledWith("public");
    expect(lamp).toMatchObject({ name: "Lamp", promotions: [] });
    expect(bottle).toMatchObject({
      price: 19.9,
      promotions: [{ promotionId: "promo1", label: "10 % off" }],
    });
    const found = await listExperimentOffersHandler(
      new Request(`${url}/offers?q=BOTTLE`),
    );
    expect((await found.json()).data).toHaveLength(1);
    mocks.listDiscoveryOffers.mockResolvedValue([
      offer,
      { ...offer, offerId: "o2", productId: "lamp-7", name: "Lamp" },
    ]);
    const byId = await listExperimentOffersHandler(
      new Request(`${url}/offers?q=LAMP-7`),
    );
    expect((await byId.json()).data).toMatchObject([{ productId: "lamp-7" }]);
  });

  it("says so when the catalog is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listDiscoveryOffers.mockRejectedValue(new Error("down"));
    const response = await listExperimentOffersHandler(
      new Request(`${url}/offers`),
    );
    expect(response.status).toBe(503);
  });
});

describe("drafting", () => {
  it("returns two messages, a hypothesis and the facts behind them", async () => {
    const { status, body } = await draft({ ...brief, promotionId: "promo1" });
    expect(status).toBe(200);
    expect(body.data).toMatchObject({
      variantA: { text: texts.variantA, evidence: ["F2"] },
      variantB: { text: texts.variantB },
      hypothesis: "The benefit wins.",
      promotion: { name: "Outdoor weeks" },
    });
    expect(body.data.facts.map((f: { kind: string }) => f.kind)).toEqual([
      "name",
      "description",
      "category",
      "promotion",
      "related",
    ]);
    expect(mocks.db.marketingExperiment.create).not.toHaveBeenCalled();
  });

  it("works without recommendations", async () => {
    mocks.discovery.mockRejectedValue(new Error("down"));
    expect((await draft()).status).toBe(200);
  });

  it.each([
    ["contact details", { ...brief, objective: "Write to anna@example.org" }],
    ["an unknown tone", { ...brief, tone: "angry" }],
    ["no product", { ...brief, offerId: "" }],
  ])("refuses %s before calling the model", async (_label, body) => {
    expect((await draft(body)).status).toBe(400);
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it("refuses a product that is no longer public and an ended promotion", async () => {
    expect(
      (await draft({ ...brief, promotionId: "ended" })).body.error.code,
    ).toBe("promotion_not_eligible");
    mocks.getOffer.mockRejectedValue(new mocks.MarketplaceError(404));
    expect((await draft()).status).toBe(404);
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it("answers 503 when the model or the catalog is unavailable", async () => {
    mocks.generate.mockResolvedValue({ ok: false, reason: "not_configured" });
    expect((await draft()).body.error.code).toBe("ai_unavailable");
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getOffer.mockRejectedValue(new Error("down"));
    expect((await draft()).body.error.code).toBe("catalog_unavailable");
  });

  it("needs a manager", async () => {
    mocks.session.mockResolvedValue({ ok: false, status: 403 });
    expect((await draft()).status).toBe(403);
    expect(mocks.getOffer).not.toHaveBeenCalled();
  });
});

describe("approving", () => {
  it("stores the edited texts with their provenance", async () => {
    const { status } = await approve({ variantB: "Made of steel for hikes." });
    expect(status).toBe(201);
    expect(mocks.db.marketingExperiment.create.mock.calls[0][0].data).toEqual({
      name: "Bottle",
      variantA: texts.variantA,
      variantB: "Made of steel for hikes.",
      percentA: 50,
      offerId: "o1",
      promotionId: undefined,
      hypothesis: "The benefit wins.",
      creative: expect.objectContaining({
        promptVersion: "experiment-creative-1",
        objective: "More carts",
        evidenceA: ["F2"],
        facts: expect.arrayContaining([
          { id: "F2", kind: "description", text: offer.description },
        ]),
      }),
    });
  });

  it("checks edited texts again on the server", async () => {
    const { status, body } = await approve({ variantA: "Now 50% off!" });
    expect(status).toBe(422);
    expect(body.error.fieldErrors.variantA.length).toBeGreaterThan(0);
    expect(mocks.db.marketingExperiment.create).not.toHaveBeenCalled();
  });

  it("refuses unknown evidence and facts that changed", async () => {
    expect((await approve({}, { evidenceA: ["F99"] })).status).toBe(409);
    expect((await approve({}, { factsVersion: "old" })).body.error.code).toBe(
      "facts_changed",
    );
    expect(mocks.db.marketingExperiment.create).not.toHaveBeenCalled();
  });

  it("still creates an experiment written by hand, without the catalog", async () => {
    const response = await createExperimentHandler(
      post({ name: "By hand", variantA: "10% off", variantB: "New" }),
    );
    expect(response.status).toBe(201);
    expect(mocks.getOffer).not.toHaveBeenCalled();
    expect(mocks.db.marketingExperiment.create).toHaveBeenCalledWith({
      data: {
        name: "By hand",
        variantA: "10% off",
        variantB: "New",
        percentA: 50,
      },
    });
  });
});

describe("showing", () => {
  const assign = () =>
    assignExperimentVariantHandler(
      new Request(`${url}/e1/assignment?visitorId=visitor-1`),
      { params: Promise.resolve({ id: "e1" }) },
    );
  beforeEach(() => {
    mocks.db.marketingExperiment.findUnique.mockResolvedValue({
      id: "e1",
      ...texts,
      percentA: 50,
      offerId: "o1",
      promotionId: "promo1",
    });
    mocks.db.marketingExperimentVisitor.upsert.mockResolvedValue({
      variant: "A",
    });
  });

  it("adds the live product and promotion to the variant", async () => {
    expect((await (await assign()).json()).data).toMatchObject({
      variant: "A",
      text: texts.variantA,
      product: { name: offer.name, price: 19.9, productUrl: "/products/p1" },
      promotion: { label: "10 % off" },
    });
  });

  it("shows nothing and counts no visitor once the product or promotion is gone", async () => {
    mocks.promotions.mockResolvedValue([]);
    expect((await assign()).status).toBe(409);
    mocks.getOffer.mockRejectedValue(new mocks.MarketplaceError(404));
    expect((await assign()).status).toBe(409);
    expect(mocks.db.marketingExperimentVisitor.upsert).not.toHaveBeenCalled();
  });
});
