// The six-slot inventory: what you have gathered, what a recipe may spend, and what the HUD draws.
// Small on purpose — the desert makes you choose which two things you can carry enough of.

import { ITEM_KEYS, ITEMS, INV_SLOTS } from './config.js';

export function createInventory() {
  const counts = {};
  for (const key of ITEM_KEYS) counts[key] = 0;
  return { counts, slots: INV_SLOTS };
}

export function countOf(inv, item) {
  return inv.counts[item] ?? 0;
}

/** Add up to `n` of an item; returns how many fitted (the rest is dropped on the sand). */
export function addItem(inv, item, n = 1) {
  if (!(item in inv.counts)) return 0;
  const before = inv.counts[item];
  inv.counts[item] = Math.min(99, before + n);
  return inv.counts[item] - before;
}

export function spend(inv, cost) {
  if (!canAfford(inv, cost)) return false;
  for (const [item, n] of Object.entries(cost)) inv.counts[item] -= n;
  return true;
}

export function canAfford(inv, cost) {
  return Object.entries(cost).every(([item, n]) => (inv.counts[item] ?? 0) >= n);
}

export function missingFor(inv, cost) {
  const missing = {};
  for (const [item, n] of Object.entries(cost)) {
    const lack = n - (inv.counts[item] ?? 0);
    if (lack > 0) missing[item] = lack;
  }
  return missing;
}

export function totalItems(inv) {
  return ITEM_KEYS.reduce((sum, key) => sum + inv.counts[key], 0);
}

/** The slots the HUD draws: item key, label, count, capacity colour. */
export function inventoryRows(inv) {
  return ITEM_KEYS.map((key) => ({ key, label: ITEMS[key].name, colour: ITEMS[key].colour, count: inv.counts[key] }));
}
