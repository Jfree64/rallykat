import { formatDate } from "../utils/formatDate";

export default {
  name: "event",
  title: "Event",
  type: "document",
  fields: [
    {
      name: "name",
      title: "Name",
      type: "string",
    },
    {
      name: "date",
      title: "Date",
      type: "date",
    },
    {
      name: "emoji",
      title: "Emoji",
      type: "string",
    },
    {
      name: "flyer",
      title: "Flyer",
      type: "image",
      description:
        "Shown on the homepage, in the event list and on race day in the calendar. Use the Instagram flyer (3:4, at least 1080 px wide). Safe to add early: like the name, it stays hidden on the site until a week before the race.",
    },
    {
      name: "map",
      title: "GPX Map File",
      type: "file",
      options: {
        accept: ".gpx",
      },
    },
    {
      name: "length",
      title: "Length (feet)",
      type: "number",
    },
    {
      name: "courseType",
      title: "Type",
      type: "string",
      options: {
        list: [
          { title: "Technical", value: "technical" },
          { title: "Flowy", value: "flowy" },
          { title: "Tight", value: "tight" },
        ],
      },
      initialValue: "technical",
    },
    {
      name: "difficulty",
      title: "Difficulty Rating",
      type: "string",
      options: {
        list: [
          { title: "Easy", value: "easy" },
          { title: "Medium", value: "medium" },
          { title: "Hard", value: "hard" },
          { title: "Expert", value: "expert" },
        ],
      },
      initialValue: "easy",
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
      name: "heats",
      title: "Heats",
      type: "array",
      of: [{ type: "heat" }],
    },
    {
      name: "results",
      title: "Results and points",
      type: "array",
      description:
        "One row per rider, usually filled in by the race night app. This is the only record of a race's points: the standings add these up, so fix mistakes here. Leave it empty for a series whose totals were carried over.",
      of: [{ type: "raceResult" }],
      validation: (Rule: any) =>
        Rule.custom((rows: { _key: string; player?: { _ref: string } }[] | undefined) => {
          const seen = new Set<string>()
          const twice = (rows ?? []).filter(({ player }) => {
            if (!player?._ref) return false
            if (seen.has(player._ref)) return true
            seen.add(player._ref)
            return false
          })
          return twice.length === 0 || { message: "This rider is already in the list", paths: twice.map(({ _key }) => [{ _key }]) }
        }),
    },
  ],
  initialValue: () => {
    const heatsPerLevel = [12, 6, 3, 1]
    const heats: any[] = []
    heatsPerLevel.forEach((count, index) => {
      const level = index + 1
      for (let round = 1; round <= count; round++) {
        heats.push({
          _type: "heat",
          level,
          round,
          players: [],
          redemption: false,
        })
      }
    })
    return { heats }
  },
  orderings: [
    {
      title: "Date",
      name: "date",
      by: [{ field: "date", direction: "desc" }],
    },
  ],
  preview: {
    select: {
      name: "name",
      date: "date",
      emoji: "emoji",
    },
    prepare({ name, date, emoji }: { name: string, date: string, emoji: string }) {
      return {
        title: `// ${name}`,
        subtitle: formatDate(date),
        media: <span>{emoji} </span>,
      }
    },
  },
};
