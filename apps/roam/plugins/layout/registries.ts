// How the layout's registry of tab actions composes (`PaneTabMenuActions`); pure, so it is one test.

import type { ComposeContext, RegistryTable } from "@earendil-works/pi-roam/v1";
import type { PaneTabMenuAction } from "./contract.web.ts";

/**
 * Every contribution's actions by `order`, ties in plugin order (a stable sort); an id contributed twice is reported,
 * the first in plugin order kept.
 */
export function composeTabActions(
	table: RegistryTable<readonly PaneTabMenuAction[]>,
	{ report }: ComposeContext,
): readonly PaneTabMenuAction[] {
	const byId = new Map<string, { readonly action: PaneTabMenuAction; readonly plugin: string }>();
	for (const { value, plugin } of table)
		for (const action of value) {
			const taken = byId.get(action.id);
			if (taken === undefined) byId.set(action.id, { action, plugin });
			else report({ message: `"${action.id}" is contributed twice`, plugins: [taken.plugin, plugin] });
		}
	return [...byId.values()].map(({ action }) => action).sort((a, b) => a.order - b.order);
}
