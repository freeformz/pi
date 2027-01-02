// `UpdateRelease` on the server. The repository and commits are those of the source's own row, never a caller's; GitHub's
// public API is asked only at a call, without credentials or referrer and never redirected, within one time limit; any
// failure answers null (the page then shows the diff).

import { type FacetHost, type PiRoamPrincipal, until } from "@earendil-works/pi-roam/v1";
import { ControlPlugins } from "@earendil-works/pi-roam/v1/control";
import { admitOwner } from "@earendil-works/pi-roam/v1/server";
import { type GitHubUpdate, githubUpdate, UpdateRelease } from "./own.ts";

/** Serves `UpdateRelease`, reading the sources as the owner who calls. */
export function serveUpdateRelease(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		UpdateRelease,
		(_params, _principal, _admitted, self) => {
			const control = self.get(ControlPlugins, {});
			return {
				tag: async ({ source, commit }, ctx) => {
					const { rows } = await until(control.sources, () => true, ctx);
					const row = rows.find((each) => each.source === source);
					const result = row?.update?.result;
					if (row === undefined || result?.kind !== "available") return null;
					const update = githubUpdate(row.running, result.to);
					if (update === undefined || update.to !== commit) return null;
					return releaseTag(update, ctx.abortSignal);
				},
			};
		},
		{ admit: admitOwner },
	);
}

/** How long all of one lookup's requests may take: the person waits on a blank tab. */
const LOOKUP_MS = 4000;

/** How many tags of one commit are asked for a release. */
const TAGS_ASKED = 3;

/** The tag of a published release at `update.to`, or null. */
async function releaseTag(
	{ repository, to }: GitHubUpdate,
	cancelled: AbortSignal | undefined,
): Promise<string | null> {
	const limit = AbortSignal.timeout(LOOKUP_MS);
	const signal = cancelled === undefined ? limit : AbortSignal.any([cancelled, limit]);
	const ask = async (path: string): Promise<unknown> => {
		const response = await fetch(`https://api.github.com/repos/${repository}/${path}`, {
			credentials: "omit",
			headers: { Accept: "application/vnd.github+json" },
			redirect: "error",
			referrerPolicy: "no-referrer",
			signal,
		});
		if (response.ok) return response.json();
		await response.body?.cancel();
		return null;
	};
	try {
		// The first 100 tags GitHub lists (in no documented order): a bound, past which the diff shows.
		for (const name of tagsAt(await ask("tags?per_page=100"), to).slice(0, TAGS_ASKED)) {
			// GitHub's answer, a trust boundary.
			const release = (await ask(`releases/tags/${encodeURIComponent(name)}`)) as { draft?: unknown } | null;
			if (release?.draft === false) return name;
		}
	} catch {
		// Unreachable, too slow or no JSON: as no release.
	}
	return null;
}

/** The names of the tags at `commit` in GitHub's answer to `tags` (a trust boundary). */
function tagsAt(answer: unknown, commit: string): string[] {
	if (!Array.isArray(answer)) return [];
	return (answer as readonly ({ name?: unknown; commit?: { sha?: unknown } } | null)[]).flatMap((each) =>
		each?.commit?.sha === commit && typeof each.name === "string" ? [each.name] : [],
	);
}
