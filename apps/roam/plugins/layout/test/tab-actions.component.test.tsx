// Plugins' items on a pane tab's menus (`PaneTabMenuActions`, `tab-actions.ts`) in a page with the layout's real page
// facet and two contributing facets: a right click offers them for the tab clicked, also one not shown; the band's ⋯
// and a phone's sheet for the tab shown; each action gets that tab's pane, title and subject and shows only where it
// applies, after the built-in close items, which stay. A lone permanent tab has a ⋯ only for an action on it. A call
// out disables the plugins' items, done it closes its menu, refused it says so there, and one answering after its menu
// closed closes no other, also the same menu opened again while it still leaves. A phone sheet full of actions keeps
// its tabs. A late move of an action goes only while its menu is open on that thing; a pane showing another thing, or
// none, starts clean, yet a success still closes the menu once that thing is told again; a refusal is brought into
// sight.

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { DESKTOP, ids, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { type ComponentPage, closePage, componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { DeleteIcon } from "@earendil-works/pi-roam/v1/web";
import {
	type PaneId,
	PaneLayout,
	type PaneSubject,
	type PaneTabMenuAction,
	PaneTabMenuActions,
	type PaneTabTarget,
	paneTree,
} from "@earendil-works/pi-roam/v1/web/layout";
import { waitFor } from "@testing-library/dom";
import { useState } from "react";
import { messages } from "../messages.ts";

const chat = "chat" as PaneId;
const plan = "plan" as PaneId;
const notes = "notes" as PaneId;

/** A kind of the host's panes' things. */
const kindOf = (name: "plan" | "note") => `acme.tabs.${name}` as PaneSubject["thingKind"];

/** What a pane named `name` shows, for its host: a thing of the host's own screen. */
const subjectOf = (name: string): PaneSubject => ({
	kind: "thing",
	thing: ids.thing(name),
	thingKind: kindOf(name === "plan" ? "plan" : "note"),
	workspace: ids.workspace("screen"),
	livesIn: ids.workspace("screen"),
	shownIn: ids.workspace("screen"),
});

/** The calls the actions got, and the ones held for the case to answer. */
const calls: { readonly action: string; readonly tab: PaneTabTarget }[] = [];
const held: { readonly resolve: () => void; readonly reject: (error: Error) => void }[] = [];

/** An action at `order` recording its call; `held`: it answers when the case says. */
const action = (id: string, order: number, more: Partial<PaneTabMenuAction> = {}): PaneTabMenuAction => ({
	id,
	order,
	title: messages.message("unseen"),
	run: async (tab) => {
		calls.push({ action: id, tab });
	},
	...more,
});

/** One plugin's actions: one on every tab after the other plugin's, one on plans alone. */
const first = defineFacet((_host, self) => {
	self.contribute(PaneTabMenuActions, [
		action("a.every", 80),
		action("a.plan", 70, { icon: DeleteIcon, appliesTo: (tab) => tab.subject?.thingKind === kindOf("plan") }),
	]);
});

/** Another plugin's action on every tab with a subject, answered by the case. */
const second = defineFacet((_host, self) => {
	self.contribute(PaneTabMenuActions, [
		action("b.held", 75, {
			appliesTo: (tab) => tab.subject !== undefined,
			run: (tab) => {
				calls.push({ action: "b.held", tab });
				return new Promise((resolve, reject) => held.push({ resolve, reject }));
			},
		}),
	]);
});

/** The layout, and the things plugin, whose sheet, rows and error line its menus draw. */
const BUILT_INS = ["layout", "things"];

const FACETS = [
	{ name: "tabs-a", facet: first },
	{ name: "tabs-b", facet: second },
];

/** Sets what the drawn host's `plan` pane shows (`shows`). */
let show: (name: string | undefined) => void = () => undefined;

/**
 * A host of `chat` (permanent, no subject), `plan`, `notes` and `more` further panes in one group, `plan` shown: the
 * `plan` pane shows the thing `shows` names, until `show` says another.
 */
function Host({ more = 0 }: { readonly more?: number }) {
	const [shows, setShows] = useState<string | undefined>("plan");
	show = setShows;
	const tabs = [chat, plan, notes, ...Array.from({ length: more }, (_, index) => `more${index}` as PaneId)];
	const panes = tabs.map((pane) => ({
		pane,
		title: pane,
		closable: pane !== chat,
		subject: pane === chat ? undefined : pane !== plan ? subjectOf(pane) : shows ? subjectOf(shows) : undefined,
		content: <p data-content={pane} />,
	}));
	return (
		<PaneLayout
			focused={plan}
			onChange={() => undefined}
			onClose={() => undefined}
			onFocus={() => undefined}
			panes={panes}
			tree={{ ...paneTree(tabs), active: plan }}
		/>
	);
}

/** A host of the permanent `chat` alone. */
function Lone() {
	return (
		<PaneLayout
			focused={chat}
			onChange={() => undefined}
			onClose={() => undefined}
			onFocus={() => undefined}
			panes={[{ pane: chat, title: chat, closable: false, content: <p data-content={chat} /> }]}
			tree={paneTree([chat])}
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

/** Whether an item is disabled: a menu's item says so in its data, a sheet's row is a disabled button. */
const disabled = async (pane: PaneId, id: string) => (await item(pane, id)).matches(":disabled, [data-disabled]");

/** Each item of `pane`'s open menu, once it shows: a plugin's by its id, else its words. */
async function items(pane: PaneId): Promise<readonly (string | null | undefined)[]> {
	await drawn(`[data-pane-menu='${pane}'][data-open] [role='menuitem']`);
	return [...document.querySelectorAll<HTMLElement>(`[data-pane-menu='${pane}'] [role='menuitem']`)].map(
		(item) => item.dataset.paneAction ?? item.textContent,
	);
}

/** Action `id` in `pane`'s open menu. */
const item = (pane: PaneId, id: string) => drawn(`[data-pane-menu='${pane}'] [data-pane-action='${id}']`);

const BUILT_IN = ["Close", "Close others", "Close to the right", "Close all"];

describe("a tab's actions", () => {
	let page: ComponentPage | undefined;
	afterEach(() => {
		calls.length = 0;
		held.length = 0;
		return closePage();
	});

	/** `host` drawn at `viewport` with the two plugins' actions. */
	async function opened(viewport: Viewport = DESKTOP, host = <Host />): Promise<ComponentPage> {
		page = await componentPage({ builtIns: BUILT_INS, viewport, facets: FACETS });
		page.render(host);
		await drawn("[data-content]");
		return page;
	}

	it("are offered by a right click for the tab clicked, also one not shown, after the close items", async () => {
		const page = await opened();
		await page.user.click(await drawn("[data-pane-tab='notes']"), "right");
		assert.deepEqual(await items(notes), [...BUILT_IN, "b.held", "a.every"], "a.plan applies to plans only");
		await page.user.click(await item(notes, "a.every"));
		await gone("[data-pane-menu='notes'][data-open]");
		assert.deepEqual(calls, [
			{ action: "a.every", tab: { pane: notes, title: "notes", subject: subjectOf("notes") } },
		]);
		await page.user.click(await drawn("[data-pane-tab='chat']"), "right");
		assert.deepEqual(await items(chat), [...BUILT_IN, "a.every"], "a permanent tab without a subject");
		assert.deepEqual(page.errors, []);
	});

	it("are offered by the group's ⋯ for the tab shown", async () => {
		const page = await opened();
		await page.user.click(await drawn("[data-pane-group-menu]"));
		// The tabs' picks, the close items (Close others, to the right, all) and the actions by order.
		assert.deepEqual((await items(plan)).slice(3), [...BUILT_IN, "a.plan", "b.held", "a.every"]);
		await page.user.click(await item(plan, "a.plan"));
		await gone("[data-pane-menu='plan'][data-open]");
		assert.deepEqual(calls, [{ action: "a.plan", tab: { pane: plan, title: "plan", subject: subjectOf("plan") } }]);
		assert.deepEqual(page.errors, []);
	});

	it("are offered by a phone's sheet for the tab shown, closing it once done", async () => {
		const page = await opened(PHONE);
		await page.user.click(await drawn("[data-pane-group-menu]"));
		await drawn("[data-pane-menu='plan'] [data-pane-action='a.plan']");
		assert.deepEqual(
			[...document.querySelectorAll<HTMLElement>("[data-pane-menu='plan'] [data-pane-action]")].map(
				(row) => row.dataset.paneAction,
			),
			["a.plan", "b.held", "a.every"],
		);
		await page.user.click(await item(plan, "b.held"));
		await waitFor(() => assert.equal(held.length, 1));
		assert.ok(document.querySelector("[data-pane-menu='plan']") !== null, "open while the call is out");
		held[0]!.resolve();
		await gone("[data-pane-menu='plan']");
		assert.deepEqual(calls, [{ action: "b.held", tab: { pane: plan, title: "plan", subject: subjectOf("plan") } }]);
		assert.deepEqual(page.errors, []);
	});

	it("are disabled while a call is out, the close items not, and a refusal shows in the menu", async () => {
		const page = await opened();
		await page.user.click(await drawn("[data-pane-tab='plan']"), "right");
		await page.user.click(await item(plan, "b.held"));
		await waitFor(async () => assert.ok((await item(plan, "a.every")).hasAttribute("data-disabled"), "disabled"));
		const close = document.querySelector("[data-pane-menu='plan'] [role='menuitem']:not([data-pane-action])");
		assert.ok(close?.textContent === "Close" && !close.hasAttribute("data-disabled"), "Close stays offered");
		held[0]!.reject(new Error("The plan is locked."));
		await waitFor(() =>
			assert.equal(
				document.querySelector("[data-pane-menu='plan'] [data-error-line]")?.textContent,
				"The plan is locked.",
			),
		);
		assert.ok(!(await item(plan, "a.every")).hasAttribute("data-disabled"), "offered again");
		assert.deepEqual(page.errors, []);
	});

	it("answering after its menu closed closes no menu opened since", async () => {
		const page = await opened();
		await page.user.click(await drawn("[data-pane-tab='plan']"), "right");
		await page.user.click(await item(plan, "b.held"));
		await waitFor(() => assert.equal(held.length, 1));
		await page.user.keyboard("{Escape}");
		await gone("[data-pane-menu='plan'][data-open]");
		await page.user.click(await drawn("[data-pane-tab='plan']"), "right");
		assert.ok(!(await item(plan, "b.held")).hasAttribute("data-disabled"), "a new opening starts clean");
		held[0]!.resolve();
		await page.loaded();
		assert.ok(document.querySelector("[data-pane-menu='plan'][data-open]") !== null, "still open");
		assert.deepEqual(page.errors, []);
	});

	it("move through the links they are given, to the pane's thing", async () => {
		const moving = defineFacet((_host, self) => {
			self.contribute(PaneTabMenuActions, [
				action("c.settings", 1, {
					run: async ({ subject }, _ctx, links) => {
						if (subject !== undefined) links.open(subject, { kind: "settings" });
					},
				}),
			]);
		});
		page = await componentPage({
			builtIns: BUILT_INS,
			viewport: DESKTOP,
			facets: [{ name: "tabs-c", facet: moving }],
		});
		page.render(<Host />);
		await page.user.click(await drawn("[data-pane-tab='notes']"), "right");
		const since = page.moves.length;
		await page.user.click(await item(notes, "c.settings"));
		await gone("[data-pane-menu='notes'][data-open]");
		assert.deepEqual(page.moves.slice(since), [
			{ kind: "push", to: `/at/w/${ids.workspace("screen")}/t/${ids.thing("notes")}/settings` },
		]);
		assert.deepEqual(page.errors, []);
	});

	it("leave a phone sheet's tab choices in sight however many there are", async () => {
		const many = defineFacet((_host, self) => {
			self.contribute(
				PaneTabMenuActions,
				Array.from({ length: 16 }, (_, index) => action(`c.${index}`, index)),
			);
		});
		page = await componentPage({ builtIns: BUILT_INS, viewport: PHONE, facets: [{ name: "tabs-c", facet: many }] });
		// Tabs enough that their list scrolls within the sheet.
		page.render(<Host more={12} />);
		await page.user.click(await drawn("[data-pane-group-menu]"));
		const last = await item(plan, "c.15");
		await page.loaded();
		const choices = (await drawn("[data-pane-menu='plan'] [data-pane-pick='chat']")).closest("ul")!;
		assert.ok(choices.clientHeight > 0, "tab choices in sight");
		assert.ok(choices.scrollHeight > choices.clientHeight, "the other tabs scroll in their list");
		// The sheet's body scrolls on to the actions below, the last one among them.
		const body = choices.parentElement!;
		assert.equal(getComputedStyle(body).overflowY, "auto");
		assert.ok(body.scrollHeight > body.clientHeight, "more below the tabs than fits");
		last.scrollIntoView({ block: "nearest" });
		await page.user.click(last);
		await gone("[data-pane-menu='plan']");
		assert.equal(calls[0]?.action, "c.15");
		assert.deepEqual(page.errors, []);
	});

	for (const [form, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const) {
		/** `plan`'s menu opened: its tab's context menu, on a phone the sheet. */
		const openPlan = async (page: ComponentPage) => {
			if (viewport.phone) await page.user.click(await drawn("[data-pane-group-menu]"));
			else await page.user.click(await drawn("[data-pane-tab='plan']"), "right");
		};

		/** The page with an action that moves to another thing once the case lets it; `opened` counts its moves asked. */
		const late = async () => {
			const asked = { count: 0 };
			const facet = defineFacet((_host, self) => {
				self.contribute(PaneTabMenuActions, [
					action("c.late", 1, {
						run: async (_tab, _ctx, links) => {
							await new Promise<void>((resolve, reject) => held.push({ resolve, reject }));
							links.open(subjectOf("other"), { kind: "settings" });
							asked.count++;
						},
					}),
				]);
			});
			page = await componentPage({ builtIns: BUILT_INS, viewport, facets: [{ name: "tabs-c", facet }] });
			page.render(<Host />);
			await openPlan(page);
			await page.user.click(await item(plan, "c.late"));
			await waitFor(() => assert.equal(held.length, 1));
			return { page, asked };
		};

		const to = () => `/at/w/${ids.workspace("screen")}/t/${ids.thing("other")}/settings`;

		it(`move where an action asks late while its menu is still open (${form})`, async () => {
			const { page } = await late();
			const since = page.moves.length;
			held[0]!.resolve();
			await waitFor(() => assert.equal(page.moves.at(-1)?.to, to()));
			// On a phone the page takes the sheet's entry.
			assert.equal(page.moves[since]?.kind, viewport.phone ? "replace" : "push");
			assert.deepEqual(page.errors, []);
		});

		it(`move nowhere for a menu dismissed and opened again (${form})`, async () => {
			const { page, asked } = await late();
			await page.user.keyboard("{Escape}");
			await gone("[data-pane-menu='plan']");
			await openPlan(page);
			await item(plan, "c.late");
			await page.loaded();
			const since = page.moves.length;
			const shown = location.pathname;
			held[0]!.resolve();
			await waitFor(() => assert.equal(asked.count, 1));
			await page.loaded();
			assert.deepEqual(page.moves.slice(since), [], "no move");
			assert.equal(location.pathname, shown);
			assert.ok(document.querySelector("[data-pane-menu='plan']") !== null, "the new menu stays");
			assert.deepEqual(page.errors, []);
		});

		it(`move and show nothing once the pane's thing is no longer told (${form})`, async () => {
			const { page, asked } = await late();
			// Access lost, say: the host no longer says what the pane shows.
			show(undefined);
			await page.loaded();
			const since = page.moves.length;
			const shown = location.pathname;
			held[0]!.resolve();
			await waitFor(() => assert.equal(asked.count, 1));
			await page.loaded();
			assert.deepEqual(page.moves.slice(since), [], "no move");
			assert.equal(location.pathname, shown);
			assert.ok(document.querySelector("[data-pane-menu='plan']") !== null, "the menu stays");
			assert.equal(await disabled(plan, "c.late"), false, "offered anew");
			// Nor does a refusal of a call from before the thing was told again.
			await page.user.click(await item(plan, "c.late"));
			await waitFor(() => assert.equal(held.length, 2));
			show("plan");
			await waitFor(async () => assert.equal(await disabled(plan, "c.late"), false, "clean again"));
			held[1]!.reject(new Error("The plan is locked."));
			await page.loaded();
			assert.ok(document.querySelector("[data-pane-menu='plan'] [data-error-line]") === null, "not this one's");
			assert.deepEqual(page.errors, []);
		});

		/** Lets call `at` succeed, and waits until its late move was asked and the page settled. */
		const succeed = async (page: ComponentPage, asked: { readonly count: number }, at = 0) => {
			const before = asked.count;
			held[at]!.resolve();
			await waitFor(() => assert.equal(asked.count, before + 1));
			await page.loaded();
		};

		for (const when of ["after the thing is told again", "while the thing is not told"]) {
			it(`close its menu for a success ${when}, moving nowhere (${form})`, async () => {
				const { page, asked } = await late();
				const since = page.moves.length;
				const shown = location.pathname;
				show(undefined);
				await page.loaded();
				if (when === "while the thing is not told") {
					await succeed(page, asked);
					assert.ok(document.querySelector("[data-pane-menu='plan']") !== null, "open while not told");
					show("plan");
				} else {
					show("plan");
					await page.loaded();
					await succeed(page, asked);
				}
				await gone("[data-pane-menu='plan']");
				assert.equal(location.pathname, shown);
				// The sheet's own close goes back; nothing goes to the action's thing.
				assert.ok(
					page.moves.slice(since).every((move) => move.to !== to()),
					"no move of the action's",
				);
				assert.deepEqual(page.errors, []);
			});
		}

		it(`keep its menu for a success once another thing was shown (${form})`, async () => {
			const { page, asked } = await late();
			show(undefined);
			await page.loaded();
			await succeed(page, asked);
			show("replacement");
			await page.loaded();
			show("plan");
			await page.loaded();
			assert.ok(document.querySelector("[data-pane-menu='plan']") !== null, "stays");
			assert.deepEqual(page.errors, []);
		});

		it(`keep its menu for a success of a call picked before another (${form})`, async () => {
			const { page, asked } = await late();
			show(undefined);
			await page.loaded();
			show("plan");
			// The plan's own items are mounted anew: wait for them before pressing.
			await page.loaded();
			assert.equal(await disabled(plan, "c.late"), false, "offered anew");
			await page.user.click(await item(plan, "c.late"));
			await waitFor(() => assert.equal(held.length, 2));
			await succeed(page, asked);
			assert.ok(document.querySelector("[data-pane-menu='plan']") !== null, "the newer call still out");
			await succeed(page, asked, 1);
			await gone("[data-pane-menu='plan']");
			assert.deepEqual(page.errors, []);
		});

		it(`keep its menu for a call picked while the thing was not told, once it is (${form})`, async () => {
			const { page, asked } = await late();
			show(undefined);
			await waitFor(async () => assert.equal(await disabled(plan, "c.late"), false, "offered anew"));
			await page.user.click(await item(plan, "c.late"));
			await waitFor(() => assert.equal(held.length, 2));
			show("plan");
			await page.loaded();
			show(undefined);
			await page.loaded();
			await succeed(page, asked, 1);
			assert.ok(document.querySelector("[data-pane-menu='plan']") !== null, "stays");
			assert.deepEqual(page.errors, []);
		});

		it(`start clean where the pane comes to show another thing (${form})`, async () => {
			const page = await opened(viewport);
			await openPlan(page);
			await page.user.click(await item(plan, "b.held"));
			await waitFor(() => assert.equal(held.length, 1));
			show("replacement");
			await waitFor(async () => assert.equal(await disabled(plan, "b.held"), false, "clean"));
			held[0]!.reject(new Error("The plan is locked."));
			await page.loaded();
			assert.ok(document.querySelector("[data-pane-menu='plan'] [data-error-line]") === null, "not the last one's");
			await page.user.click(await item(plan, "b.held"));
			await waitFor(() => assert.equal(held.length, 2));
			assert.equal(calls.at(-1)?.tab.subject?.thing, ids.thing("replacement"));
			assert.deepEqual(page.errors, []);
		});

		it(`show a refusal where the person can see it, in a menu scrolled far (${form})`, async () => {
			const many = defineFacet((_host, self) => {
				self.contribute(
					PaneTabMenuActions,
					Array.from({ length: 35 }, (_, index) =>
						action(`c.${index}`, index, {
							run: () => Promise.reject(new Error("The plan is locked.")),
						}),
					),
				);
			});
			page = await componentPage({ builtIns: BUILT_INS, viewport, facets: [{ name: "tabs-c", facet: many }] });
			page.render(<Host />);
			await openPlan(page);
			const last = await item(plan, "c.34");
			await page.loaded();
			last.scrollIntoView({ block: "nearest" });
			await page.user.click(last);
			await waitFor(() => {
				const line = document.querySelector("[data-pane-menu='plan'] [data-error-line]");
				assert.equal(line?.textContent, "The plan is locked.");
				const { left, top, width, height } = line.getBoundingClientRect();
				const at = document.elementFromPoint(left + width / 2, top + height / 2);
				assert.ok(at !== null && line.contains(at), `in sight: at ${Math.round(top)}px`);
			});
			assert.deepEqual(page.errors, []);
		});
	}

	for (const [menu, button, trigger] of [
		["a tab's context menu", "right", "[data-pane-tab='plan']"],
		["the group's ⋯", "left", "[data-pane-group-menu]"],
	] as const) {
		it(`start clean in ${menu} opened again while its last opening still leaves`, async () => {
			const page = await opened();
			/** A press by hand, which waits for nothing: at the start of `element`, clear of a popup at its middle. */
			const press = async (x: number, y: number, pressed: "left" | "right" = "left") => {
				await page.user.mouse.move({ x, y });
				await page.user.mouse.down(pressed);
				await page.user.mouse.up();
			};
			const { left, top, height } = (await drawn(trigger)).getBoundingClientRect();
			const open = () => press(left + 4, top + height / 2, button);
			await open();
			await page.user.click(await item(plan, "b.held"));
			await waitFor(() => assert.equal(held.length, 1));
			const popup = await drawn("[data-pane-menu='plan']");
			// A slow exit, so the menu is still leaving when it opens again, however slow the machine.
			popup.style.transitionDuration = "5s";
			// A press outside dismisses it; it opens again before its exit ends.
			await press(innerWidth - 5, innerHeight - 5);
			await open();
			await drawn("[data-pane-menu='plan'][data-open]");
			assert.ok(document.querySelector("[data-pane-menu='plan']") === popup, "the leaving popup taken up again");
			assert.ok(!(await item(plan, "b.held")).hasAttribute("data-disabled"), "a new opening holds nothing");
			held[0]!.resolve();
			await page.loaded();
			assert.ok(document.querySelector("[data-pane-menu='plan'][data-open]") !== null, "still open");
			assert.deepEqual(page.errors, []);
		});
	}

	for (const [form, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const) {
		it(`give a lone permanent tab a ⋯ for the one that applies (${form})`, async () => {
			const page = await opened(viewport, <Lone />);
			await page.user.click(await drawn("[data-pane-group-menu]"));
			await drawn("[data-pane-menu='chat'] [data-pane-action='a.every']");
			assert.deepEqual(page.errors, []);
		});
	}

	it("leave a lone permanent tab without a ⋯ where none applies", async () => {
		page = await componentPage({ builtIns: BUILT_INS, viewport: DESKTOP, facets: [FACETS[1]!] });
		page.render(<Lone />);
		await drawn("[data-pane-tab='chat']");
		await page.loaded();
		assert.ok(document.querySelector("[data-pane-group-menu]") === null, "no ⋯");
		assert.deepEqual(page.errors, []);
	});
});
