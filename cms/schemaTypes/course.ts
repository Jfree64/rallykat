import { COURSE_TYPES, DIFFICULTIES } from "../utils/courseOptions";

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
      description: "Draw one or upload one on rallykat.nyc/map, or add the file here. The site measures the length from it.",
      options: {
        accept: ".gpx",
      },
      validation: (Rule: any) => Rule.required().assetRequired(),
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
