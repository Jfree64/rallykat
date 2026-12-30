export default {
  name: "heat",
  title: "Heat",
  type: "object",
  fields: [
    {
      name: "level",
      title: "Level",
      type: "number",
    },
    {
      name: "round",
      title: "Round",
      type: "number",
    },
    {
      name: "players",
      title: "Players",
      type: "array",
      of: [{ type: "reference", to: [{ type: "player" }] }],
      initialValue: () => [
        { _type: "reference", to: [{ type: "player" }] },
        { _type: "reference", to: [{ type: "player" }] }],
    },
    {
      name: "winner",
      title: "Winner",
      type: "reference",
      to: [{ type: "player" }],
      validation: (Rule: any) => Rule.custom((winner: { _ref: string } | null, context: { parent: { players: { _ref: string }[] } }) => {
        const players = context.parent?.players
        if (!winner) return true // Allow no winner (TBD)
        if (!players) return true // Allow if no players yet
        return players.some((player: { _ref: string }) => player._ref === winner._ref) || 'Winner must be one of the players in the heat'
      }),
    },
    {
      name: 'second',
      title: 'Second Player',
      type: 'reference',
      to: [{ type: "player" }],
      description: 'Second place in a 3-player heat (if applicable)',
      hidden: (context: any) => (context.parent?.players?.length ?? 0) < 3
    },
    {
      name: "redemption",
      title: "Redemption",
      type: "boolean",
      initialValue: false,
    },
    {
      name: "times",
      title: "Times",
      type: "array",
      description: "Recorded by the race night app. Leave empty for heats entered by hand.",
      hidden: (context: any) => !context.value?.length,
      of: [
        {
          type: "object",
          name: "heatTime",
          title: "Rider time",
          fields: [
            { name: "player", title: "Player", type: "reference", to: [{ type: "player" }] },
            { name: "totalMs", title: "Finish time (ms)", type: "number" },
            { name: "lapsMs", title: "Laps (ms)", type: "array", of: [{ type: "number" }] },
          ],
          preview: {
            select: { name: "player.name", totalMs: "totalMs" },
            prepare: ({ name, totalMs }: { name?: string; totalMs?: number }) => ({
              title: name ?? "Unknown rider",
              subtitle: totalMs ? `${(totalMs / 1000).toFixed(1)} s` : "Did not finish",
            }),
          },
        },
      ],
    },
  ],

  preview: {
    select: {
      round: "round",
      level: "level",
      player1: "players.0.name",
      player2: "players.1.name",
      winner: "winner.name",
      redemption: "redemption",
    },
    prepare(selection: { level: number; round: number; player1: string; player2: string; winner: string; redemption: boolean; }) {
      const { level, round, player1, player2, winner, redemption } = selection
      return {
        title: `${level} - ${round} - ${winner ? winner : "TBD"}`,
        subtitle: `${player1} vs ${player2} ${redemption ? "Redemption" : ""}`
      }
    }
  },
};
