import { totalBottles } from "./billUtils";

// Bottles of one order: the stored total, or worked out from its lines when the
// stored total is missing.
export function orderBottles(order) {
  if (order?.total_bottles === null || order?.total_bottles === undefined || order?.total_bottles === "") {
    return totalBottles(order?.items || []);
  }
  return Number(order.total_bottles) || 0;
}

// GST vs Non-GST bottle totals (and the grand total) for the orders shown on screen.
export function gstBottleTotals(orders = []) {
  const totals = { gst: { bottles: 0, orders: 0 }, nonGst: { bottles: 0, orders: 0 }, all: { bottles: 0, orders: 0 } };
  for (const o of orders) {
    const bucket = o?.has_gst ? totals.gst : totals.nonGst;
    bucket.bottles += orderBottles(o);
    bucket.orders += 1;
  }
  totals.all.bottles = totals.gst.bottles + totals.nonGst.bottles;
  totals.all.orders = totals.gst.orders + totals.nonGst.orders;
  return totals;
}
