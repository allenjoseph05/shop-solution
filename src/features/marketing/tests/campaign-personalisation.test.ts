import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../server/session", () => ({ checkMarketingManager: vi.fn() }));
const { db, discovery, getProduct } = vi.hoisted(() => ({
  db: {
    marketingCampaign: {
      updateMany: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    newsletterSubscriber: { findMany: vi.fn() },
    order: { findMany: vi.fn() },
    marketingOutboxEmail: { createMany: vi.fn() },
    $transaction: vi.fn(),
  },
  discovery: vi.fn(),
  getProduct: vi.fn(),
}));
vi.mock("@/server/db", () => ({ db }));
vi.mock("@/features/search-recommendations/server", () => ({
  handleDiscoveryRequest: discovery,
}));

vi.mock("@/features/marketplace/server", () => ({
  getProduct,
  MarketplaceError: class extends Error {
    status = 404;
  },
}));

import { MarketplaceError } from "@/features/marketplace/server";
import "@/features/search-recommendations/server"; // mocked; loaded here, not inside a timed test
import { campaignInputSchema } from "../schemas/campaign.schema";
import { sendCampaign } from "../server/actions/send-campaign";
import { sendDueCampaigns } from "../server/actions/send-due-campaigns";
import {
  firstNameOf,
  personalContent,
  recommendFor,
} from "../utils/campaign-personalisation";
import {
  emptyValues,
  isUnchanged,
  mapApiFieldErrors,
  toCampaignBody,
  validateCampaignForm,
} from "../backoffice/campaigns/campaign-form-values";

const subscribers = [
  { id: "s1", email: "anna@shop.test", token: "t1", customerId: "c-anna" },
  { id: "s2", email: "new@shop.test", token: "t2", customerId: "c-new" },
  { id: "s3", email: "guest@shop.test", token: "t3", customerId: null },
];
const accounts = [
  { customerId: "c-anna", customer: { user: { name: "Anna Berg" } } },
  { customerId: "c-new", customer: { user: { name: "https://spam.test" } } },
];
const line = (productId: string) => ({ offerItem: { productId } });
const item = (productId: string, name: string) => ({ productId, name });

const DAY = 24 * 60 * 60 * 1000;
/** An order as Prisma returns it, newest first. */
const order = (
  customerId: string,
  productIds: string[],
  change: object = {},
) => ({
  customerId,
  placedAt: new Date(Date.now() - DAY),
  shipment: null,
  payments: [],
  lines: productIds.map(line),
  ...change,
});
const forBoots = {
  sourceProductId: "boots",
  message: "Ready for the trail:",
  productIds: ["poles", "socks"],
};

function campaign(
  greetByName: boolean,
  suggestProducts: boolean,
  recommendations: (typeof forBoots)[] = [],
) {
  const options = { greetByName, suggestProducts, recommendations };
  db.marketingCampaign.findFirst.mockResolvedValue(options);
  db.marketingCampaign.findUniqueOrThrow.mockResolvedValue({
    campaignId: "c1",
    subject: "Sale",
    body: "Warm up.",
    ...options,
  });
}

async function send() {
  await sendCampaign("c1");
  const { data } = db.marketingOutboxEmail.createMany.mock.calls[0][0];
  return Object.fromEntries(
    data.map((mail: { to: string }) => [mail.to.split("@")[0], mail]),
  ) as Record<string, { body: string; htmlBody: string }>;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.$transaction.mockImplementation((work) => work(db));
  db.marketingCampaign.updateMany.mockResolvedValue({ count: 1 });
  db.newsletterSubscriber.findMany.mockImplementation(async ({ where }) =>
    where.customerId ? accounts : subscribers,
  );
  db.order.findMany.mockResolvedValue([order("c-anna", ["boots", "socks"])]);
  getProduct.mockImplementation(async (productId: string) => ({
    productId,
    name: `The ${productId}`,
    offers: [{ availability: "in_stock" }],
  }));
  discovery.mockImplementation(async () =>
    Response.json({
      data: { items: [item("socks", "Wool socks"), item("kit", "Care kit")] },
    }),
  );
});

