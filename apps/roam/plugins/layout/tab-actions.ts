// The plugins' items on a pane tab's menus (`PaneTabMenuActions`): which of them a tab has, and one opening's calls,
// which `tab-bar.tsx` and `tab-menu.tsx` draw.

import { type Links, useAction, useLinks, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useRef } from "react";
import { type Pane, type PaneTabMenuAction, PaneTabMenuActions, type PaneTabTarget } from "./contract.web.ts";

/** What a menu knows of a tab: a band's model and a host's pane both hold it. */
type Tab = Pick<Pane, "pane" | "title" | "subject">;

/** What an action is given of `tab`: the same fields from every menu. */
export function targetOf(tab: Tab): PaneTabTarget {
	return { pane: tab.pane, title: tab.title, subject: tab.subject };
}

/** Of `actions`, those that apply to `tab`. */
export function actionsFor(actions: readonly PaneTabMenuAction[], tab: PaneTabTarget): readonly PaneTabMenuAction[] {
	return actions.filter((action) => action.appliesTo === undefined || action.appliesTo(tab));
}

/** The registry's actions, in order; none while no plugin adds one. */
export function useTabActions(): readonly PaneTabMenuAction[] {
	return useRegistry(PaneTabMenuActions) ?? NO_ACTIONS;
}

const NO_ACTIONS: readonly PaneTabMenuAction[] = [];

/**
 * One opening of a tab's menu: its actions, whether a call is out, the last refusal's words, and the way to run one.
 */
export type OpenedTabActions = {
	readonly items: readonly PaneTabMenuAction[];
	readonly pending: boolean;
	readonly error: string | undefined;
	readonly run: (action: PaneTabMenuAction) => void;
};

/** Told as a picked call starts; answers what its success calls (`TabOpening`, which closes the menu). */
export type BeginAction = () => () => void;

/**
 * `tab`'s actions for a menu open on it. Call it in what only an open menu mounts, keyed by the tab's pane and then by
 * `subject.thing`, so another opening, tab or thing starts clean, and so does a tab whose thing is no longer told
 * (access to it may be lost): a popup keeps its children while it leaves, so there mount on `popup.open`. Once that is
 * gone the `links` its calls were given move nowhere and their refusals show nowhere. A call's success goes to `begin`,
 * which the opening holds: it outlives this.
 */
export function useOpenedTabActions(tab: Tab, begin: BeginAction): OpenedTabActions {
	const actions = useTabActions();
	const target = targetOf(tab);
	const links = useLinks();
	const call = useAction();
	const shown = useRef(false);
	// A layout effect: cleared in the commit that takes the menu away, before any answer can run on.
	useLayoutEffect(() => {
		shown.current = true;
		return () => {
			shown.current = false;
		};
	}, []);
	return {
		items: actionsFor(actions, target),
		pending: call.pending,
		error: call.error,
		run: (action) => {
			const scoped: Pick<Links, "open"> = {
				open: (to, destination) => {
					if (shown.current) links.open(to, destination);
				},
			};
			// Begun inside the call, so a second press answered `busy` begins nothing.
			void call.run(async (ctx) => {
				const done = begin();
				await action.run(target, ctx, scoped);
				done();
			});
		},
	};
}
