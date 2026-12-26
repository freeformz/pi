// How the tab actions compose (`registries.ts`): one array per facet, in Chord's plugin order; by `order`, ties in
// plugin order, an id contributed twice reported and the first kept.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RegistryConflict } from "@earendil-works/pi-roam/v1";
import type { PaneTabMenuAction } from "../contract.web.ts";
import { messages } from "../messages.ts";
import { composeTabActions } from "../registries.ts";

/** An action `id` at `order`. */
const action = (id: string, order: number): PaneTabMenuAction => ({
	id,
	order,
	title: messages.message("closeTab"),
	run: async () => {},
});

/** The ids of the actions composed from `entries` by plugin, in that (plugin) order, and what was reported. */
function composed(...entries: readonly (readonly [string, readonly PaneTabMenuAction[]])[]) {
	const reported: RegistryConflict[] = [];
	const actions = composeTabActions(
		entries.map(([plugin, value]) => ({ plugin, version: 1, value })),
		{ report: (conflict) => reported.push(conflict) },
	);
	return { ids: actions.map((one) => one.id), orders: actions.map((one) => one.order), reported };
}

describe("the tab actions' registry", () => {
	it("orders actions by order, ties in plugin order, across every facet's array", () => {
		const { ids, reported } = composed(
			["a", [action("a.late", 80), action("a.tie", 70)]],
			["b", [action("b.tie", 70), action("b.early", 10)]],
		);
		assert.deepEqual(ids, ["b.early", "a.tie", "b.tie", "a.late"]);
		assert.deepEqual(reported, []);
	});

	it("reports an id contributed twice and keeps the first", () => {
		const { ids, orders, reported } = composed(["a", [action("x.one", 10)]], ["b", [action("x.one", 5)]]);
		assert.deepEqual([ids, orders], [["x.one"], [10]]);
		assert.deepEqual(reported, [{ message: '"x.one" is contributed twice', plugins: ["a", "b"] }]);
	});
});
