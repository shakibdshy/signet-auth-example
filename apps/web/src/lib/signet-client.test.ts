import { describe, expect, test } from "bun:test";
import { SignetApiError } from "@shakibdshy/signet-auth-client";

import { describeSignetError, isStaleSession } from "./signet-client";

describe("isStaleSession", () => {
  test("recognises the session_not_fresh code the wrapper throws", () => {
    // The path a guarded endpoint takes: SignetApiError -> describeSignetError.
    const error = describeSignetError(
      new SignetApiError("session_not_fresh", "session not fresh", 403),
    );
    expect(isStaleSession(error)).toBe(true);
  });

  test("does not mistake a permission denial for a stale session", () => {
    const error = describeSignetError(new SignetApiError("forbidden", "forbidden", 403));
    expect(isStaleSession(error)).toBe(false);
  });

  test("does not mistake a transport failure without a code for one", () => {
    expect(isStaleSession(describeSignetError(new TypeError("Failed to fetch")))).toBe(false);
  });
});
