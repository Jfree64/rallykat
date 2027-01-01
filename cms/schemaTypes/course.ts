import { COURSE_TYPES, DIFFICULTIES, FEATURE_HELP, FEATURE_MAX } from "../utils/courseOptions";

export default {
  name: "course",
  title: "Course",
  type: "document",
  description: "A course any race can use. Changing it here changes it for every race that uses it.",
  fields: [
    {
      name: "name",
      title: "Name",
      type: "string",
      description: "Shown when riders vote, and on the page of a race that uses it.",
      validation: (Rule: any) => Rule.required(),
    },
    {
      name: "map",
      title: "GPX Map File",
      type: "file",
      description: "Draw one or upload one on rallykat.nyc/map, or add the file here.",
      options: {
        accept: ".gpx",
      },
      validation: (Rule: any) => Rule.required().assetRequired(),
    },
    {
      name: "length",
      title: "Length (feet)",
      type: "number",
      description: "Leave it empty to use the length measured from the map.",
      validation: (Rule: any) => Rule.integer().positive(),
    },
    {
      name: "courseType",
      title: "Type",
      type: "string",
      options: { list: COURSE_TYPES },
    },
    {
      name: "difficulty",
      title: "Difficulty Rating",
      type: "string",
      options: { list: DIFFICULTIES },
    },
    {
      name: "feature",
      title: "Feature",
      type: "string",
      description: FEATURE_HELP,
      validation: (Rule: any) => Rule.max(FEATURE_MAX),
    },
  ],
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
      courseType: "courseType",
      difficulty: "difficulty",
    },
    prepare({ name, courseType, difficulty }: { name: string, courseType?: string, difficulty?: string }) {
      const titleOf = (options: { title: string, value: string }[], value?: string) =>
        options.find((option) => option.value === value)?.title;
      return {
        title: name,
        subtitle: [titleOf(COURSE_TYPES, courseType), titleOf(DIFFICULTIES, difficulty)].filter(Boolean).join(", "),
      };
    },
  },
};
