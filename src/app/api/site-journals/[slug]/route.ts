import { NextResponse } from "next/server";
import { deleteSiteJournalAction, updateSiteJournalAction } from "@/lib/actions/site-journals";
import { getSiteJournalBySlug } from "@/lib/data/site-journals";
import { requireSignedInResponse } from "@/app/api/site-journals/guard";
import { readJsonBody } from "@/app/api/site-journals/http";

type Params = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { slug } = await params;
  const journal = await getSiteJournalBySlug(slug, true);
  if (journal.meta.error) return NextResponse.json({ error: journal.meta.error }, { status: 503 });
  if (!journal.data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ journal: journal.data });
}

/** Owner: change descriptive fields while the journal is a draft or in review. */
export async function PATCH(request: Request, { params }: Params) {
  const { slug } = await params;
  const denied = await requireSignedInResponse(request, { json: true });
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
  const result = await updateSiteJournalAction(slug, body.body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  const journal = await getSiteJournalBySlug(slug, true);
  if (journal.meta.error) return NextResponse.json({ error: journal.meta.error }, { status: 503 });
  return NextResponse.json({ journal: journal.data });
}

/** Owner: delete a draft journal. */
export async function DELETE(request: Request, { params }: Params) {
  const { slug } = await params;
  const denied = await requireSignedInResponse(request);
  if (denied) return denied;
  const result = await deleteSiteJournalAction(slug);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