describe("sending", () => {
  it("adds nothing and reads no customer data when both options are off", async () => {
    campaign(false, false);
    const { anna } = await send();
    expect(anna.body).not.toMatch(/Hi |Hello|might also like/);
    expect(db.newsletterSubscriber.findMany).toHaveBeenCalledTimes(1);
    expect(db.order.findMany).not.toHaveBeenCalled();
    expect(discovery).not.toHaveBeenCalled();
  });

  it("greets known customers by first name and everyone else neutrally", async () => {
    campaign(true, false);
    const mails = await send();
    expect(mails.anna.body).toContain("Hi Anna,\n\nWarm up.");
    expect(mails.new.body).toContain("Hello,\n\nWarm up.");
    expect(mails.new.body).not.toContain("spam.test");
    expect(mails.guest.body).toContain("Hello,\n\nWarm up.");
  });

  it("suggests similar products with tracked links, only to people with past orders", async () => {
    campaign(false, true);
    const mails = await send();
    expect(mails.anna.body).toContain("You might also like:\nCare kit: http");
    expect(mails.anna.body).toContain("/m/c/c1?s=s1&to=%2Fproducts%2Fkit");
    expect(mails.anna.htmlBody).toContain("s=s1&amp;to=%2Fproducts%2Fkit");
    expect(mails.anna.body).not.toContain("Wool socks"); // already bought
    expect(mails.new.body).not.toContain("might also like");
    expect(mails.guest.body).not.toContain("might also like");
    expect(db.order.findMany.mock.calls[0][0].where).toMatchObject({
      status: { not: "CANCELLED" },
      customer: { newsletter: { some: { status: "subscribed" } } },
    });
    const url = new URL(discovery.mock.calls[0][1].url);
    expect(url.searchParams.get("availability")).toBe("in_stock");
  });

  it("looks a product up once, however many customers bought it", async () => {
    campaign(false, true);
    db.order.findMany.mockResolvedValue([
      order("c-anna", ["boots"]),
      order("c-new", ["boots"]),
    ]);
    const mails = await send();
    expect(discovery).toHaveBeenCalledTimes(1);
    expect(mails.new.body).toContain("Care kit");
  });

  it.each([
    ["orders", () => db.order.findMany.mockRejectedValue(new Error("down"))],
    ["Search", () => discovery.mockRejectedValue(new Error("down"))],
    [
      "a Search error answer",
      () =>
        discovery.mockImplementation(async () =>
          Response.json({}, { status: 503 }),
        ),
    ],
  ])("still sends the rest when %s cannot be read", async (_, fail) => {
    campaign(true, true);
    fail();
    const { anna } = await send();
    expect(anna.body).toContain("Hi Anna,");
    expect(anna.body).not.toContain("might also like");
  });

  it("still sends with a neutral greeting when names cannot be read", async () => {
    campaign(true, true);
    db.newsletterSubscriber.findMany.mockImplementation(async ({ where }) => {
      if (where.customerId) throw new Error("down");
      return subscribers;
    });
    const { anna } = await send();
    expect(anna.body).toContain("Hello,");
    expect(anna.body).toContain("Care kit");
  });

  it("asks Search over its public endpoint when it runs in the campaign worker", async () => {
    vi.stubEnv("NEXT_RUNTIME", undefined);
    campaign(false, true);
    const answer = await discovery();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => answer.clone());
    discovery.mockClear();
    try {
      const { anna } = await send();
      expect(anna.body).toContain("Care kit");
      expect(discovery).not.toHaveBeenCalled();
      const url = fetchMock.mock.calls[0][0] as URL;
      expect(url.pathname).toBe("/api/v1/recommendations/similar");
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("personalises scheduled campaigns too", async () => {
    campaign(true, false);
    db.marketingCampaign.findMany.mockResolvedValue([{ campaignId: "c1" }]);
    expect(await sendDueCampaigns()).toHaveLength(1);
    const [anna] = db.marketingOutboxEmail.createMany.mock.calls[0][0].data;
    expect(anna.body).toContain("Hi Anna,");
  });
});

describe("approved recommendations", () => {
  it("sends the approved text and products to the group, without what the reader has", async () => {
    campaign(false, true, [forBoots]);
    const mails = await send();
    expect(mails.anna.body).toContain("Ready for the trail:\nThe poles: http");
    expect(mails.anna.body).not.toContain("The socks");
    expect(mails.anna.body).not.toContain("might also like");
    expect(mails.guest.body).not.toContain("Ready for the trail");
  });

  it("falls back to similar products when every approved one is gone", async () => {
    campaign(false, true, [forBoots]);
    getProduct
      .mockResolvedValueOnce({ productId: "poles", name: "P", offers: [] })
      .mockRejectedValueOnce(new MarketplaceError(404, "gone", "gone"));
    const { anna } = await send();
    expect(anna.body).toContain("You might also like:\nCare kit");
    expect(anna.body).not.toContain("Ready for the trail");
  });

  it("uses the text as it is when the campaign is sent, not as it was before the lookups", async () => {
    campaign(false, true, [forBoots]);
    const row = await db.marketingCampaign.findUniqueOrThrow();
    db.marketingCampaign.findUniqueOrThrow.mockResolvedValue({
      ...row,
      recommendations: [{ ...forBoots, message: "Corrected:" }],
    });
    expect((await send()).anna.body).toContain("Corrected:\nThe poles");
  });

  it.each([
    ["returned", { shipment: { status: "RETURNED" } }],
    ["refunded", { payments: [{ _count: { refunds: 1 } }] }],
    ["older than a year", { placedAt: new Date(Date.now() - 400 * DAY) }],
  ])(
    "gives no reason to recommend when the order was %s",
    async (_, change) => {
      campaign(false, true, [forBoots]);
      db.order.findMany.mockResolvedValue([order("c-anna", ["boots"], change)]);
      const { anna } = await send();
      expect(anna.body).not.toMatch(/Ready for the trail|might also like/);
    },
  );

  it("never offers a returned product again, but uses the purchase before it", async () => {
    campaign(false, true, [forBoots]);
    db.order.findMany.mockResolvedValue([
      order("c-anna", ["poles"], { shipment: { status: "RETURNED" } }),
      order("c-anna", ["boots"]),
    ]);
    const { anna } = await send();
    expect(anna.body).toContain("Ready for the trail:\nThe socks");
    expect(anna.body).not.toContain("The poles");
  });
});

describe("rules", () => {
  it.each([
    ["Anna Berg", "Anna"],
    ["  Zoë ", "Zoë"],
    ["Jean-Luc P", "Jean-Luc"],
    ["", null],
    [null, null],
    ["anna@shop.test", null],
    ["<b>Anna</b>", null],
    ["www.spam.test", null],
  ])("first name of %j is %j", (name, expected) => {
    expect(firstNameOf(name)).toBe(expected);
  });

  it("keeps at most 3 different products, from the newest purchase first", () => {
    const similar = new Map([
      ["new", [item("a", "A"), item("b", "B")]],
      ["old", [item("a", "A"), item("c", "C"), item("d", "D")]],
    ]);
    const purchases = {
      recent: ["new", "old"],
      bought: new Set(["new", "old"]),
    };
    expect(
      recommendFor(purchases, new Map(), similar).products?.map(
        (product) => product.productId,
      ),
    ).toEqual(["a", "b", "c"]);
  });

  it("puts the greeting before and the products after the manager's text", () => {
    const both = { greetByName: true, suggestProducts: true };
    const details = { firstName: "Anna", products: [item("kit", "Care kit")] };
    expect(personalContent("Text", both, details, (p) => p.name)).toEqual([
      "Hi Anna,",
      "Text",
      "You might also like:\nCare kit",
    ]);
    expect(personalContent("Text", both, {}, (p) => p.name)).toEqual([
      "Hello,",
      "Text",
    ]);
  });
});

describe("saving", () => {
  const text = { name: "N", subject: "S", body: "B" };
  it("accepts requests with and without the options, and only booleans", () => {
    expect(campaignInputSchema.parse(text)).toEqual(text);
    expect(
      campaignInputSchema.parse({ ...text, greetByName: true }).greetByName,
    ).toBe(true);
    expect(
      campaignInputSchema.safeParse({ ...text, greetByName: "yes" }).success,
    ).toBe(false);
  });

  it("treats a changed option as an unsaved change and saves it", () => {
    const changed = { ...emptyValues, suggestProducts: true };
    expect(isUnchanged(changed, emptyValues)).toBe(false);
    expect(toCampaignBody(changed)).toMatchObject({
      greetByName: false,
      suggestProducts: true,
    });
  });

  const own = {
    sourceProductId: "boots",
    sourceName: "Boots",
    message: " Ready: ",
    products: [{ ...item("poles", "Poles"), reason: "Same hikes" }],
  };
  const filled = {
    ...emptyValues,
    ...text,
    suggestProducts: true,
    recommendations: [own],
  };

  it("sends only the text and the product ids, and none when the option is off", () => {
    expect(toCampaignBody(filled).recommendations).toEqual([
      { sourceProductId: "boots", message: "Ready:", productIds: ["poles"] },
    ]);
    expect(campaignInputSchema.safeParse(toCampaignBody(filled)).success).toBe(
      true,
    );
    expect(
      toCampaignBody({ ...filled, suggestProducts: false }).recommendations,
    ).toEqual([]);
  });

  it.each([
    ["no text", { message: "  " }],
    ["no products", { products: [] }],
  ])("does not save a recommendation with %s", (_, change) => {
    const values = { ...filled, recommendations: [{ ...own, ...change }] };
    expect(validateCampaignForm(values).recommendations).toContain("Boots");
    expect(validateCampaignForm({ ...values, suggestProducts: false })).toEqual(
      {},
    );
  });

  it("shows the API's message about a recommendation", () => {
    const errors = { "recommendations.0.message": ["Too long."] };
    expect(mapApiFieldErrors(errors, filled).recommendations).toBe("Too long.");
  });

  it.each([
    ["the purchased product itself", [{ ...forBoots, productIds: ["boots"] }]],
    ["a product twice", [{ ...forBoots, productIds: ["socks", "socks"] }]],
    ["4 products", [{ ...forBoots, productIds: ["a", "b", "c", "d"] }]],
    ["a group twice", [forBoots, forBoots]],
    ["a text over 300 characters", [{ ...forBoots, message: "x".repeat(301) }]],
    [
      "more than 10 groups",
      Array.from({ length: 11 }, (_, i) => ({
        ...forBoots,
        sourceProductId: `p${i}`,
      })),
    ],
  ])("rejects %s", (_, recommendations) => {
    expect(
      campaignInputSchema.safeParse({ ...text, recommendations }).success,
    ).toBe(false);
  });
});
