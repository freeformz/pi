// "Move document…" on a document's tab (`move-document.tsx`) in a page of a real browser on a real Pi, at phone and
// desktop: the base's move dialog stands after the press that asked for it (on a phone over the tab's sheet, which
// stays until the dialog ends), its Move moves the document, and closing it moves nothing. Run with `node --import
// @earendil-works/pi-roam/v1/testing/register --test ./test/move-document.test.tsx`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type DocumentId, DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { DESKTOP, ids, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { type PaneId, PaneLayout, paneTree } from "@earendil-works/pi-roam/v1/web/layout";
import { waitFor } from "@testing-library/dom";
import { Team } from "../contract.ts";

const pane = "notes" as PaneId;
const ACTION = "[data-pane-menu='notes'] [data-pane-action='acme.team.move-document']";

/** The document's tab in a layout of its own, as a session's area shows one of its own. */
function Host({ workspace, document: thing }: { readonly workspace: WorkspaceId; readonly document: DocumentId }) {
	return (
		<PaneLayout
			focused={pane}
			onChange={() => undefined}
			onClose={() => undefined}
			onFocus={() => undefined}
			panes={[
				{
					pane,
					title: "Notes",
					closable: true,
					subject: {
						kind: "thing",
						workspace,
						thing,
						thingKind: DocumentKind.name,
						livesIn: workspace,
						shownIn: workspace,
					},
					content: <p data-content="" />,
				},
			]}
			tree={paneTree([pane])}
		/>
	);
}

/** The first element `selector` matches, once drawn. */
function drawn(selector: string): Promise<HTMLElement> {
	return waitFor(() => {
		const element = document.querySelector<HTMLElement>(selector);
		assert.ok(element !== null, selector);
		return element;
	});
}

/** Waits until nothing matches `selector`. */
const gone = (selector: string) =>
	waitFor(() => assert.ok(document.querySelector(selector) === null, `${selector} gone`));

/** The page at `viewport` with a document's tab and a team to move it to, the action picked: the dialog open. */
async function asked(viewport: Viewport) {
	// The page loads the recipe plugin's own facet, every item it adds among them. The owner: a move asks Admin.
	const page = await componentPage({ viewport, as: "owner" });
	const other = await page.things.makeWorkspace({
		kind: Team.name,
		workspace: page.team,
		name: "Other",
		input: {},
		by: { kind: "plugin", plugin: ids.plugin("acme.team") },
	});
	const notes = await page.make(DocumentKind, { name: "Notes" });
	page.render(<Host document={notes} workspace={page.team} />);
	if (viewport.phone) await page.user.click(await drawn("[data-pane-group-menu]"));
	else await page.user.click(await drawn("[data-pane-tab='notes']"), "right");
	await page.user.click(await drawn(ACTION));
	await drawn(`[data-things-move='${notes}']`);
	await page.loaded();
	const moves = () => page.calls.log.filter((call) => call.method === "moveThing").map((call) => call.args);
	return { page, notes, other, moves };
}

for (const viewport of [PHONE, DESKTOP]) {
	const form = viewport.phone ? "phone" : "desktop";
	describe(`"Move document…" on a tab (${form})`, () => {
		it(`moves the document with the base's dialog, and the tab's menu closes (${form})`, async () => {
			const { page, notes, other, moves } = await asked(viewport);
			// A phone's dialog stands on the tab's sheet, still open.
			if (viewport.phone) assert.ok(document.querySelector(ACTION) !== null, "the tab's sheet waits under it");
			await page.user.click(await drawn(`[data-things-move-into='${other}']`));
			await page.user.click(await drawn(`[data-things-move-here='${other}']:not([disabled])`));
			await page.user.click(await drawn("[data-things-move-confirm]:not([disabled])"));
			await gone("[data-things-move]");
			await gone("[data-pane-menu='notes']");
			assert.deepEqual(moves(), [[{ from: page.team, thing: notes }]], "moved once");
			assert.deepEqual(page.errors, []);
		});

		it(`moves nothing where its dialog is closed (${form})`, async () => {
			const { page, moves } = await asked(viewport);
			await page.user.keyboard("{Escape}");
			await gone("[data-things-move]");
			await gone("[data-pane-menu='notes']");
			assert.deepEqual(moves(), []);
			assert.deepEqual(page.errors, []);
		});
	});
}
