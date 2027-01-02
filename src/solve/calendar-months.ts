// The months of a year and how long each is, for the questions of the solver of calendars.

/** The months of a year in order, as a torn-off sheet names them. */
export const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
export type Month = (typeof months)[number];

/** How many days each month has, February in an ordinary year. */
export const lengths: Readonly<Record<Month, number>> = {
  January: 31,
  February: 28,
  March: 31,
  April: 30,
  May: 31,
  June: 30,
  July: 31,
  August: 31,
  September: 30,
  October: 31,
  November: 30,
  December: 31,
};

/** lengthsOf are the days of the twelve months in a year of 365 days, or in a leap year. */
export const lengthsOf = (leap: boolean): number[] =>
  months.map((m) => (m === "February" && leap ? 29 : lengths[m]));
