import { createSignetClient } from "@shakibdshy/signet-auth-client";

/**
 * The browser never calls Render directly: it calls the same-origin proxy,
 * which forwards to the deployed Signet backend and relays cookies.
 */
export const signetClient = createSignetClient({ baseURL: "/api/signet" });

export type SignetError = { code?: string; message: string };

export function describeSignetError(error: unknown): SignetError {
  if (error instanceof Error && "code" in error && "status" in error) {
    return { code: String((error as { code: unknown }).code), message: error.message };
  }
  return { message: error instanceof Error ? error.message : "Something went wrong" };
}

/**
 * Signet answers `session_not_fresh` when a guarded endpoint (organizations,
 * admin) is called from a session older than its freshness window. Only a new
 * sign-in lifts it; permissions are not the problem.
 */
export function isStaleSession(error: SignetError): boolean {
  return error.code === "session_not_fresh";
}

/**
 * Ends the current session on the server, then in the browser.
 *
 * `signOut()` alone does not revoke. Signet's `POST /signout` only revokes when the
 * request names a session token, and the React wrapper always sends an empty one, so
 * the cookie is cleared while the Session stays valid. `DELETE /session` revokes the
 * caller's session, so it has to run first. Drop this and call `signOut()` directly
 * once Signet's sign-out falls back to the cookie's token.
 */
export async function revokeThenSignOut(
  signOut: () => Promise<unknown>,
  revoke: () => Promise<unknown> = () => signetClient.revokeSession(),
): Promise<void> {
  try {
    await revoke();
  } catch (error) {
    // `unauthorized` means the server already ended this session, so none is left to revoke.
    if (describeSignetError(error).code !== "unauthorized") throw error;
  }
  await signOut();
}
