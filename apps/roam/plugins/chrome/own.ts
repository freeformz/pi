// The chrome plugin's own names, shared by its server and page facets: what of a source's update is on github.com, and
// `UpdateRelease`, whether GitHub has a published release at the offered commit.

import { type Artifact, method, nul, obj, PluginSourceKey, Server, str, union } from "@earendil-works/pi-roam/v1";
import { chromePlugin } from "./plugin.ts";

/** An update between two commits of one repository on github.com. */
export type GitHubUpdate = {
	/** `owner/name`. */
	readonly repository: string;
	readonly from: string;
	readonly to: string;
};

/** An https github.com repository and nothing else: no account, port, dot name or further path. */
const REPOSITORY = /^https:\/\/github\.com\/([\w-]+\/(?!\.{1,2}(?:\.git)?$)[\w.-]+?)(?:\.git)?$/;
const COMMIT = /^[0-9a-f]{40}$/;

/** The update from `running` to `to` as GitHub's, `undefined` for any other: what may go into a github.com address. */
export function githubUpdate(running: Artifact | null, to: Artifact): GitHubUpdate | undefined {
	if (running?.kind !== "git" || to.kind !== "git" || running.url !== to.url) return undefined;
	const repository = REPOSITORY.exec(to.url)?.[1];
	if (repository === undefined || !COMMIT.test(running.commit) || !COMMIT.test(to.commit)) return undefined;
	return { repository, from: running.commit, to: to.commit };
}

/**
 * The tag of a published release at the commit a listed source's update offers, else null; owners only. `commit` is
 * the one the page links: a source that offers another by now answers null.
 */
export const UpdateRelease = chromePlugin.remote("update-release", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: { tag: method(obj({ source: PluginSourceKey, commit: str() }), union([nul(), str()])) },
});
