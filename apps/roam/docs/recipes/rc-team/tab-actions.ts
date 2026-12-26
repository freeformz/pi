// The team plugin's item on pane tabs' menus (`PaneTabMenuActions`, `/v1/web/layout`): on the tab of a document living
// in the screen that shows it (in the coding app, a session's own document), "Document settings".
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import type { PaneTabMenuAction } from "@earendil-works/pi-roam/v1/web/layout";
import { messages } from "./messages.ts";
import { teamPlugin } from "./plugin.ts";

/** "Document settings" on the tab of a session's own document: its Settings face. */
export const DOCUMENT_SETTINGS: PaneTabMenuAction = {
	id: teamPlugin.id("document-settings"),
	title: messages.message("documentSettings"),
	order: 70,
	appliesTo: ({ subject }) => subject?.thingKind === DocumentKind.name && subject.livesIn === subject.shownIn,
	run: async ({ subject }, _ctx, links) => {
		// `appliesTo` offered it only with one.
		if (subject !== undefined) links.open(subject, { kind: "settings" });
	},
};
