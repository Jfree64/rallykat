// One rider's points for one race.
export default {
  name: "raceResult",
  title: "Result",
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
      title: "Race points",
      type: "number",
      description: "Without the bonus. Usually 1 for showing up, 1 per win, and 3, 2 or 1 more for the podium.",
      validation: (Rule: any) => Rule.required().min(0),
    },
    {
      name: "place",
      title: "Place",
      type: "number",
      description: "Only for the podium.",
      options: { list: [1, 2, 3], layout: "radio", direction: "horizontal" },
    },
    {
      name: "bonusPoints",
      title: "Bonus points",
      type: "number",
      description: "On top of the race points.",
    },
    {
      name: "bonusReason",
      title: "Bonus reason",
      type: "string",
      description: 'Shown on the rider\'s page, e.g. "Costume".',
    },
  ],
  preview: {
    select: {
      name: "player.name",
      points: "points",
      place: "place",
      bonusPoints: "bonusPoints",
      bonusReason: "bonusReason",
    },
    prepare({ name, points, place, bonusPoints, bonusReason }: { name?: string; points?: number; place?: number; bonusPoints?: number; bonusReason?: string }) {
      const total = (points ?? 0) + (bonusPoints ?? 0)
      return {
        title: `${name ?? "No player"}: ${total} ${total === 1 ? "pt" : "pts"}`,
        subtitle: [
          place && ["1st", "2nd", "3rd"][place - 1],
          bonusPoints && `includes ${bonusPoints} bonus${bonusReason ? ` (${bonusReason})` : ""}`,
        ].filter(Boolean).join(", "),
      }
    },
  },
};
