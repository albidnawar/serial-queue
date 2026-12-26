/** Vercel runs in UTC, so every clock time in the app names its zone here. */
export const TIME_ZONE = "Asia/Dhaka";
/** Bangladesh has no daylight saving, so a fixed offset is safe. */
const UTC_OFFSET = "+06:00";

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const clockFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
});
const longDayFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** "2026-12-26" in Dhaka. */
export const dhakaDay = (date: Date) => dayFormat.format(date);
/** "15:40" in Dhaka, the format a time input uses. */
export const dhakaTime = (date: Date) => timeFormat.format(date);
/** "3:40 PM" in Dhaka. */
export const clock = (date: Date | string) =>
  // Some browsers put a narrow space before "PM" and others a plain one.
  clockFormat.format(new Date(date)).replace(/\s/g, " ");
/** "Saturday 26 December" in Dhaka. */
export const longDay = (date: Date | string) => longDayFormat.format(new Date(date));

/** Turn a Dhaka day and "HH:mm" into an exact moment. */
export const fromDhaka = (day: string, time: string) =>
  new Date(`${day}T${time}:00${UTC_OFFSET}`);
