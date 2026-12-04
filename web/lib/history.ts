// Performance figures from daily prices. Pure functions, so they can be tested.
export type Point = [number, number]; // [unix milliseconds, price]

export const RANGES = [["1 week", 7], ["1 month", 30], ["3 months", 90], ["6 months", 180], ["1 year", 365]] as const;
const DAY = 86_400_000;

/** The points of the last `days` days. */
export const since = (prices: Point[], days: number) => prices.filter(([t]) => t >= prices.at(-1)![0] - days * DAY);

/** Change, high and low over `days`, or null when the asset has not traded that long. */
export function performance(prices: Point[], days: number) {
  // Two days' slack: daily points are not exactly 24 hours apart.
  if (prices.length < 2 || prices.at(-1)![0] - prices[0][0] < (days - 2) * DAY) return null;
  const range = since(prices, days).map(([, p]) => p);
  return { change: (range.at(-1)! / range[0] - 1) * 100, high: Math.max(...range), low: Math.min(...range) };
}
