/** Two laps in round 1 and one more each round. The final is always 4. */
export const FINAL_LAPS = 4
export const lapsForLevel = (level: number, isFinal: boolean) => (isFinal ? FINAL_LAPS : level + 1)
