import { describe, expect, it } from "vitest";

import { gstBottleTotals, orderBottles } from "@/lib/orderTotals";

describe("orderTotals", () => {
  it("splits bottles and order counts into GST and Non-GST", () => {
    const orders = [
      { has_gst: true, total_bottles: 264 },
      { has_gst: true, total_bottles: 268 },
      { has_gst: false, total_bottles: 240 },
      { has_gst: false, total_bottles: 360 },
      { has_gst: false, total_bottles: 60 },
    ];
    expect(gstBottleTotals(orders)).toEqual({
      gst: { bottles: 532, orders: 2 },
      nonGst: { bottles: 660, orders: 3 },
      all: { bottles: 1192, orders: 5 },
    });
  });

  it("counts an order with no GST flag as Non-GST", () => {
    expect(gstBottleTotals([{ total_bottles: 96 }]).nonGst).toEqual({ bottles: 96, orders: 1 });
  });

  it("works out bottles from the lines when the stored total is missing (30 per Petbottle crate, 24 otherwise)", () => {
    const order = {
      has_gst: true,
      items: [
        { category: "Goli Fizz", crates: 2, loose: 4 }, // 52
        { category: "Petbottle", crates: 1, loose: 0 }, // 30
      ],
    };
    expect(orderBottles(order)).toBe(82);
  });

  it("keeps a stored total of 0 as 0", () => {
    expect(orderBottles({ total_bottles: 0, items: [{ category: "Goli Fizz", crates: 5 }] })).toBe(0);
  });

  it("gives zeros for an empty list", () => {
    expect(gstBottleTotals([])).toEqual({ gst: { bottles: 0, orders: 0 }, nonGst: { bottles: 0, orders: 0 }, all: { bottles: 0, orders: 0 } });
  });
});
