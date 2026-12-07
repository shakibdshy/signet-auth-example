import { describe, expect, test } from "bun:test";

import { createRosterTracker, type RosterRequest } from "./roster-tracker";

function mustBegin(tracker: ReturnType<typeof createRosterTracker>, orgId: string) {
  const request = tracker.begin(orgId);
  if (!request) throw new Error(`expected a request for ${orgId}`);
  return request as RosterRequest;
}

describe("createRosterTracker", () => {
  test("accepts the response for the selected organization", () => {
    const tracker = createRosterTracker();
    tracker.select("A");

    expect(tracker.isCurrent(mustBegin(tracker, "A"))).toBe(true);
  });

  test("does not register a request while no organization is selected", () => {
    const tracker = createRosterTracker();

    expect(tracker.begin("A")).toBeNull();
  });

  test("rejects a response once the user has selected another organization", () => {
    const tracker = createRosterTracker();
    tracker.select("A");
    const rosterOfA = mustBegin(tracker, "A");
    tracker.select("B");

    expect(tracker.isCurrent(rosterOfA)).toBe(false);
  });

  test("rejects in-flight responses once no organization is selected", () => {
    const tracker = createRosterTracker();
    tracker.select("A");
    const rosterOfA = mustBegin(tracker, "A");
    tracker.select(null);

    expect(tracker.isCurrent(rosterOfA)).toBe(false);
  });

  test("rejects every response but the newest for the selected organization", () => {
    const tracker = createRosterTracker();
    tracker.select("A");
    const first = mustBegin(tracker, "A");
    const second = mustBegin(tracker, "A");

    expect(tracker.isCurrent(first)).toBe(false);
    expect(tracker.isCurrent(second)).toBe(true);
  });

  test("an invite refresh for a previous organization does not retire the new one's request", () => {
    const tracker = createRosterTracker();
    tracker.select("A");
    mustBegin(tracker, "A");
    tracker.select("B");
    const rosterOfB = mustBegin(tracker, "B");

    // The invite submitted under A finishes now and refreshes A's roster.
    expect(tracker.begin("A")).toBeNull();
    expect(tracker.isCurrent(rosterOfB)).toBe(true);
  });

  test("accepts a fresh request after re-selecting an organization", () => {
    const tracker = createRosterTracker();
    tracker.select("A");
    const earlier = mustBegin(tracker, "A");
    tracker.select("B");
    tracker.select("A");

    expect(tracker.isCurrent(earlier)).toBe(false);
    expect(tracker.isCurrent(mustBegin(tracker, "A"))).toBe(true);
  });
});
