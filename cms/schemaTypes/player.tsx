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
      name: "email",
      title: "Email",
      type: "string",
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
