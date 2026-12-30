import type { ValidationContext } from "sanity";

const API_VERSION = "2024-01-01";

// A player's draft and versions share its id.
const baseId = (id: string) => id.replace(/^(drafts|versions\.[^.]+)\./, "");
const sameHandle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

async function isHandleFree(handle: string | undefined, context: ValidationContext) {
  if (!handle?.trim()) return true;
  const self = baseId(context.document?._id ?? "");
  const players = await context
    .getClient({ apiVersion: API_VERSION })
    .fetch<{ _id: string; name: string | null; handle: string }[]>(
      '*[_type == "player" && defined(handle)]{_id, name, handle}',
    );
  const owner = players.find((player) => baseId(player._id) !== self && sameHandle(player.handle, handle));
  return owner ? `${owner.name || "Another player"} already has this handle.` : true;
}

// Kept so the site has something to show until scripts/carry-over-points.ts has moved them.
const oldScore = {
  type: "number",
  fieldset: "oldScores",
  readOnly: true,
  deprecated: {
    reason: "Points are now kept per race, in an event's results. Older totals are in the series, under Carried-over points.",
  },
};

export default {
  name: "player",
  title: "Player",
  type: "document",
  fieldsets: [
    {
      name: "oldScores",
      title: "Old Scores",
      options: { collapsible: true, collapsed: true },
    },
  ],
  fields: [
    {
      name: "name",
      title: "Name",
      type: "string",
    },
    {
      name: "emoji",
      title: "Emoji",
      type: "string",
    },
    {
      name: "color",
      title: "Car Color (hex, e.g. #FF7A00)",
      type: "string",
    },
    {
      name: "nickname",
      title: "Nickname",
      type: "string",
    },
    {
      name: "handle",
      title: "3 Letter Handle",
      type: "string",
      validation: (Rule: any) => Rule.custom(isHandleFree),
    },
    {
      name: "mwScore",
      title: "Most Wanted Score",
      ...oldScore,
    },
    {
      name: "efScore",
      title: "Empire Fall Score",
      ...oldScore,
    },
    {
      name: "score",
      title: "Season 1 Score",
      ...oldScore,
    },
    {
      name: "slug",
      title: "Slug",
      type: "slug",
      options: {
        source: "handle",
        maxLength: 96,
      },
    },
    {
      name: "instagram",
      title: "Instagram Handle",
      type: "string",
    }
  ],
  // Points are added up on the site, so the list can't be sorted by them. See /leaderboard.
  orderings: [
    {
      title: "Name",
      name: "name",
      by: [{ field: "name", direction: "asc" }],
    },
  ],
  preview: {
    select: {
      name: "name",
      nickname: "nickname",
      handle: "handle",
      emoji: "emoji",
    },
    prepare(selection: any) {
      const { name, nickname, handle, emoji } = selection
      return {
        title: name,
        subtitle: [handle, nickname].filter(Boolean).join(" - "),
        media: <span>{emoji} </span>,
      }
    },
  },
};
