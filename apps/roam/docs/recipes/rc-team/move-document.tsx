// "Move document…" on the tab of a document living in the screen that shows it (`PaneTabMenuActions`): the base's own
// `MoveDialog`, which picks the destination, moves and says a refusal. An action's `run` is no component: the dialog is
// drawn by a page hold (`pageHold`), and `run` stays pending until its sheet ends. The tab's menu, on a phone the sheet
// the dialog stands on, closes only then: closing it earlier would take the dialog with it.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { MoveDialog, pageHold } from "@earendil-works/pi-roam/v1/web";
import type { PaneSubject, PaneTabMenuAction } from "@earendil-works/pi-roam/v1/web/layout";
import { useSyncExternalStore } from "react";
import { messages } from "./messages.ts";
import { teamPlugin } from "./plugin.ts";

/** A move asked for: the document, its tab's title, and what ends the action's wait once the dialog's sheet ended. */
type Asked = { readonly subject: PaneSubject; readonly title: string; readonly answered: () => void };

/**
 * "Move document…" for the tabs' menus, its dialog's page hold added here: the facet contributes it with its other tab
 * actions (one array to a registry).
 */
export function moveDocument(self: FacetSelf): PaneTabMenuAction {
	// This facet's own, one dialog at a time: never module state, which would outlive a plugin reload.
	let current: Asked | undefined;
	const listeners = new Set<() => void>();
	const set = (next: Asked | undefined) => {
		current = next;
		for (const changed of listeners) changed();
	};
	const subscribe = (changed: () => void) => {
		listeners.add(changed);
		return () => listeners.delete(changed);
	};
	const read = () => current;

	function Dialog() {
		const open = useSyncExternalStore(subscribe, read);
		if (open === undefined) return null;
		const ended = () => {
			set(undefined);
			open.answered();
		};
		return (
			<MoveDialog
				from={open.subject.livesIn}
				key={open.subject.thing}
				kind={open.subject.thingKind}
				moving="thing"
				name={open.title}
				onClose={ended}
				thing={open.subject.thing}
			/>
		);
	}

	pageHold(self, Dialog);
	return {
		id: teamPlugin.id("move-document"),
		title: messages.message("moveDocument"),
		order: 80,
		appliesTo: ({ subject }) => subject?.thingKind === DocumentKind.name && subject.livesIn === subject.shownIn,
		run: ({ subject, title }) =>
			new Promise<void>((answered) => {
				// `appliesTo` offered it only with one. A dialog still open ends for whoever asked for it.
				if (subject === undefined) return answered();
				current?.answered();
				set({ subject, title, answered });
			}),
	};
}
