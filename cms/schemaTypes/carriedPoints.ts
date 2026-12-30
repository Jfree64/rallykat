// One rider's season total from before points were kept per race.
export default {
  name: "carriedPoints",
  title: "Carried-over points",
  type: "object",
  fields: [
    {
      name: "player",
      title: "Player",
      type: "reference",
      to: [{ type: "player" }],
      validation: (Rule: any) => Rule.required(),
    },
    {
      name: "points",
      title: "Points",
      type: "number",
      validation: (Rule: any) => Rule.required(),
    },
  ],
  preview: {
    select: { name: "player.name", points: "points" },
    prepare({ name, points }: { name?: string; points?: number }) {
      return { title: name ?? "No player", subtitle: `${points ?? 0} ${points === 1 ? "pt" : "pts"}` }
    },
  },
};
