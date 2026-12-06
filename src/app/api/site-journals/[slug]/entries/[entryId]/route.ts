import { NextResponse } from "next/server";
import { deleteSiteJournalEntryAction, updateSiteJournalEntryAction } from "@/lib/actions/site-journals";
import { getSiteJournalBySlug } from "@/lib/data/site-journals";
import { requireSignedInResponse } from "@/app/api/site-journals/guard";
import { readJsonBody } from "@/app/api/site-journals/http";

type Params = { params: Promise<{ slug: string; entryId: string }> };

/** Author: correct a weekly entry while the journal is not archived. */
export async function PATCH(request: Request, { params }: Params) {
  const { slug, entryId } = await params;
  const denied = await requireSignedInResponse(request, { json: true });
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
  const result = await updateSiteJournalEntryAction(slug, entryId, body.body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  const journal = await getSiteJournalBySlug(slug, true);
  if (journal.meta.error) return NextResponse.json({ error: journal.meta.error }, { status: 503 });
  return NextResponse.json({ journal: journal.data });
}

/** Author or journal owner: remove a weekly entry while the journal is not archived. */
export async function DELETE(request: Request, { params }: Params) {
  const { slug, entryId } = await params;
  const denied = await requireSignedInResponse(request);
  if (denied) return denied;
  const result = await deleteSiteJournalEntryAction(slug, entryId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
