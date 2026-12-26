import { expect, test } from "vitest";
import { clock, dhakaDay, dhakaTime, fromDhaka } from "@/lib/time";

test("a Dhaka clock time becomes the right UTC moment", () => {
  expect(fromDhaka("2026-12-26", "15:40").toISOString()).toBe("2026-12-26T09:40:00.000Z");
});

test("the day changes at midnight in Dhaka, not in UTC", () => {
  expect(dhakaDay(new Date("2026-12-26T17:59:00Z"))).toBe("2026-12-26");
  expect(dhakaDay(new Date("2026-12-26T18:00:00Z"))).toBe("2026-12-27");
});

test("times are shown in Dhaka time", () => {
  const moment = new Date("2026-12-26T09:40:00Z");
  expect(clock(moment)).toMatch(/^3:40\sPM$/);
  expect(dhakaTime(moment)).toBe("15:40");
  expect(dhakaTime(new Date("2026-12-26T18:05:00Z"))).toBe("00:05");
});
