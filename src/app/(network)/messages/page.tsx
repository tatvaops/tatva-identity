import { redirect } from "next/navigation";
import { QueryNotice } from "@/components/states/empty-state";
import { MessagesView } from "@/features/messaging/messages-view";
import { getAuthContext, isUuidSyntax } from "@/lib/data/query";
import { getOrganisationBySlug, getProfileByHandle, listConversations, listMessages, listPublicProfiles } from "@/lib/data/network";
import { startOrGetOrgConversation, startOrGetPersonConversation } from "@/lib/actions/messaging";
import { enquiriesReady, enquiryInboxSummary, getConversationEnquiry, type EnquiryListRow } from "@/lib/data/enquiries";
import { isFeatureEnabled } from "@/lib/features/flags";
import type { QueryMeta } from "@/lib/types/identity";
import type { ThreadDetail } from "@/lib/domain/messaging-ui-inbox";
import { loadThreadContexts, loadThreadDetail, type ThreadContexts } from "./thread-context-data";

/** Said when a "message this person / organisation" link could not be followed because a read failed. */
const START_READ_FAILED = "Couldn't open that conversation just now. Try again in a moment.";

/** Signing in from a link to one thread (a notification, an email) returns to that thread. */
function signInPath(thread: string | undefined) {
  const back = thread && isUuidSyntax(thread) ? "/messages?c=" + thread : "/messages";
  return `/auth/sign-in?next=${encodeURIComponent(back)}`;
}

/**
 * Follows a "message this person / organisation" link (?person=, ?to=, ?org=): redirects to the
 * thread, or returns why it could not be opened. A failed read is said as such, never as "not
 * available".
 */
async function followStartLink({ person, to, org }: { person?: string; to?: string; org?: string }): Promise<string | null> {
  let startError: string | null = null;
  let personId = person;
  if (!personId && to) {
    const profile = await getProfileByHandle(to);
    personId = profile.data?.id;
    if (!personId) startError = profile.meta.error ? START_READ_FAILED : "That person is not available to message.";
  }
  if (personId) {
    const started = await startOrGetPersonConversation(personId);
    if (started.ok && started.id) redirect(`/messages?c=${started.id}`);
    startError = started.ok ? null : started.error;
  }
  if (org) {
    const organisation = await getOrganisationBySlug(org);
    if (!organisation.data) {
      startError = organisation.meta.error ? START_READ_FAILED : "That organisation is no longer available.";
    } else {
      const started = await startOrGetOrgConversation(organisation.data.id);
      if (started.ok && started.id) redirect(`/messages?c=${started.id}`);
      startError = started.ok ? startError : started.error;
    }
  }
  return startError;
}

/** The inbox could not be read: say so under the page head, never as an empty inbox. */
function InboxUnavailable({ meta, startError }: Readonly<{ meta: QueryMeta; startError: string | null }>) {
  return (
    <div>
      <h1 className="type-display mb-3 text-[1.625rem] text-foreground sm:mb-4 sm:text-[2rem]">Messages</h1>
      {startError ? (
        <p className="mb-3 text-sm leading-6 text-destructive" role="alert">
          {startError}
        </p>
      ) : null}
      <QueryNotice configured={meta.configured} error={meta.error} variant="inline" title="Couldn't load your conversations" />
    </div>
  );
}

/**
 * The Enquiries link above the inbox: for members who sent or received a request, and, when
 * that could not be read, for everyone (without a count), so a failed read never hides it.
 */
function enquiriesLink(summary: Awaited<ReturnType<typeof enquiryInboxSummary>> | undefined) {
  if (summary === undefined) return null;
  if (summary === null) return { newCount: null };
  return summary.any ? { newCount: summary.newCount } : null;
}

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; person?: string; org?: string; q?: string; to?: string }>;
}) {
  const session = await getAuthContext();
  const { c, person, org, q, to } = await searchParams;
  if (!session.userId) redirect(signInPath(c));
  const userId = session.userId;
  const startError = await followStartLink({ person, to, org });

  // What each thread is about is read beside the inbox, not after it. It never rejects.
  const contextOn = await isFeatureEnabled("messaging-thread-context");
  const contextsLoad: Promise<ThreadContexts | null> = contextOn ? loadThreadContexts(userId) : Promise.resolve(null);
  // Requests (switch company-enquiries): only once their table exists; otherwise the inbox is as it was.
  const requestsReady = await enquiriesReady();
  const convos = await listConversations(userId, { businessFaces: requestsReady });
  if (convos.meta.error) return <InboxUnavailable meta={convos.meta} startError={startError} />;

  const requested = c && convos.data.some((row) => row.id === c) ? c : null;
  const activeId = requested ?? convos.data[0]?.id ?? null;
  const active = activeId ? convos.data.find((row) => row.id === activeId) ?? null : null;
  const detailLoad: Promise<ThreadDetail | null> =
    contextOn && active
      ? contextsLoad.then((contexts) => loadThreadDetail(userId, active, contexts?.links[active.id] ?? null))
      : Promise.resolve(null);
  const [messages, people, contexts, detail, enquiry, enquiries] = await Promise.all([
    activeId ? listMessages(activeId) : Promise.resolve(null),
    q ? listPublicProfiles({ query: q }, { pageSize: 8 }) : Promise.resolve(null),
    contextsLoad,
    detailLoad,
    requestsReady && active && (active.kind === "enquiry" || active.kind === "person")
      ? getConversationEnquiry(userId, active.id)
      : Promise.resolve<EnquiryListRow | null>(null),
    requestsReady ? enquiryInboxSummary(userId) : Promise.resolve(undefined),
  ]);
  return (
    <MessagesView
      conversations={convos.data}
      activeId={activeId}
      messages={messages?.data ?? []}
      selfId={userId}
      people={(people?.data ?? []).filter((row) => row.id !== userId)}
      peopleQuery={q ?? ""}
      startError={startError}
      contexts={contexts?.contexts ?? null}
      detail={detail}
      messagesFailed={Boolean(messages?.meta.error)}
      peopleFailed={Boolean(people?.meta.error)}
      enquiry={enquiry}
      enquiries={enquiriesLink(enquiries)}
    />
  );
}
