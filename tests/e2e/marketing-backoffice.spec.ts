import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { createFixtures } from "../../src/features/marketing/tests/system/fixtures.mjs";
import { assignVariant } from "../../src/features/marketing/utils/assign-variant";

// Port of the team repository's J1-J4 UI journeys to the shared shop's routes and login.
const manager = process.env.MANAGER_EMAIL ?? "manager@shop.test";
const password = process.env.TEST_PASSWORD ?? "story-test-password-1";
const api = "/api/v1/marketing";
const unique = () => randomUUID().slice(0, 8);

test.describe("Marketing back office", () => {
  test.skip(
    process.env.MARKETING_E2E !== "1",
    "Requires a disposable Marketing test database.",
  );

  let managerSession: Awaited<ReturnType<APIRequestContext["storageState"]>>;

  // Reuse a single Better Auth session in each worker. Rapid repeated sign-in
  // requests hit the shared app's production authentication rate limit.
  test.beforeAll(async ({ playwright, baseURL }) => {
    const client = await playwright.request.newContext({ baseURL });
    const headers = {
      origin: baseURL ?? "",
      "content-type": "application/json",
    };
    try {
      const login = await client.post("/api/auth/sign-in/email", {
        headers,
        data: { email: manager, password },
      });
      if (login.status() === 401) {
        const signup = await client.post("/api/auth/sign-up/email", {
          headers,
          data: { email: manager, password, name: "Marketing Test Manager" },
        });
        expect(signup.ok(), "Manager signup HTTP " + signup.status()).toBe(
          true,
        );
      } else {
        expect(login.ok(), "Manager login HTTP " + login.status()).toBe(true);
      }
      managerSession = await client.storageState();
      expect(managerSession.cookies.length).toBeGreaterThan(0);
    } finally {
      await client.dispose();
    }
  });

  test.beforeEach(async ({ page }) => {
    await page.context().addCookies(managerSession.cookies);
  });

  test("J1: validates code input and retains a duplicate code on the form", async ({
    page,
  }) => {
    const code = `DUP-${unique()}`.toUpperCase();
    expect(
      await page.request.post(`${api}/discounts/codes`, {
        data: { code, type: "percent", value: 10 },
      }),
    ).toBeOK();
    await page.goto("/marketing/codes/new");
    const field = page.getByLabel("Code", { exact: true });
    await page.getByRole("button", { name: "Create code" }).click();
    await expect(field).toHaveAccessibleDescription(/Enter a code\./);
    await field.fill(code);
    await page.getByLabel("Discount (%)").fill("150");
    await page.getByRole("button", { name: "Create code" }).click();
    await expect(page.getByLabel("Discount (%)")).toHaveAccessibleDescription(
      /Enter a percentage between 0\.01 and 100\./,
    );
    await page.getByLabel("Discount (%)").fill("10");
    await page.getByRole("button", { name: "Create code" }).click();
    await expect(field).toHaveAccessibleDescription(
      /This code already exists\. Choose a different code\./,
    );
    await expect(field).toHaveValue(code);
    await expect(page).toHaveURL(/\/marketing\/codes\/new$/);
  });

  test("J1/J2: creates free shipping, validates it and deactivates using the accessible dialog", async ({
    page,
  }) => {
    const code = `SHIP-${unique()}`.toUpperCase();
    await page.goto("/marketing/codes/new");
    await expect(page.getByLabel("Discount (%)")).toBeVisible();
    await page.getByRole("radio", { name: "Free shipping" }).check();
    await expect(page.getByLabel("Discount amount")).toHaveCount(0);
    await expect(page.getByLabel("Discount (%)")).toHaveCount(0);
    await page.getByLabel("Code", { exact: true }).fill(code);
    await page.getByRole("button", { name: "Create code" }).click();
    await expect(page).toHaveURL(/\/marketing\/codes$/);
    const row = page.getByRole("row").filter({ hasText: code });
    await expect(row).toContainText("Active");
    const request = {
      code,
      currency: "EUR",
      shippingCost: 4.9,
      items: [{ productId: "demo", unitPrice: 20, quantity: 1 }],
    };
    const validated = await page.request.post(`${api}/discounts/validate`, {
      data: request,
    });
    expect((await validated.json()).data).toMatchObject({
      valid: true,
      discountTotal: 0,
      shippingDiscount: 4.9,
    });
    await row.getByRole("button", { name: `Deactivate ${code}` }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(row).toContainText("Active");
    await row.getByRole("button", { name: `Deactivate ${code}` }).click();
    await dialog
      .getByRole("button", { name: "Deactivate", exact: true })
      .click();
    await expect(row).toContainText("Inactive");
    const inactive = await page.request.post(`${api}/discounts/validate`, {
      data: request,
    });
    expect((await inactive.json()).data).toMatchObject({
      valid: false,
      reasonCode: "code_inactive",
      shippingDiscount: 0,
    });
  });

  test("J2: displays empty and unavailable code-list responses", async ({
    page,
  }) => {
    await page.route(
      /\/api\/v1\/marketing\/discounts\/codes(?:\?.*)?$/,
      (route) => route.fulfill({ json: { data: [] } }),
    );
    await page.goto("/marketing/codes");
    await expect(
      page.getByText("No discount codes yet.", { exact: true }),
    ).toBeVisible();
    await page.unroute(/\/api\/v1\/marketing\/discounts\/codes(?:\?.*)?$/);
    await page.route(
      /\/api\/v1\/marketing\/discounts\/codes(?:\?.*)?$/,
      (route) =>
        route.fulfill({
          status: 500,
          json: { error: { code: "internal_error", message: "Unavailable" } },
        }),
    );
    await page.reload();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("J3/J4: confirms a newsletter, searches and exports subscribers, and unsubscribes", async ({
    page,
    request,
  }) => {
    const suffix = unique();
    const anna = `anna-${suffix}@example.com`;
    const ben = `ben-${suffix}@example.com`;
    const subscriptions = await Promise.all(
      [anna, anna, ben].map((email) =>
        request.post(`${api}/newsletter/subscribe`, {
          data: { email, source: "e2e" },
        }),
      ),
    );
    expect(subscriptions.map((response) => response.status())).toEqual([
      202, 202, 202,
    ]);
    const outbox = await page.request.get(`${api}/newsletter/outbox`);
    const emails = (await outbox.json()).data as {
      id: string;
      to: string;
      body: string;
      htmlBody: string;
    }[];
    const confirmation = emails.find((email) => email.to === anna)!;
    expect(emails.filter((email) => email.to === anna)).toHaveLength(1);
    expect(confirmation.htmlBody).toContain("Marketing newsletter");
    const confirmLink = confirmation.body.match(
      /https?:\/\/\S+\/newsletter\/confirm\?token=[\w-]+/,
    )?.[0];
    const unsubscribeLink = confirmation.body.match(
      /https?:\/\/\S+\/newsletter\/unsubscribe\?token=[\w-]+/,
    )?.[0];
    expect(confirmLink).toBeTruthy();
    expect(unsubscribeLink).toBeTruthy();
    await page.goto(confirmLink!);
    await expect(
      page.getByRole("heading", { name: "Subscription confirmed" }),
    ).toBeVisible();
    await page.goto(confirmLink!);
    await expect(
      page.getByRole("heading", { name: "This link does not work" }),
    ).toBeVisible();
    await page.goto("/marketing/subscribers");
    await expect(page.getByRole("row").filter({ hasText: anna })).toContainText(
      "Subscribed",
    );
    await expect(page.getByRole("row").filter({ hasText: ben })).toContainText(
      "Pending",
    );
    await page
      .getByLabel("Status", { exact: true })
      .selectOption({ label: "Pending" });
    await expect(page.getByRole("row").filter({ hasText: anna })).toHaveCount(
      0,
    );
    await expect(page.getByRole("row").filter({ hasText: ben })).toBeVisible();
    await page.getByLabel("Status", { exact: true }).selectOption("all");
    await page.getByLabel("Search", { exact: true }).fill(anna);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("row").filter({ hasText: anna })).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: ben })).toHaveCount(0);
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Export CSV" }).click();
    const download = await downloadPromise;
    const csv = await readFile(await download.path(), "utf8");
    expect(csv).toContain(anna);
    expect(csv).not.toContain(ben);
    await page.goto(unsubscribeLink!);
    const status = await page.request.get(
      `${api}/newsletter/status?email=${encodeURIComponent(anna)}`,
    );
    expect((await status.json()).data).toMatchObject({
      status: "unsubscribed",
      consentSource: "e2e",
    });
    expect(
      await request.post(`${api}/newsletter/subscribe`, {
        data: { email: anna, source: "resubscribe" },
      }),
    ).toBeOK();
    const pending = await page.request.get(
      `${api}/newsletter/status?email=${encodeURIComponent(anna)}`,
    );
    expect((await pending.json()).data).toMatchObject({
      status: "pending",
      consentSource: "resubscribe",
    });
    await page.goto(confirmLink!);
    await expect(
      page.getByRole("heading", { name: "This link does not work" }),
    ).toBeVisible();
  });

  test("edits a code using the existing form and persists cleared limits", async ({
    page,
  }) => {
    const code = "EDIT-" + unique().toUpperCase();
    const response = await page.request.post(api + "/discounts/codes", {
      data: {
        code,
        type: "percent",
        value: 10,
        maxUses: 5,
        maxUsesPerCustomer: 2,
      },
    });
    expect(response.ok()).toBe(true);
    const { id } = (await response.json()).data;
    await page.goto("/marketing/codes");
    await page.getByRole("link", { name: "Edit " + code, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Edit discount code" }),
    ).toBeVisible();
    await expect(page.getByLabel("Max uses per customer")).toHaveValue("2");
    await page.getByLabel("Discount (%)").fill("20");
    await page.getByLabel("Max uses", { exact: true }).fill("");
    await page.getByLabel("Max uses per customer").fill("");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/marketing\/codes$/);
    const saved = await page.request.get(api + "/discounts/codes/" + id);
    expect((await saved.json()).data).toMatchObject({
      value: 20,
      maxUses: null,
      maxUsesPerCustomer: null,
    });
  });

  test("J5: the public embedded newsletter shows validation and confirmation states", async ({
    page,
  }) => {
    await page.goto("/newsletter/demo");
    const frame = page.frameLocator('iframe[title="Newsletter signup"]');
    await frame.getByRole("button", { name: "Subscribe" }).click();
    await expect(
      frame.getByRole("textbox", { name: "Email address" }),
    ).toHaveAccessibleDescription(/Enter your email address/);
    const email = "embed-" + unique() + "@example.com";
    await frame.getByRole("textbox", { name: "Email address" }).fill(email);
    await frame.getByRole("button", { name: "Subscribe" }).click();
    await expect(
      frame.getByRole("heading", { name: "Please check your inbox" }),
    ).toBeVisible();
    const status = await page.request.get(
      api + "/newsletter/status?email=" + encodeURIComponent(email),
    );
    expect((await status.json()).data).toMatchObject({
      status: "pending",
      consentSource: "newsletter_signup",
    });
  });

  test("full Marketing journey: email, click, saved order, redemption, report and cancellation", async ({
    page,
    request,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const databaseUrl = process.env.MARKETING_TEST_DATABASE_URL;
    test.skip(
      !databaseUrl,
      "Set MARKETING_TEST_DATABASE_URL to the disposable local app database.",
    );
    const dbUrl = new URL(databaseUrl!);
    expect(["127.0.0.1", "localhost"]).toContain(dbUrl.hostname);
    const db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: databaseUrl! }),
    });
    const suffix = unique();
    const email = "journey-" + suffix + "@example.com";
    let userId: string | undefined;
    const customerId = "marketing-customer-" + suffix;
    const cartId = "marketing-cart-" + suffix;
    const orderId = "marketing-order-" + suffix;
    const shippingId = "marketing-shipping-" + suffix;
    const eventId = randomUUID();
    try {
      const fixtures = await createFixtures(databaseUrl!);
      try {
        await fixtures.catalog();
      } finally {
        await fixtures.close();
      }

      const subscription = await request.post(api + "/newsletter/subscribe", {
        data: { email },
      });
      expect(subscription.status()).toBe(202);
      const confirmation = (
        await (await page.request.get(api + "/newsletter/outbox")).json()
      ).data.find((item: { to: string }) => item.to === email);
      const confirmUrl = confirmation.body.match(
        /https?:\/\/\S+\/newsletter\/confirm\?token=[\w-]+/,
      )[0];
      expect(
        (await request.get(confirmUrl, { maxRedirects: 0 })).status(),
      ).toBe(303);
      const created = await page.request.post(api + "/campaigns", {
        data: {
          name: "Journey " + suffix,
          subject: "Welcome",
          body: "Shop with us.",
        },
      });
      expect(created.status()).toBe(201);
      const campaignId = (await created.json()).data.id;
      const code = "FLOW-" + suffix.toUpperCase();
      const codeResponse = await page.request.post(api + "/discounts/codes", {
        data: {
          code,
          type: "percent",
          value: 100,
          maxUses: 1,
          campaignId,
          productIds: ["M1"],
        },
      });
      expect(codeResponse.status()).toBe(201);
      const codeId = (await codeResponse.json()).data.id;
      // Changing scope through the shared join tables must work even when an ID remains.
      const edited = await page.request.patch(
        api + "/discounts/codes/" + codeId,
        { data: { productIds: ["M1", "M2"] } },
      );
      expect(edited.status()).toBe(200);
      expect((await edited.json()).data.productIds.sort()).toEqual([
        "M1",
        "M2",
      ]);

      const sent = await page.request.post(
        api + "/campaigns/" + campaignId + "/send",
      );
      expect(sent.ok()).toBe(true);
      const recipients = (await sent.json()).data.recipientCount;
      expect(
        (
          await page.request.post(api + "/campaigns/" + campaignId + "/send")
        ).status(),
      ).toBe(409);
      const listed = (
        await (
          await page.request.get(
            api +
              "/outbox?campaignId=" +
              campaignId +
              "&q=" +
              encodeURIComponent(email),
          )
        ).json()
      ).data.items;
      expect(listed).toHaveLength(1);
      const opened = await page.request.post(
        api + "/outbox/" + listed[0].id + "/open",
      );
      const message = (await opened.json()).data;
      expect(message.htmlBody).toContain("Unsubscribe");
      const clickLink = message.body.match(/https?:\/\/\S+\/m\/c\/[^\s]+/)[0];
      const click = await request.get(clickLink, { maxRedirects: 0 });
      expect(click.status()).toBe(302);
      const token = new URL(click.headers().location).searchParams.get("mkt");
      expect(token).toBeTruthy();

      const validate = () =>
        request.post(api + "/discounts/validate", {
          data: {
            code,
            customerId,
            currency: "EUR",
            shippingCost: 4.9,
            attributionToken: token,
            items: [{ productId: "M1", unitPrice: 59.9, quantity: 1 }],
          },
        });
      expect((await (await validate()).json()).data).toMatchObject({
        valid: true,
        appliedBy: "code",
        discountTotal: 59.9,
      });

      // The Storefront team owns checkout persistence. Seed an equivalent saved order only in the isolated test database.
      const signup = await request.post("/api/auth/sign-up/email", {
        headers: { origin: baseURL ?? "" },
        data: {
          name: "Marketing journey",
          email: "marketing-user-" + suffix + "@example.com",
          password,
        },
      });
      expect(signup.ok()).toBe(true);
      userId = (await signup.json()).user.id;
      expect(userId).toBeTruthy();
      await db.$transaction(async (tx) => {
        await tx.customer.create({
          data: { id: customerId, userId: userId! },
        });
        await tx.cart.create({
          data: { id: cartId, customerId, currency: "EUR" },
        });
        await tx.shippingMethod.create({
          data: {
            id: shippingId,
            carrierCode: "TEST",
            name: "Test",
            minDeliveryDays: 1,
            maxDeliveryDays: 2,
            priceMinor: 490,
            currency: "EUR",
          },
        });
        await tx.order.create({
          data: {
            id: orderId,
            cartId,
            customerId,
            shippingMethodId: shippingId,
            currency: "EUR",
            itemsSubtotalMinor: 5990,
            shippingMinor: 490,
            discountTotalMinor: 5990,
            taxTotalMinor: 0,
            grandTotalMinor: 490,
          },
        });
        const line = await tx.orderLine.create({
          data: {
            orderId,
            offerItemId: "oi-M1",
            productName: "M1",
            variantLabel: "Default",
            categorySlug: "story-fixtures",
            sellerDisplayName: "Story seller",
            quantity: 1,
            unitPriceMinor: 5990,
            taxRateBasisPoints: 0,
            taxMinor: 0,
            totalMinor: 5990,
          },
        });
        const storedCode = await tx.discountCode.findUniqueOrThrow({
          where: { id: codeId },
        });
        const discount = await tx.orderDiscount.create({
          data: {
            orderId,
            promotionId: storedCode.promotionId,
            codeId,
            label: code,
            appliedMinor: 5990,
          },
        });
        await tx.orderDiscountAllocation.create({
          data: {
            orderId,
            discountId: discount.id,
            orderLineId: line.id,
            amountMinor: 5990,
          },
        });
      });
      const event = {
        specversion: "1.0",
        type: "order.placed",
        source: "/storefront-test",
        id: eventId,
        data: { orderId, attributionToken: token },
      };
      expect(
        (await request.post(api + "/events", { data: event })).status(),
      ).toBe(202);
      expect(
        (await request.post(api + "/events", { data: event })).status(),
      ).toBe(202);
      expect(
        await db.marketingReceivedEvent.count({
          where: { source: event.source, eventId },
        }),
      ).toBe(1);
      expect(await db.marketingAttribution.count({ where: { orderId } })).toBe(
        1,
      );
      expect((await (await validate()).json()).data).toMatchObject({
        valid: false,
        reasonCode: "usage_limit_reached",
      });
      expect(
        (await request.get(api + "/orders/" + orderId + "/discounts")).status(),
      ).toBe(403);
      const breakdown = await page.request.get(
        api + "/orders/" + orderId + "/discounts",
      );
      expect((await breakdown.json()).data).toMatchObject({
        code,
        discountTotal: 59.9,
        status: "active",
        items: [
          {
            productId: "M1",
            offerId: "offer-M1",
            discount: 59.9,
            fundedBy: "platform",
          },
        ],
      });
      const report = () =>
        page.request.get(api + "/campaigns/" + campaignId + "/report");
      expect((await (await report()).json()).data).toMatchObject({
        emailsSent: recipients,
        opens: 1,
        clicks: 1,
        uniqueClicks: 1,
        orders: 1,
        revenue: 4.9,
        discountGiven: 59.9,
      });
      await db.order.update({
        where: { id: orderId },
        data: { status: "CANCELLED" },
      });
      expect(
        (
          await request.post(api + "/events", {
            data: { ...event, type: "order.cancelled", id: randomUUID() },
          })
        ).status(),
      ).toBe(202);
      expect((await (await report()).json()).data).toMatchObject({
        orders: 0,
        revenue: 0,
        discountGiven: 0,
      });
      expect((await (await validate()).json()).data).toMatchObject({
        valid: true,
        discountTotal: 59.9,
      });
    } finally {
      // Remove only this test's shared-order fixtures.
      await db.marketingAttribution.deleteMany({ where: { orderId } });
      await db.orderDiscountAllocation.deleteMany({ where: { orderId } });
      await db.orderDiscount.deleteMany({ where: { orderId } });
      await db.orderLine.deleteMany({ where: { orderId } });
      await db.order.deleteMany({ where: { id: orderId } });
      await db.cart.deleteMany({ where: { id: cartId } });
      await db.shippingMethod.deleteMany({ where: { id: shippingId } });
      await db.customer.deleteMany({ where: { id: customerId } });
      if (userId) await db.user.deleteMany({ where: { id: userId } });
      await db.$disconnect();
    }
  });

  test("MAR-72: recommends AI-chosen, manager-approved products by last purchase, and nothing to a guest", async ({
    page,
    request,
    baseURL,
    playwright,
  }) => {
    test.setTimeout(90_000);
    const databaseUrl = process.env.MARKETING_TEST_DATABASE_URL;
    const llmPort = Number(process.env.MARKETING_TEST_LLM_PORT);
    test.skip(
      !databaseUrl || !llmPort,
      "Set MARKETING_TEST_DATABASE_URL and MARKETING_TEST_LLM_PORT (see the Marketing README).",
    );
    expect(["127.0.0.1", "localhost"]).toContain(
      new URL(databaseUrl!).hostname,
    );
    const db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: databaseUrl! }),
    });
    const suffix = unique();
    const aiText = "A quiet moment deserves good company.";
    const requests: string[] = [];
    let aiAnswers = true;
    const provider = createServer((incoming, response) => {
      let body = "";
      incoming.on("data", (chunk) => (body += chunk));
      incoming.on("end", () => {
        requests.push(body);
        response.statusCode = aiAnswers ? 200 : 503;
        response.setHeader("content-type", "application/json");
        if (incoming.url?.endsWith("/embeddings")) {
          const { input } = JSON.parse(body) as { input: string[] };
          const data = input.map((text, index) => ({
            index,
            embedding: /note/i.test(text) ? [1, 0] : [0, 1],
          }));
          return response.end(JSON.stringify({ data }));
        }
        const content = body.includes("plan product searches")
          ? { searches: ["notes", "desk lamp", "pen"] }
          : body.includes("productTheyOwn")
            ? { message: aiText }
            : {
                needs: [],
                recommendations: [
                  { id: "P1", name: "Story notebook", fit: 5, reason: "Ideas" },
                  { id: "P9", name: "Invented lamp", fit: 5, reason: "Light" },
                ],
              };
        response.end(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(content) } }],
          }),
        );
      });
    });
    await new Promise<void>((resolve) =>
      provider.listen(llmPort, "127.0.0.1", resolve),
    );
    const known = `anna-${suffix}@example.com`;
    const guest = `guest-${suffix}@example.com`;
    const ids = {
      customer: "mar72-customer-" + suffix,
      cart: "mar72-cart-" + suffix,
      order: "mar72-order-" + suffix,
      shipping: "mar72-shipping-" + suffix,
    };
    let userId: string | undefined;
    const customer = await playwright.request.newContext({ baseURL });
    try {
      const fixtures = await createFixtures(databaseUrl!);
      try {
        await fixtures.catalog();
      } finally {
        await fixtures.close();
      }
      const signup = await customer.post("/api/auth/sign-up/email", {
        headers: { origin: baseURL ?? "" },
        data: { name: "Anna Berg", email: known, password },
      });
      expect(signup.ok()).toBe(true);
      userId = (await signup.json()).user.id;
      await db.customer.create({ data: { id: ids.customer, userId: userId! } });
      await db.cart.create({
        data: { id: ids.cart, customerId: ids.customer, currency: "EUR" },
      });
      await db.shippingMethod.create({
        data: {
          id: ids.shipping,
          carrierCode: "TEST",
          name: "Test",
          minDeliveryDays: 1,
          maxDeliveryDays: 2,
          priceMinor: 0,
          currency: "EUR",
        },
      });
      await db.order.create({
        data: {
          id: ids.order,
          cartId: ids.cart,
          customerId: ids.customer,
          shippingMethodId: ids.shipping,
          currency: "EUR",
          itemsSubtotalMinor: 5990,
          shippingMinor: 0,
          discountTotalMinor: 0,
          taxTotalMinor: 0,
          grandTotalMinor: 5990,
          lines: {
            create: {
              offerItemId: "oi-M1",
              productName: "M1",
              variantLabel: "Default",
              categorySlug: "story-fixtures",
              sellerDisplayName: "Story seller",
              quantity: 1,
              unitPriceMinor: 5990,
              taxRateBasisPoints: 0,
              taxMinor: 0,
              totalMinor: 5990,
            },
          },
        },
      });

      // Anna subscribes while signed in, the guest without an account. Both confirm.
      for (const [client, email] of [
        [customer, known],
        [request, guest],
      ] as const) {
        const headers = { origin: baseURL ?? "" };
        const subscribed = await client.post(api + "/newsletter/subscribe", {
          headers,
          data: { email },
        });
        expect(subscribed.status()).toBe(202);
        const { token } = await db.newsletterSubscriber.findUniqueOrThrow({
          where: { email },
        });
        await request.get(`${api}/newsletter/confirm?token=${token}`, {
          maxRedirects: 0,
        });
      }

      await page.goto("/marketing/campaigns/new");
      await page.getByLabel("Name", { exact: true }).fill("Personal " + suffix);
      await page.getByLabel("Subject", { exact: true }).fill("Winter");
      await page.getByLabel("Email text").fill("Warm up your winter.");
      const preview = page.frameLocator('iframe[title="Email preview"]');
      const previewAs = page.getByLabel("Preview as");
      await expect(previewAs).toHaveCount(0);
      await page.getByLabel("Greet customers by first name").check();
      await page.getByLabel("Recommend products based on past orders").check();
      await expect(preview.getByText("Hi Anna,")).toBeVisible();
      await expect(preview.getByText("You might also like:")).toBeVisible();

      // The AI is down: the manager is told, and nothing is added.
      const choose = page.getByRole("button", {
        name: "Choose products with AI",
      });
      aiAnswers = false;
      await choose.click();
      await expect(
        page.getByText("The AI is not available right now."),
      ).toBeVisible();
      aiAnswers = true;
      requests.length = 0;
      await choose.click();
      const card = page.getByRole("listitem", { name: /^Last bought: / });
      const text = card.getByLabel("Text above the products");
      await expect(text).toHaveValue(aiText);
      await expect(card.getByText("AI's reason: Ideas")).toBeVisible();
      await expect(card.getByText("Invented lamp")).toHaveCount(0);
      // Needs the app to run with EMBEDDING_MODEL (see the Marketing README).
      await expect(
        card.getByText("The AI searched the shop for: notes, desk lamp, pen"),
      ).toBeVisible();
      const stored = await db.marketingProductEmbedding.findUnique({
        where: { productId: "M3" },
      });
      expect(stored?.vector).toEqual([1, 0]);
      expect(requests.join()).toContain("Query: notes");
      expect(requests.join()).not.toMatch(
        new RegExp(`${known}|Anna|Berg|${ids.customer}|${userId}`),
      );

      // A group without products cannot be saved. The manager adds one by hand.
      const save = page.getByRole("button", { name: "Save draft" });
      await card.getByRole("button", { name: "Remove Story notebook" }).click();
      await save.click();
      await expect(
        page.getByText("Add a text and at least one product, or leave"),
      ).toBeVisible();
      await card.getByRole("button", { name: "Add product" }).click();
      await card.getByRole("combobox", { name: "Product" }).fill("story note");
      await card.getByRole("option", { name: /Story notebook/ }).click();
      await expect(
        page.getByText("Add a text and at least one product, or leave"),
      ).toHaveCount(0);
      await text.fill("Time for a new chapter:");

      await previewAs.selectOption({ label: "Guest" });
      await expect(preview.getByText("Hello,")).toBeVisible();
      await expect(preview.getByText("Story notebook")).toHaveCount(0);
      await previewAs.selectOption({ index: 2 });
      await expect(preview.getByText("Time for a new chapter:")).toBeVisible();
      await expect(preview.getByText("Story notebook")).toBeVisible();
      if (process.env.MARKETING_SCREENSHOT)
        await page.screenshot({
          path: process.env.MARKETING_SCREENSHOT,
          fullPage: true,
        });

      const hint = page.getByText("Save the draft first, then you can send");
      await expect(hint).toBeVisible();
      await save.click();
      await expect(page).toHaveURL(/\/marketing\/campaigns\/(?!new)[^/]+$/);
      await expect(
        page.getByRole("button", { name: "Send campaign" }),
      ).toBeVisible();
      await expect(hint).toHaveCount(0);
      // The saved draft keeps the options and the recommendation, and has nothing left to save.
      await page.reload();
      await expect(
        page.getByLabel("Greet customers by first name"),
      ).toBeChecked();
      await expect(text).toHaveValue("Time for a new chapter:");
      await expect(
        card.getByRole("button", { name: "Remove Story notebook" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Save changes" }),
      ).toBeDisabled();
      const campaignId = page.url().split("/").pop()!;

      const mailTo = (id: string, to: string) =>
        db.marketingOutboxEmail.findFirst({ where: { campaignId: id, to } });
      const expectPersonal = async (id: string, intro: string) => {
        const anna = (await mailTo(id, known))!;
        expect(anna.body).toContain("Hi Anna,\n\nWarm up your winter.");
        expect(anna.body).toContain(`${intro}\n`);
        expect(anna.body).toContain("Story notebook: http");
        expect(anna.body).not.toContain("M1: http");
        const other = (await mailTo(id, guest))!;
        expect(other.body).toContain("Hello,\n\nWarm up your winter.");
        expect(other.body).not.toContain(intro);
        expect(other.body).not.toContain("Story notebook");
        return anna;
      };

      expect(
        (await page.request.post(`${api}/campaigns/${campaignId}/send`)).ok(),
      ).toBe(true);
      const anna = await expectPersonal(campaignId, "Time for a new chapter:");
      const link = anna.body.match(/Story notebook: (\S+)/)![1];
      const click = await request.get(link, { maxRedirects: 0 });
      expect(click.status()).toBe(302);
      const target = new URL(click.headers().location);
      expect(target.pathname).toBe("/products/M3");
      expect(target.searchParams.get("mkt")).toBeTruthy();

      // The scheduler is a separate program, so it must be able to load the products as well.
      if (process.env.MARKETING_WORKER_TEST === "1") {
        for (const [intro, recommendations] of [
          ["You might also like:", []],
          [
            "Approved text:",
            [
              {
                sourceProductId: "M1",
                message: "Approved text:",
                productIds: ["M3"],
              },
            ],
          ],
        ] as const) {
          const draft = await page.request.post(api + "/campaigns", {
            data: {
              name: "Personal scheduled " + suffix,
              subject: "Winter",
              body: "Warm up your winter.",
              greetByName: true,
              suggestProducts: true,
              recommendations,
            },
          });
          const scheduledId = (await draft.json()).data.id;
          const scheduled = await page.request.post(
            `${api}/campaigns/${scheduledId}/schedule`,
            {
              data: { scheduledAt: new Date(Date.now() + 3000).toISOString() },
            },
          );
          expect(scheduled.ok()).toBe(true);
          await expect
            .poll(() => mailTo(scheduledId, known), { timeout: 20_000 })
            .toBeTruthy();
          await expectPersonal(scheduledId, intro);
        }
      }
    } finally {
      await new Promise((resolve) => provider.close(resolve));
      await customer.dispose();
      await db.newsletterSubscriber.deleteMany({
        where: { email: { in: [known, guest] } },
      });
      await db.orderLine.deleteMany({ where: { orderId: ids.order } });
      await db.order.deleteMany({ where: { id: ids.order } });
      await db.cart.deleteMany({ where: { id: ids.cart } });
      await db.shippingMethod.deleteMany({ where: { id: ids.shipping } });
      await db.customer.deleteMany({ where: { id: ids.customer } });
      if (userId) await db.user.deleteMany({ where: { id: userId } });
      await db.$disconnect();
    }
  });

  test("scheduled campaign sends automatically and cancellation prevents delivery", async ({
    page,
  }) => {
    test.setTimeout(45_000);
    test.skip(
      process.env.MARKETING_WORKER_TEST !== "1",
      "Requires the Marketing campaign worker running.",
    );
    const make = async () =>
      (
        await (
          await page.request.post(api + "/campaigns", {
            data: {
              name: "Scheduled " + unique(),
              subject: "Scheduled",
              body: "Hello",
            },
          })
        ).json()
      ).data.id as string;
    const scheduled = await make();
    const cancelled = await make();
    const time = new Date(Date.now() + 7000).toISOString();
    for (const id of [scheduled, cancelled]) {
      expect(
        (
          await page.request.post(api + "/campaigns/" + id + "/schedule", {
            data: { scheduledAt: time },
          })
        ).ok(),
      ).toBe(true);
    }
    expect(
      (
        await page.request.delete(api + "/campaigns/" + cancelled + "/schedule")
      ).ok(),
    ).toBe(true);
    await expect
      .poll(
        async () =>
          (
            await (
              await page.request.get(api + "/campaigns/" + scheduled)
            ).json()
          ).data.status,
        { timeout: 15000 },
      )
      .toBe("sent");
    expect(
      (await (await page.request.get(api + "/campaigns/" + cancelled)).json())
        .data.status,
    ).toBe("draft");
  });

  test("demo checkout validates a code and displays the actual API exchange", async ({
    page,
  }) => {
    const code = "DEMO-" + unique().toUpperCase();
    expect(
      (
        await page.request.post(api + "/discounts/codes", {
          data: { code, type: "percent", value: 100 },
        })
      ).ok(),
    ).toBe(true);
    await page.goto("/marketing/demo/checkout");
    await page.getByLabel("Discount code").fill(code);
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByText("Applied: code")).toBeVisible();
    await expect(page.getByText("4.90 EUR", { exact: true })).toHaveCount(2);
    await page.getByText("Developer view").click();
    await expect(page.locator("pre")).toContainText('"status": 200');
  });

  test("MAR-37/MAR-41: assigns both variants, retains a return visitor, and records each conversion once", async ({
    page,
    browser,
    baseURL,
  }) => {
    const name = "Experiment " + unique();
    const variantA = "Discover this offer";
    const variantB = "Find your next favourite";
    const percentA = 65;

    await page.goto("/marketing/experiments");
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel("Text for variant A").fill(variantA);
    await page.getByLabel("Text for variant B").fill(variantB);
    await page
      .getByLabel("Visitors who see A (percent)")
      .fill(String(percentA));
    const [created] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/v1/marketing/experiments") &&
          response.request().method() === "POST",
      ),
      page.getByRole("button", { name: "Create experiment" }).click(),
    ]);
    expect(created.status()).toBe(201);
    const experiment = (await created.json()).data;
    expect(experiment).toMatchObject({ name, variantA, variantB, percentA });

    const demoPath = "/marketing/experiments/demo/" + experiment.id;
    await page.locator('a[href="' + demoPath + '"]').click();
    const shown = page.locator("[data-variant]");
    await expect(shown).toBeVisible();
    const firstVariant = await shown.getAttribute("data-variant");
    expect(["A", "B"]).toContain(firstVariant);
    const firstText = firstVariant === "A" ? variantA : variantB;
    await expect(shown).toHaveText(firstText);
    await page.reload();
    await expect(shown).toHaveAttribute("data-variant", firstVariant!);
    await expect(shown).toHaveText(firstText);

    for (let times = 0; times < 2; times++) {
      const [conversion] = await Promise.all([
        page.waitForResponse((response) =>
          response
            .url()
            .endsWith("/experiments/" + experiment.id + "/conversions"),
        ),
        page.getByRole("button", { name: "Add to cart" }).click(),
      ]);
      expect(conversion.status()).toBe(200);
    }

    // A separate browser sees the other variant and records its own conversion.
    const otherVariant = firstVariant === "A" ? "B" : "A";
    let otherVisitor = "";
    for (let n = 0; n < 1000; n++) {
      const candidate = "ab-e2e-" + n;
      if (assignVariant(experiment.id, candidate, percentA) === otherVariant) {
        otherVisitor = candidate;
        break;
      }
    }
    expect(otherVisitor).not.toBe("");
    const secondContext = await browser.newContext({ baseURL });
    try {
      await secondContext.addInitScript((visitorId) => {
        localStorage.setItem("marketing-visitor-id", visitorId);
      }, otherVisitor);
      const secondPage = await secondContext.newPage();
      await secondPage.goto(demoPath);
      await expect(secondPage.locator("[data-variant]")).toHaveAttribute(
        "data-variant",
        otherVariant,
      );
      await expect(secondPage.locator("[data-variant]")).toHaveText(
        otherVariant === "A" ? variantA : variantB,
      );
      await secondPage.getByRole("button", { name: "Add to cart" }).click();
      await expect(secondPage.getByRole("status")).toHaveText("Added to cart.");
    } finally {
      await secondContext.close();
    }

    const listing = await page.request.get(api + "/experiments");
    expect(listing.status()).toBe(200);
    const results = (await listing.json()).data.find(
      (item: { id: string }) => item.id === experiment.id,
    );
    expect(results.results).toEqual([
      { variant: "A", visitors: 1, conversions: 1, conversionRate: 1 },
      { variant: "B", visitors: 1, conversions: 1, conversionRate: 1 },
    ]);
    await page.goto("/marketing/experiments");
    const table = page
      .locator('a[href="' + demoPath + '"]')
      .locator("..")
      .getByRole("table");
    await expect(table.getByRole("row").nth(1)).toHaveText(
      /A\s*1\s*1\s*100\.0/,
    );
    await expect(table.getByRole("row").nth(2)).toHaveText(
      /B\s*1\s*1\s*100\.0/,
    );
  });

  test("MAR-71: drafts from product facts, rejects a fabricated offer, and measures the approved messages", async ({
    page,
    browser,
    baseURL,
  }) => {
    const databaseUrl = process.env.MARKETING_TEST_DATABASE_URL;
    const llmPort = Number(process.env.MARKETING_TEST_LLM_PORT);
    test.skip(
      !databaseUrl || !llmPort,
      "Set MARKETING_TEST_DATABASE_URL and MARKETING_TEST_LLM_PORT (see the Marketing README).",
    );
    const variantA = "A story notebook for your best ideas.";
    const variantB = "Start your next chapter today.";
    const requests: string[] = [];
    const provider = createServer((request, response) => {
      let body = "";
      request.on("data", (chunk) => (body += chunk));
      request.on("end", () => {
        requests.push(body);
        const content = JSON.stringify({
          variantA: { text: variantA, angle: "Benefit", factIds: ["F1"] },
          variantB: { text: variantB, angle: "Occasion", factIds: ["F1"] },
          hypothesis: "The benefit leads to more carts.",
        });
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify({ choices: [{ message: { content } }] }));
      });
    });
    await new Promise<void>((resolve) =>
      provider.listen(llmPort, "127.0.0.1", resolve),
    );
    const fixtures = await createFixtures(databaseUrl!);
    const promotionName = "Notebook weeks " + unique();
    let promotionId = "";
    try {
      await fixtures.catalog();
      const promotion = await page.request.post(api + "/promotions", {
        data: {
          name: promotionName,
          description: "For the creative journey",
          type: "percent",
          value: 10,
          productIds: ["M3"],
        },
      });
      expect(promotion.status()).toBe(201);
      promotionId = (await promotion.json()).data.promotionId;

      await page.goto("/marketing/experiments");
      const product = page.getByRole("combobox", { name: "Product" });
      const suggestion = page.getByRole("option", { name: /Story notebook/ });
      // By name with a click, then by product ID with the keyboard.
      await product.fill("story note");
      await expect(suggestion).toContainText("Product ID: M3");
      await suggestion.click();
      await expect(product).toHaveValue("Story notebook");
      await product.fill("m3");
      await expect(page.getByLabel("Objective")).toHaveCount(0);
      await expect(suggestion).toBeVisible();
      await product.press("ArrowDown");
      await product.press("Enter");
      await expect(product).toHaveValue("Story notebook");
      await page
        .getByLabel("Promotion (optional)")
        .selectOption({ label: promotionName + " (10 % off)" });
      await page.getByLabel("Objective").fill("More carts");
      await page.getByRole("button", { name: "Generate two messages" }).click();

      const messageA = page.getByRole("textbox", { name: "Message A" });
      await expect(messageA).toHaveValue(variantA);
      await expect(
        page.getByRole("textbox", { name: "Message B" }),
      ).toHaveValue(variantB);
      expect(requests).toHaveLength(1);
      expect(requests[0]).not.toContain(manager);

      const approve = page.getByRole("button", {
        name: "Approve and start experiment",
      });
      await messageA.fill("Now 50% off with code SAVE50!");
      await approve.click();
      await expect(page.getByText("Remove the discount code.")).toBeVisible();

      const edited = "A story notebook for lectures and ideas.";
      const name = "Creative " + unique();
      await messageA.fill(edited);
      await page.getByLabel("Experiment name").fill(name);
      const [created] = await Promise.all([
        page.waitForResponse(
          (response) =>
            response.url().endsWith("/api/v1/marketing/experiments") &&
            response.request().method() === "POST",
        ),
        approve.click(),
      ]);
      expect(created.status()).toBe(201);
      const { id } = (await created.json()).data;
      await expect(
        page.getByText("Sources of the AI draft").first(),
      ).toBeVisible();

      const demoPath = "/marketing/experiments/demo/" + id;
      for (const variant of ["A", "B"] as const) {
        const visitorId = Array.from(
          { length: 1000 },
          (_, n) => "creative-e2e-" + n,
        ).find((candidate) => assignVariant(id, candidate, 50) === variant)!;
        const context = await browser.newContext({ baseURL });
        try {
          await context.addInitScript((value) => {
            localStorage.setItem("marketing-visitor-id", value);
          }, visitorId);
          const visitor = await context.newPage();
          await visitor.goto(demoPath);
          const shown = visitor.locator("[data-variant]");
          await expect(shown).toHaveText(variant === "A" ? edited : variantB);
          await expect(
            visitor.getByText("Story notebook", { exact: true }),
          ).toBeVisible();
          await expect(visitor.getByText("12.00 EUR")).toBeVisible();
          await expect(
            visitor.getByText(promotionName + ": 10 % off"),
          ).toBeVisible();
          await visitor.reload();
          await expect(shown).toHaveAttribute("data-variant", variant);
          for (let times = 0; times < 2; times++) {
            const [conversion] = await Promise.all([
              visitor.waitForResponse((response) =>
                response.url().endsWith(`/experiments/${id}/conversions`),
              ),
              visitor.getByRole("button", { name: "Add to cart" }).click(),
            ]);
            expect(conversion.status()).toBe(200);
          }
        } finally {
          await context.close();
        }
      }
      const listing = await page.request.get(api + "/experiments");
      expect(
        (await listing.json()).data.find(
          (item: { id: string }) => item.id === id,
        ).results,
      ).toEqual([
        { variant: "A", visitors: 1, conversions: 1, conversionRate: 1 },
        { variant: "B", visitors: 1, conversions: 1, conversionRate: 1 },
      ]);

      // An ended promotion stops the experiment instead of showing an old offer.
      await page.request.post(`${api}/promotions/${promotionId}/deactivate`);
      promotionId = "";
      await page.goto(demoPath);
      await expect(page.getByRole("status")).toHaveText(
        "This product or promotion is not available any more.",
      );
      await expect(page.locator("[data-variant]")).toHaveCount(0);
    } finally {
      if (promotionId)
        await page.request.post(`${api}/promotions/${promotionId}/deactivate`);
      await fixtures.close();
      await new Promise((resolve) => provider.close(resolve));
    }
  });
});
