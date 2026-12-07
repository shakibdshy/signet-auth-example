"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@signet-auth-example/ui/components/dropdown-menu";
import { ChevronDown, LoaderCircle } from "lucide-react";

import {
  describeSignetError,
  isStaleSession,
  signetClient,
  type SignetError,
} from "@/lib/signet-client";
import { createRosterTracker } from "@/lib/roster-tracker";
import { InviteMemberDialog, NewOrganizationDialog } from "./security-dialogs";

type Org = Awaited<
  ReturnType<typeof signetClient.listOrganizations>
>["organizations"][number];
type Member = Awaited<
  ReturnType<typeof signetClient.listOrganizationMembers>
>["members"][number];

// Signet withholds organization data from a session older than its freshness
// window, and only a new sign-in lifts that. Say so instead of showing an
// empty organization.
function StaleSessionNotice() {
  return (
    <>
      For your security, Signet asks for a recent sign-in before showing this.{" "}
      <Link
        href="/sign-in"
        className="text-foreground transition-colors hover:underline"
      >
        Sign in again
      </Link>
      , then come back.
    </>
  );
}

export function OrganizationCard({
  user,
}: {
  user: { id: string; name: string; email: string };
}) {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [orgError, setOrgError] = useState<SignetError | null>(null);
  const [membersError, setMembersError] = useState<SignetError | null>(null);
  // A member-list response may update the card only while its organization is
  // still the selected one; roster-tracker.ts holds the rule.
  const [roster] = useState(createRosterTracker);

  const loadMembers = useCallback(
    async (orgId: string) => {
      const request = roster.begin(orgId);
      if (!request) return;
      setLoadingMembers(true);
      setMembersError(null);
      try {
        const res = await signetClient.listOrganizationMembers(orgId);
        if (roster.isCurrent(request)) setMembers(res.members ?? []);
      } catch (error) {
        if (roster.isCurrent(request)) {
          setMembers([]);
          setMembersError(describeSignetError(error));
        }
      } finally {
        if (roster.isCurrent(request)) setLoadingMembers(false);
      }
    },
    [roster],
  );

  // For when no organization is selected: clears the roster and retires any
  // request still in flight.
  const resetRoster = useCallback(() => {
    roster.select(null);
    setMembers([]);
    setMembersError(null);
    setLoadingMembers(false);
  }, [roster]);

  const loadOrganizations = useCallback(
    async (preferOrgId?: string) => {
      setLoadingOrgs(true);
      setOrgError(null);
      try {
        const [listRes, activeRes] = await Promise.all([
          signetClient.listOrganizations(),
          signetClient.activeOrganization().catch(() => null),
        ]);
        const list = listRes.organizations ?? [];
        setOrgs(list);

        const nextId =
          (preferOrgId && list.some((o) => o.id === preferOrgId)
            ? preferOrgId
            : null) ??
          (activeRes?.id && list.some((o) => o.id === activeRes.id)
            ? activeRes.id
            : null) ??
          list[0]?.id ??
          null;

        setSelectedOrgId(nextId);
        if (nextId) {
          roster.select(nextId);
          await loadMembers(nextId);
        } else {
          resetRoster();
        }
      } catch (error) {
        setOrgs([]);
        setSelectedOrgId(null);
        resetRoster();
        setOrgError(describeSignetError(error));
      } finally {
        setLoadingOrgs(false);
      }
    },
    [loadMembers, resetRoster, roster],
  );

  useEffect(() => {
    void loadOrganizations();
  }, [loadOrganizations]);

  async function selectOrg(org: Org) {
    setSelectedOrgId(org.id);
    roster.select(org.id);
    // The roster is keyed by organization_id in the query, not by the
    // active-organization cookie, so start it now: waiting for the POST below
    // would show the previous organization's members under the new name.
    const rosterLoad = loadMembers(org.id);
    try {
      await signetClient.setActiveOrganization({ organization_id: org.id });
    } catch {
      // Non-fatal if active-org endpoint is gated; still load members for view.
    }
    await rosterLoad;
  }

  const selectedOrg = orgs.find((o) => o.id === selectedOrgId) ?? null;

  return (
    <section className="flex flex-col gap-5 border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold">Organization</h2>
          {orgs.length > 0 ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    aria-label="Switch organization"
                    className="inline-flex w-fit items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                  />
                }
              >
                <span>{selectedOrg?.name ?? "Select organization"}</span>
                <ChevronDown className="size-3.5" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {orgs.map((org) => (
                  <DropdownMenuItem
                    key={org.id}
                    onClick={() => void selectOrg(org)}
                  >
                    {org.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : loadingOrgs || orgError ? null : (
            <span className="text-xs text-muted-foreground">Personal</span>
          )}
        </div>

        <NewOrganizationDialog
          ownerId={user.id}
          onCreated={(createdOrgId) => {
            void loadOrganizations(createdOrgId);
          }}
        />
      </div>

      {loadingOrgs ? (
        <div className="flex items-center gap-2 border-t pt-4 text-xs text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          Loading organizations…
        </div>
      ) : !selectedOrg ? (
        <div className="border-t pt-4 text-xs text-muted-foreground">
          {orgError ? (
            isStaleSession(orgError) ? (
              <StaleSessionNotice />
            ) : (
              `Cannot list organizations: ${orgError.message}. Create a new organization or ensure your account has organization permissions.`
            )
          ) : (
            "No organization yet. Create a new organization to become its owner/admin and invite members."
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center bg-muted font-mono text-sm font-semibold">
              {selectedOrg.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="flex flex-col">
              <span className="text-sm font-medium">{selectedOrg.name}</span>
              <span className="text-xs text-muted-foreground">
                {/* No count while the roster is loading or unavailable. */}
                {!loadingMembers && !membersError
                  ? `${members.length} ${members.length === 1 ? "member" : "members"} · `
                  : ""}
                <span className="font-mono">{selectedOrg.id}</span>
              </span>
            </div>
          </div>

          <div className="grid gap-6 border-t pt-4 sm:grid-cols-2">
            <div className="flex flex-col gap-3">
              <span className="border-b pb-2 text-xs font-semibold">
                Members
              </span>
              {loadingMembers ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <LoaderCircle
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  Loading members…
                </div>
              ) : membersError ? (
                <p className="text-xs text-muted-foreground">
                  {isStaleSession(membersError) ? (
                    <StaleSessionNotice />
                  ) : (
                    `Cannot list members: ${membersError.message}.`
                  )}
                </p>
              ) : members.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No members found.
                </p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {members.map((member) => {
                    const isSelf = member.user_id === user.id;
                    const display =
                      member.name ||
                      (isSelf ? user.name : member.email || member.user_id);
                    const badgeInitial = display.slice(0, 1).toUpperCase();
                    return (
                      <li
                        key={member.user_id}
                        className="flex items-center gap-3"
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted font-mono text-xs font-semibold">
                          {badgeInitial}
                        </span>
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate text-xs font-medium">
                            {display}
                            {isSelf ? " (you)" : ""}
                          </span>
                          <span className="truncate text-[0.7rem] text-muted-foreground">
                            {member.role}
                            {member.email ? ` · ${member.email}` : ""}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex flex-col gap-3">
              <span className="border-b pb-2 text-xs font-semibold">
                Invites
              </span>
              <p className="text-xs text-muted-foreground">
                Add an existing user to{" "}
                <span className="text-foreground">{selectedOrg.name}</span> by
                their email address.
              </p>
              <div className="mt-1 flex justify-end">
                <InviteMemberDialog
                  orgId={selectedOrg.id}
                  orgName={selectedOrg.name}
                  onInvited={() => {
                    void loadMembers(selectedOrg.id);
                  }}
                />
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
