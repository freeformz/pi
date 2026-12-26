// The tabs' ⋯, shared by a desktop group, the phone chips and a session's phone strip. List tabs in strip
// order, including the ones in sight. The close actions are the same ones as a right-click on the shown tab, and so are
// the plugins' actions (`PaneTabMenuActions`), apart below them.

import { IconButton } from "@earendil-works/elanor-react";
import type { ThingId } from "@earendil-works/pi-roam/v1";
import {
	ActionRow,
	ChoiceRow,
	DescriptionIcon,
	ErrorLine,
	Menu,
	MoreHorizIcon,
	type Popup,
	RowList,
	RowSheet,
	useMessages,
	useMessageText,
	useNarrowViewport,
	usePopup,
	ViewAgendaIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useReducer, useRef, useState } from "react";
import type { PaneTabMenuProps } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { actionsFor, type BeginAction, targetOf, useOpenedTabActions, useTabActions } from "./tab-actions.ts";
import styles from "./tab-bar.module.css";
import type { PaneId } from "./tree.ts";

type MenuTab = PaneTabMenuProps["tabs"][number];

/** Nothing to choose or close for a single permanent tab: its ⋯ shows only for a plugin's action on it. */
export function PaneTabMenuImpl(props: PaneTabMenuProps) {
	const narrow = useNarrowViewport();
	const actions = useTabActions();
	const { tabs } = props;
	if (
		tabs.length === 0 ||
		(tabs.length === 1 && !tabs[0]!.closable && actionsFor(actions, targetOf(tabs[0]!)).length === 0)
	)
		return null;
	return narrow ? <TabSheet {...props} /> : <TabMenu {...props} />;
}

/** A permanent tab (like Chat) is never a close target. Don't offer three ways to close the same set. */
function actionsForShown(tabs: readonly MenuTab[], pane: PaneId): readonly CloseItem[] {
	const index = tabs.findIndex((tab) => tab.pane === pane);
	if (index < 0) return [];
	const shown = tabs[index]!;
	const targets = tabs.filter((tab) => tab.closable);
	if (targets.length === 0) return [];
	if (!shown.closable) return [{ label: "closeAll", disabled: false, closes: () => closable(tabs) }];
	if (targets.length === 1) return closeItems(0, targets);
	return closeItems(index, tabs).filter((item) => !item.disabled);
}

function TabMenu(props: PaneTabMenuProps) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger
				render={
					<IconButton aria-label={t("groupMenu")} className={styles.menu} data-pane-group-menu="">
						<MoreHorizIcon />
					</IconButton>
				}
			/>
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={4}>
					<Menu.Popup className={styles.tabMenu} data-pane-menu={props.shown}>
						<TabChoices {...props} popup={popup} />
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

/** Build the full list only while the popup is mounted. */
function TabChoices({ tabs, shown, onShow, onClose, popup }: PaneTabMenuProps & { readonly popup: Popup }) {
	const { t } = useMessages(messages);
	const items = actionsForShown(tabs, shown);
	const current = tabs.find((tab) => tab.pane === shown);
	// A separator stands between the groups that show: the tabs, the close items, the plugins' actions.
	const divided = tabs.length > 1 || items.length > 0;
	return (
		<>
			{tabs.length > 1 &&
				tabs.map((tab) => {
					const Icon = tab.icon ?? DescriptionIcon;
					return (
						<Menu.Item
							aria-current={tab.pane === shown ? "true" : undefined}
							data-pane-pick={tab.pane}
							endAdornment={tab.unseen ? <Unseen pane={tab} /> : undefined}
							icon={<Icon />}
							key={tab.pane}
							onClick={() => onShow(tab.pane)}
							title={tab.title}
						>
							{tab.title}
							<UnseenLabel pane={tab} />
						</Menu.Item>
					);
				})}
			{tabs.length > 1 && items.length > 0 && <Menu.Separator className={styles.separator} />}
			{items.map((item) => (
				<Menu.Item key={item.label} onClick={() => onClose(item.closes())}>
					{t(item.label)}
				</Menu.Item>
			))}
			{popup.open && current && (
				<TabOpening close={() => popup.onOpenChange(false)} key={shown} thing={current.subject?.thing}>
					{(begin) => (
						// By the thing the tab shows: another, or none any more, starts clean.
						<PluginItems
							begin={begin}
							divided={divided}
							key={current.subject?.thing}
							parts={Menu}
							tab={current}
						/>
					)}
				</TabOpening>
			)}
		</>
	);
}

