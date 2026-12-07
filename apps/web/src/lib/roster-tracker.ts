/**
 * Decides which member-list responses may update the organization card.
 *
 * A response counts only while its organization is still the selected one, the
 * selection has not changed since, and no newer request was started. A late
 * response for an organization the user already left — an invite refresh that
 * finished after a switch, say — therefore never replaces the roster on screen.
 */
export type RosterRequest = { readonly orgId: string; readonly ticket: number };

export function createRosterTracker() {
  let selected: string | null = null;
  let latest = 0;
  return {
    /** Records which organization the card shows (null for none) and retires every pending request. */
    select(orgId: string | null) {
      selected = orgId;
      latest += 1;
    },
    /**
     * Registers a member-list request. Returns null when `orgId` is not the
     * selected organization, since nothing would show its response, and leaves
     * the selected organization's pending request untouched.
     */
    begin(orgId: string): RosterRequest | null {
      if (selected !== orgId) return null;
      return { orgId, ticket: ++latest };
    },
    /** Whether the response to `request` may update the roster. */
    isCurrent(request: RosterRequest): boolean {
      return selected === request.orgId && request.ticket === latest;
    },
  };
}
