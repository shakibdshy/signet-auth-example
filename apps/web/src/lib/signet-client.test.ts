import { describe, expect, test } from "bun:test";
import { SignetApiError } from "@shakibdshy/signet-auth-client";

import { describeSignetError, isStaleSession, revokeThenSignOut } from "./signet-client";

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

describe("revokeThenSignOut", () => {
  test("revokes the session on the server before signing out", async () => {
    const calls: string[] = [];

    await revokeThenSignOut(
      async () => {
        calls.push("sign out");
      },
      async () => {
        calls.push("revoke");
      },
    );

    expect(calls).toEqual(["revoke", "sign out"]);
  });

  test("keeps the user signed in when the server could not revoke the session", async () => {
    let signedOut = false;

    const attempt = revokeThenSignOut(
      async () => {
        signedOut = true;
      },
      async () => {
        throw new TypeError("Failed to fetch");
      },
    );

    await expect(attempt).rejects.toThrow("Failed to fetch");
    expect(signedOut).toBe(false);
  });

  test("signs out when the server has already ended the session", async () => {
    let signedOut = false;

    await revokeThenSignOut(
      async () => {
        signedOut = true;
      },
      async () => {
        throw new SignetApiError("unauthorized", "authentication required", 401);
      },
    );

    expect(signedOut).toBe(true);
  });
});
