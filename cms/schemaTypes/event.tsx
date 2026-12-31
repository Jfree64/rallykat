import { COURSE_TYPES, DIFFICULTIES, FEATURE_HELP, FEATURE_MAX } from "../utils/courseOptions";
import { formatDate } from "../utils/formatDate";

// Races from before courses were shared have a copy of their own. New ones pick a Course instead,
// so these only show where there's something in them, and not once a Course has replaced them.
const hideOwnCourse = ({ document, value }: any) =>
  Boolean(document?.course) || (value === undefined && !document?.map);

export default {
  name: "event",
  title: "Event",
  type: "document",
  fieldsets: [
    {
      name: "ownCourse",
      title: "This race's own course",
      description:
        "From before races shared courses. To reuse it, open it on rallykat.nyc/map, save it as a course and add that to this race.",
    },
  ],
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
      name: "course",
      title: "Course",
      type: "reference",
      to: [{ type: "course" }],
      description:
        "Leave it empty to let riders vote. The winner is filled in here when voting closes. Picking one yourself ends the vote.",
    },
    {
      name: "courseOptions",
      title: "Courses to vote on",
      type: "array",
      description:
        "Pick 3 to 6 and leave Course empty. Riders with an account can vote on the race's page once the race is announced, a week before.",
      of: [{ type: "reference", to: [{ type: "course" }] }],
      validation: (Rule: any) => Rule.unique().min(3).max(6),
      hidden: ({ document, value }: any) => Boolean(document?.course) && !value?.length,
    },
    {
      name: "votingCloses",
      title: "Voting closes",
      type: "datetime",
      description: "Leave it empty to close at 8 PM the night before the race. If it's a tie, pick the course yourself.",
      hidden: ({ document }: any) => !document?.courseOptions?.length,
    },
    {
      name: "map",
      title: "GPX Map File",
      type: "file",
      fieldset: "ownCourse",
      options: {
        accept: ".gpx",
      },
      hidden: hideOwnCourse,
    },
    {
      name: "length",
      title: "Length (feet)",
      type: "number",
      fieldset: "ownCourse",
      hidden: hideOwnCourse,
    },
    {
      name: "courseType",
      title: "Type",
      type: "string",
      fieldset: "ownCourse",
      options: { list: COURSE_TYPES },
      hidden: hideOwnCourse,
    },
    {
      name: "difficulty",
      title: "Difficulty Rating",
      type: "string",
      fieldset: "ownCourse",
      options: { list: DIFFICULTIES },
      hidden: hideOwnCourse,
    },
    {
      name: "feature",
      title: "Feature",
      type: "string",
      fieldset: "ownCourse",
      description: FEATURE_HELP,
      validation: (Rule: any) => Rule.max(FEATURE_MAX),
      hidden: hideOwnCourse,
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
