// The layout plugin's web facet: the pane layout views place (`PaneLayout`) with its band of tabs and its tab
// (`PaneTabBar`, `PaneTab`), the registry of plugins' items on tabs' menus (`PaneTabMenuActions`), its commands
// (`pane-commands.tsx`) and its texts. A change of this plugin reloads the
// layout in place; the tree it shows is its host's (kept in the host's own page slot), so its arrangement stays across
// the reload.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf } from "@earendil-works/pi-roam/v1/web";
import { PaneLayout, PaneTab, PaneTabBar, PaneTabMenu, PaneTabMenuActions } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { paneCommands } from "./pane-commands.tsx";
import { PaneLayout as PaneLayoutImpl } from "./pane-layout.tsx";
import { composeTabActions } from "./registries.ts";
import { PaneTabBarImpl, PaneTabImpl } from "./tab-bar.tsx";
import { PaneTabMenuImpl } from "./tab-menu.tsx";

export default defineFacet((host, self) => {
	host.serve(PaneTabMenuActions, { compose: composeTabActions });
	self.contribute(Components, [
		componentOf(PaneLayout, PaneLayoutImpl),
		componentOf(PaneTabBar, PaneTabBarImpl),
		componentOf(PaneTab, PaneTabImpl),
		componentOf(PaneTabMenu, PaneTabMenuImpl),
	]);
	paneCommands(self);
	self.contribute(Translations, messages.translations);
});