/**
 * One menu opening on one tab, keyed by the tab's pane and mounted only while the menu is open: it outlives the items
 * its `children` key by the tab's `thing`. It closes the menu (`close`) for the latest call that succeeded, once the
 * tab shows the thing that call was picked on: at once, or again after it was not told for a moment (a move loads its
 * place anew). Another thing shown meanwhile, or a newer call, and that success closes nothing.
 */
export function TabOpening({
	thing,
	close,
	children,
}: {
	readonly thing: ThingId | undefined;
	readonly close: () => void;
	readonly children: (begin: BeginAction) => ReactNode;
}) {
	const latest = useRef<{ readonly thing: ThingId | undefined; done: boolean }>(undefined);
	const [, succeeded] = useReducer((count: number) => count + 1, 0);
	// After every render: the tab may show another thing, or the latest call's again, or that call be done.
	useEffect(() => {
		const call = latest.current;
		if (call === undefined) return;
		if (thing !== undefined && thing !== call.thing) latest.current = undefined;
		else if (call.done && thing === call.thing) {
			latest.current = undefined;
			close();
		}
	});
	return children(() => {
		const call = { thing, done: false };
		latest.current = call;
		return () => {
			call.done = true;
			succeeded();
		};
	});
}

/**
 * The plugins' items of an open desktop popup for `tab`, the ⋯'s or a tab's context menu (`parts`: whose), a separator
 * before them where `divided`; nothing where none applies.
 */
export function PluginItems({
	parts,
	tab,
	divided,
	begin,
}: {
	readonly parts: Pick<typeof Menu, "Item" | "Separator">;
	readonly tab: MenuTab;
	readonly divided: boolean;
	readonly begin: BeginAction;
}) {
	const text = useMessageText();
	const { items, pending, error, run } = useOpenedTabActions(tab, begin);
	if (items.length === 0) return null;
	return (
		<>
			{divided && <parts.Separator className={styles.separator} />}
			<Refusal error={error} />
			{items.map((action) => (
				<parts.Item
					closeOnClick={false}
					data-pane-action={action.id}
					disabled={pending}
					icon={action.icon === undefined ? undefined : <action.icon />}
					key={action.id}
					onClick={() => run(action)}
				>
					{text(action.title)}
				</parts.Item>
			))}
		</>
	);
}

/** The plugins' rows of the open sheet for the shown `tab`. */
function PluginRows({ tab, begin }: { readonly tab: MenuTab; readonly begin: BeginAction }) {
	const text = useMessageText();
	const { items, pending, error, run } = useOpenedTabActions(tab, begin);
	if (items.length === 0) return null;
	return (
		<>
			<Refusal error={error} />
			<RowList>
				{items.map((action) => (
					<ActionRow
						data={{ "data-pane-action": action.id }}
						disabled={pending}
						Icon={action.icon}
						key={action.id}
						label={text(action.title)}
						onChoose={() => run(action)}
						plain
					/>
				))}
			</RowList>
		</>
	);
}

/** A refused action's words above the plugins' actions, brought into sight: a long menu may be scrolled past them. */
function Refusal({ error }: { readonly error: string | undefined }) {
	if (error === undefined) return null;
	return (
		<div ref={reveal}>
			<ErrorLine text={error} />
		</div>
	);
}

/**
 * Scrolls what holds `element` as little as shows it. One function, so it runs as the element comes, not each render.
 */
function reveal(element: HTMLDivElement | null) {
	element?.scrollIntoView({ block: "nearest" });
}

