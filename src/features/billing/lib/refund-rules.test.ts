import { describe, expect, it } from "vitest";

import {
  parseRefundEvent,
  refundableAmount,
  refundProblem,
  refundStateOf,
} from "../../../../supabase/functions/_shared/refund-rules";

const now = new Date("2026-11-30T12:00:00Z");

const paid = {
  status: "paid",
  amount: 290,
  amount_paid: 290,
  amount_refunded: 0,
  paid_at: "2026-11-01T00:00:00Z",
  paypal_txn_id: "TXN-1",
};

describe("refundableAmount", () => {
  it("is what was paid, less refunds done and in flight", () => {
    expect(refundableAmount(paid)).toBe(290);
    expect(refundableAmount({ ...paid, amount_refunded: 90 })).toBe(200);
    expect(refundableAmount({ ...paid, amount_refunded: 90 }, 50)).toBe(150);
  });

  it("works in cents, without float drift", () => {
    expect(
      refundableAmount({ ...paid, amount_paid: 0.3, amount_refunded: 0.1 }),
    ).toBe(0.2);
  });

  it("never goes negative", () => {
    expect(refundableAmount({ ...paid, amount_refunded: 300 })).toBe(0);
  });
});

describe("refundProblem", () => {
  it("allows a full or partial refund of a recent paid invoice", () => {
    expect(refundProblem(paid, null, { now })).toBeNull();
    expect(refundProblem(paid, 100, { now })).toBeNull();
    expect(
      refundProblem(
        { ...paid, status: "partially_refunded", amount_refunded: 100 },
        190,
        {
          now,
        },
      ),
    ).toBeNull();
  });

  it("refuses more than is left", () => {
    expect(refundProblem(paid, 290.01, { now })).toMatch(/At most 290.00/);
    expect(refundProblem(paid, 200, { now, pendingRefunds: 100 })).toMatch(
      /At most 190.00/,
    );
  });

  it("refuses unpaid, failed and fully refunded invoices", () => {
    expect(
      refundProblem({ ...paid, status: "pending" }, null, { now }),
    ).toMatch(/Only a paid invoice/);
    expect(
      refundProblem({ ...paid, status: "refunded" }, null, { now }),
    ).toMatch(/already been refunded in full/);
  });

  it("refuses charges older than PayPal's 180-day window", () => {
    expect(
      refundProblem({ ...paid, paid_at: "2026-04-01T00:00:00Z" }, null, {
        now,
      }),
    ).toMatch(/180 days/);
  });

  it("refuses an invoice with no PayPal transaction", () => {
    expect(
      refundProblem({ ...paid, paypal_txn_id: null }, null, { now }),
    ).toMatch(/no PayPal transaction/);
  });

  it("refuses zero, negative and sub-cent amounts", () => {
    expect(refundProblem(paid, 0, { now })).toMatch(/above 0/);
    expect(refundProblem(paid, -5, { now })).toMatch(/above 0/);
    expect(refundProblem(paid, 10.005, { now })).toMatch(/2 decimals/);
  });

  it("says when the rest is already being refunded", () => {
    expect(refundProblem(paid, null, { now, pendingRefunds: 290 })).toMatch(
      /already in progress/,
    );
  });
});

describe("parseRefundEvent", () => {
  it("reads a subscription sale refund", () => {
    expect(
      parseRefundEvent("PAYMENT.SALE.REFUNDED", {
        id: "R-1",
        sale_id: "SALE-1",
        state: "completed",
        amount: { total: "29.00", currency: "USD" },
      }),
    ).toEqual({
      refundId: "R-1",
      txnId: "SALE-1",
      amount: 29,
      currency: "USD",
      state: "completed",
    });
  });

  it("reads a capture refund, finding the capture in its up link", () => {
    expect(
      parseRefundEvent("PAYMENT.CAPTURE.REFUNDED", {
        id: "R-2",
        status: "COMPLETED",
        amount: { value: "12.50", currency_code: "USD" },
        links: [
          {
            rel: "up",
            href: "https://api-m.paypal.com/v2/payments/captures/CAP-9",
          },
        ],
      }),
    ).toEqual({
      refundId: "R-2",
      txnId: "CAP-9",
      amount: 12.5,
      currency: "USD",
      state: "completed",
    });
  });

  it("returns null for an unreadable event", () => {
    expect(parseRefundEvent("PAYMENT.SALE.REFUNDED", { id: "R-3" })).toBeNull();
    expect(parseRefundEvent("PAYMENT.CAPTURE.REFUNDED", null)).toBeNull();
    expect(parseRefundEvent("SOMETHING.ELSE", { id: "x" })).toBeNull();
  });
});

describe("refundStateOf", () => {
  it("maps PayPal statuses", () => {
    expect(refundStateOf("COMPLETED")).toBe("completed");
    expect(refundStateOf("completed")).toBe("completed");
    expect(refundStateOf("PENDING")).toBe("pending");
    expect(refundStateOf("CANCELLED")).toBe("failed");
    expect(refundStateOf(undefined)).toBe("failed");
  });
});
