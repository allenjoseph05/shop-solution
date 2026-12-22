import "server-only";

import { db } from "@/server/db";

// What confirmed subscribers with a linked account bought, from Storefront's orders (read-only).

/** After a year a purchase says little about what someone wants now. */
const RECENT_DAYS = 365;
const RECENT_PRODUCTS = 3;

export type Purchases = {
  /** Recently bought and kept, the latest first. The first one decides the customer's group. */
  recent: string[];
  /** Everything ever bought: never recommended again. */
  bought: ReadonlySet<string>;
};

/** Per customer id. Cancelled orders and orders whose payment failed are not purchases. */
export async function loadPurchases(now = new Date()) {
  const orders = await db.order.findMany({
    where: {
      status: { not: "CANCELLED" },
      NOT: {
        payments: {
          some: {},
          every: { status: { in: ["FAILED", "CANCELLED"] } },
        },
      },
      customer: { newsletter: { some: { status: "subscribed" } } },
    },
    orderBy: [{ placedAt: "desc" }, { id: "desc" }],
    select: {
      customerId: true,
      placedAt: true,
      shipment: { select: { status: true } },
      payments: { select: { _count: { select: { refunds: true } } } },
      lines: {
        // In one order, the product they spent the most on comes first.
        orderBy: [{ totalMinor: "desc" }, { id: "asc" }],
        select: { offerItem: { select: { productId: true } } },
      },
    },
  });
  const since = now.getTime() - RECENT_DAYS * 24 * 60 * 60 * 1000;
  const customers = new Map<
    string,
    { recent: Set<string>; bought: Set<string> }
  >();
  for (const order of orders) {
    const customer = customers.get(order.customerId) ?? {
      recent: new Set(),
      bought: new Set(),
    };
    customers.set(order.customerId, customer);
    // "Goes well with your boots" is wrong for someone who sent the boots back.
    const kept =
      order.shipment?.status !== "RETURNED" &&
      order.payments.every((payment) => payment._count.refunds === 0);
    for (const { offerItem } of order.lines) {
      customer.bought.add(offerItem.productId);
      if (kept && order.placedAt.getTime() >= since)
        customer.recent.add(offerItem.productId);
    }
  }
  return new Map<string, Purchases>(
    [...customers].map(([customerId, { recent, bought }]) => [
      customerId,
      { recent: [...recent].slice(0, RECENT_PRODUCTS), bought },
    ]),
  );
}
