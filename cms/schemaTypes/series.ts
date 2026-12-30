import { formatDate } from "../utils/formatDate";

export default {
  name: "series",
  title: "Series",
  type: "document",
  fields: [
    {
      name: "name",
      title: "Name",
      type: "string",
    },
    {
      name: "startDate",
      title: "Start Date",
      type: "date",
    },
    {
      name: "endDate",
      title: "End Date",
      type: "date",
    },
    {
      name: "slug",
      title: "Slug",
      type: "slug",
      options: {
        source: "name",
        maxLength: 96,
      },
    },
    {
      name: "events",
      title: "Events",
      type: "array",
      description: "A race's points count for the series it's in. Put each race in one series only.",
      of: [{ type: "reference", to: [{ type: "event" }] }],
      validation: (Rule: any) => Rule.unique(),
    },
    {
      name: "pointsRules",
      title: "Points rules",
      type: "object",
      description: "Only fill in what's different for this series. Changing them doesn't change results that are already in.",
      options: { collapsible: true, collapsed: true },
      fields: [
        {
          name: "showUp",
          title: "For showing up",
          type: "number",
          description: "Default: 1. Everyone who races gets it.",
          validation: (Rule: any) => Rule.min(0),
        },
        {
          name: "perWin",
          title: "For each win",
          type: "number",
          description: "Default: 1. Only until a rider's first loss, and not in redemption heats.",
          validation: (Rule: any) => Rule.min(0),
        },
        {
          name: "places",
          title: "For the podium",
          type: "array",
          of: [{ type: "number" }],
          description: "Default: 3, 2, 1. First place first. Added to the points above. The win in the final doesn't count as a win too.",
          validation: (Rule: any) => Rule.max(3),
        },
        {
          name: "defaultBonus",
          title: "Bonus",
          type: "number",
          description: "Default: 1. What the bonus button in the race night app gives.",
          validation: (Rule: any) => Rule.min(0),
        },
      ],
    },
    {
      name: "carriedOver",
      title: "Carried-over points",
      type: "array",
      description:
        "Season totals from before points were kept per race. The races of a season with totals here shouldn't have results too, or points would count twice.",
      of: [{ type: "carriedPoints" }],
    },
    {
      name: "carriedFrom",
      title: "Carried over from",
      type: "string",
      description:
        "The old field on players that these totals came from. While it's set, the site stops reading that field and doesn't count results from this series' races.",
      options: {
        list: [
          { title: "Most Wanted Score", value: "mwScore" },
          { title: "Empire Fall Score", value: "efScore" },
          { title: "Season 1 Score", value: "score" },
        ],
      },
      hidden: ({ document }: any) => !document?.carriedFrom && !document?.carriedOver?.length,
    },
  ],

  preview: {
    select: {
      name: "name",
      startDate: "startDate",
      endDate: "endDate",
    },
    prepare({ name, startDate, endDate }: { name: string, startDate: string, endDate: string }) {
      return {
        title: name,
        subtitle: `${formatDate(startDate)} - ${formatDate(endDate)}`,
      }
    },
  },
};
