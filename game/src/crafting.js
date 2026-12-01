// Recipes and the bench: which of the seven things the desert lets you make, what each costs, and what
// making one does — a structure added to the hotbar, a torch in your off hand, a spear in your right.

import { RECIPES, BUILDS, BUILD_IDS } from './config.js';
import { canAfford, missingFor, spend } from './inventory.js';

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) ?? null;
}

export function createWorkbench() {
  return {
    stock: { campfire: 0, awning: 0, palisade: 0, beacon: 0 },
    equipment: { torch: false, spear: false },
    crafted: {},
  };
}

/** Whether a recipe can be made now, and if not, exactly which items are short. */
export function recipeStatus(inv, bench, recipe) {
  const affordable = canAfford(inv, recipe.cost);
  const missing = missingFor(inv, recipe.cost);
  const owned = recipe.kind === 'torch' ? bench.equipment.torch : recipe.kind === 'spear' ? bench.equipment.spear : false;
  const blocked = owned && recipe.kind !== 'build';
  return { ok: affordable && !blocked, missing, affordable, owned };
}

/** Make one recipe. Returns { ok, id } so the caller can play a sound or show a line. */
export function craft(game, recipe) {
  const status = recipeStatus(game.inventory, game.bench, recipe);
  if (!status.ok) return { ok: false, reason: status.owned ? 'already carried' : 'not enough gathered' };
  spend(game.inventory, recipe.cost);
  game.bench.crafted[recipe.id] = (game.bench.crafted[recipe.id] ?? 0) + 1;
  if (recipe.kind === 'build') {
    game.bench.stock[recipe.id] += 1;
    return { ok: true, kind: 'build', structure: recipe.id, name: BUILDS[recipe.id].name };
  }
  game.bench.equipment[recipe.kind] = true;
  return { ok: true, kind: recipe.kind, name: recipe.name };
}

/** Hotbar slots 1-4: the four structures, their stock and whether they can be placed. */
export function hotbarRows(bench) {
  return BUILD_IDS.map((id, index) => ({
    key: `${index + 1}`,
    id,
    name: BUILDS[id].name,
    count: bench.stock[id],
  }));
}

/** The three gathering costs of the way out, as the objective panel shows them. */
export function beaconProgress(inv, bench) {
  const recipe = recipeById('beacon');
  const rows = [
    { item: 'wood', need: recipe.cost.wood, have: inv.counts.wood },
    { item: 'stone', need: recipe.cost.stone, have: inv.counts.stone },
    { item: 'ember', need: recipe.cost.ember, have: inv.counts.ember },
  ];
  return { rows, ready: bench.stock.beacon > 0 || rows.every((r) => r.have >= r.need) };
}
