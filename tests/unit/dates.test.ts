import { describe, expect, it } from "vitest";
import { addDays, dayKey, daysBetween, firstFree, isFree, istMoment, istTime, monthGrid, nextMonth } from "@/lib/dates";
import { depositFor } from "@/lib/config";

describe("days in India time", () => {
  it("changes day at midnight in India, not in UTC", () => {
    expect(dayKey(Date.parse("2026-12-26T18:29:00Z"))).toBe("2026-12-26");
    expect(dayKey(Date.parse("2026-12-26T18:30:00Z"))).toBe("2026-12-27");
    expect(istMoment("2026-12-28", "16:30")).toBe("2026-12-28T11:00:00.000Z");
    expect(istTime("2026-12-28T11:00:00+00:00")).toBe("16:30");
  });
  it("counts 28 to 29 as one paid day, across months and leap years", () => {
    expect(daysBetween("2026-12-28", "2026-12-29")).toBe(1);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(nextMonth("2026-12")).toBe("2027-01");
  });
  it("lays out a month with Sunday first", () => {
    const weeks = monthGrid("2026-12"); // 1 December 2026 is a Tuesday
    expect(weeks[0]).toEqual([null, null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
  });
});

describe("free days", () => {
  const booked = [{ start: "2026-12-28", end: "2026-12-29" }];
  it("first and last day of a booking are both taken", () => {
    expect(isFree(booked, "2026-12-26", "2026-12-27")).toBe(true);
    expect(isFree(booked, "2026-12-27", "2026-12-28")).toBe(false);
    expect(isFree(booked, "2026-12-29", "2026-12-30")).toBe(false);
    expect(isFree(booked, "2026-12-30", "2026-12-31")).toBe(true);
  });
  it("finds the first gap that is long enough", () => {
    expect(firstFree(booked, 1, "2026-12-26")).toBe("2026-12-26");
    expect(firstFree(booked, 2, "2026-12-26")).toBe("2026-12-30");
    expect(firstFree([{ start: "2026-12-01", end: "2027-12-01" }], 1, "2026-12-26")).toBeNull();
  });
});

it("doubles the deposit only for low-rated renters of costly items", () => {
  expect(depositFor({ deposit: 1000, item_value: 5000 }, "double")).toBe(2000);
  expect(depositFor({ deposit: 1000, item_value: 4999 }, "double")).toBe(1000);
  expect(depositFor({ deposit: 1000, item_value: null }, "double")).toBe(1000);
  expect(depositFor({ deposit: 1000, item_value: 5000 }, "ok")).toBe(1000);
});
