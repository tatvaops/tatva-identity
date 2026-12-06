import { NextResponse } from "next/server";
import { listSiteJournals, getSiteJournalBySlug } from "@/lib/data/site-journals";
import { createSiteJournalAction } from "@/lib/actions/site-journals";
import { requireSignedInResponse } from "./guard";
import { parseListQuery, readJsonBody } from "./http";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = parseListQuery(searchParams);
  if (!query.ok) return NextResponse.json({ error: query.error }, { status: 400 });
  const listed = await listSiteJournals(query.filters);
  if (listed.meta.error) return NextResponse.json({ error: listed.meta.error }, { status: 503 });
  return NextResponse.json({ journals: listed.data });
}

export async function POST(request: Request) {
  const denied = await requireSignedInResponse(request, { json: true });
  if (denied) return denied;
  const body = await readJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
  const result = await createSiteJournalAction(body.body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  if (!result.id) return NextResponse.json({ error: "Journal was created without an identifier." }, { status: 500 });
  const journal = await getSiteJournalBySlug(result.id, true);
  if (journal.meta.error) return NextResponse.json({ error: journal.meta.error }, { status: 503 });
  if (!journal.data) return NextResponse.json({ error: "Journal could not be loaded after creation." }, { status: 500 });
  return NextResponse.json({ journal: journal.data }, { status: 201 });
}
