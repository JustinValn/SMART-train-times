import { describe, expect, it } from "vitest";
import { clockParts, countdownParts } from "../src/app/time";

describe("countdownParts", () => {
  it("splits numbers from units", () => {
    expect(countdownParts(9)).toEqual([{ text: "9", unit: "min" }]);
    expect(countdownParts(60)).toEqual([{ text: "1", unit: "hr" }]);
    expect(countdownParts(65)).toEqual([{ text: "1", unit: "hr" }, { text: "5", unit: "min" }]);
    expect(countdownParts(0)).toEqual([{ text: "Now" }]);
  });
  it("splits a clock time", () => {
    expect(clockParts(454)).toEqual([{ text: "7:34", unit: "AM" }]);
    expect(clockParts(1039)).toEqual([{ text: "5:19", unit: "PM" }]);
  });
});
