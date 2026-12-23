/** Seat counts available when starting a solo match. */
export const SOLO_SEAT_COUNTS = [2, 4, 6] as const;

/** A supported solo table size, including the human player. */
export type SoloSeatCount = (typeof SOLO_SEAT_COUNTS)[number];