/** Close the sheet before asking the host to move the history, as in the phone's Add sheet. */
function TabSheet({ tabs, shown, onShow, onClose }: PaneTabMenuProps) {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState(false);
	const items = open ? actionsForShown(tabs, shown) : [];
	const current = tabs.find((tab) => tab.pane === shown);
	return (
		<>
			<IconButton
				aria-haspopup="dialog"
				aria-label={t("groupMenu")}
				className={styles.phoneMenu}
				data-pane-group-menu=""
				onClick={() => setOpen(true)}
			>
				<MoreHorizIcon />
			</IconButton>
			{open && (
				<RowSheet
					data={{ "data-pane-menu": shown }}
					Icon={ViewAgendaIcon}
					line={null}
					onClose={() => setOpen(false)}
					title={t("openTabs", tabs.length)}
				>
					{({ close }) => (
						<div className={styles.sheetBody} ref={revealCurrent}>
							<RowList>
								{tabs.map((tab) => (
									<ChoiceRow
										current={tab.pane === shown}
										data={{ "data-pane-pick": tab.pane }}
										end={<Unseen pane={tab} />}
										Icon={tab.icon ?? DescriptionIcon}
										key={tab.pane}
										name={
											<>
												{tab.title}
												<UnseenLabel pane={tab} />
											</>
										}
										onChoose={() => {
											close();
											onShow(tab.pane);
										}}
									/>
								))}
							</RowList>
							{items.length > 0 && (
								<RowList>
									{items.map((item) => (
										<ActionRow
											key={item.label}
											label={t(item.label)}
											onChoose={() => {
												close();
												onClose(item.closes());
											}}
											plain
										/>
									))}
								</RowList>
							)}
							{current && (
								<TabOpening close={close} key={shown} thing={current.subject?.thing}>
									{(begin) => <PluginRows begin={begin} key={current.subject?.thing} tab={current} />}
								</TabOpening>
							)}
						</div>
					)}
				</RowSheet>
			)}
		</>
	);
}

/** On opening a long list, keep the tab in use in sight. Leave subsequent scrolling to the person. */
function revealCurrent(list: HTMLDivElement | null) {
	list?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
}

/**
 * One item of a tab's close menu: its text's key, whether it is offered disabled, and the closable panes it closes,
 * found at the click.
 */
type CloseItem = {
	readonly label: "closeTab" | "closeOthers" | "closeRight" | "closeAll";
	readonly disabled: boolean;
	readonly closes: () => readonly PaneId[];
};

/**
 * The close menu of the tab at `index` among the band's `tabs`: Close (disabled where it can't close); with more than
 * one tab also Close others, Close to the right (disabled without a closable tab to its right) and Close all. Each
 * item's panes are found at its click: a band renders on every drag move, and its menus' items render with it while
 * closed.
 */
export function closeItems(index: number, tabs: readonly MenuTab[]): readonly CloseItem[] {
	const tab = tabs[index]!;
	const close: CloseItem = { label: "closeTab", disabled: !tab.closable, closes: () => [tab.pane] };
	if (tabs.length === 1) return [close];
	const right = tabs.slice(index + 1);
	return [
		close,
		{ label: "closeOthers", disabled: false, closes: () => closable(tabs.filter((other) => other !== tab)) },
		{ label: "closeRight", disabled: !right.some((other) => other.closable), closes: () => closable(right) },
		{ label: "closeAll", disabled: false, closes: () => closable(tabs) },
	];
}

/** Of `tabs`, the panes the person may close. */
function closable(tabs: readonly MenuTab[]): readonly PaneId[] {
	return tabs.flatMap((tab) => (tab.closable ? [tab.pane] : []));
}

/** What a dot or a "New" reads of a pane: its id and whether it is new to the person (a `Pane`, a `PaneTabModel`). */
type Seen = { readonly pane: PaneId; readonly unseen?: boolean };

/** A pane's dot while it is new to the person (no dot otherwise); decorative: `UnseenLabel` in its tab says it. */
export function Unseen({ pane }: { readonly pane: Seen }) {
	if (pane.unseen !== true) return null;
	return <span aria-hidden="true" className={styles.unseen} data-pane-unseen={pane.pane} />;
}

/** "New" after a tab's or chip's title while its pane is new to the person, for those who listen only. */
export function UnseenLabel({ pane }: { readonly pane: Seen }) {
	const { t } = useMessages(messages);
	if (pane.unseen !== true) return null;
	return <span className={styles.unseenLabel}>, {t("unseen")}</span>;
}
