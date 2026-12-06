import type { Metadata } from "next";
import { redirect } from "next/navigation";

/** /careers/[id] is a shareable apply link; the job page at /jobs/[id] is canonical. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: "Job", alternates: { canonical: `/jobs/${encodeURIComponent(id)}` } };
}

export default async function CareerJobLink({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/jobs/${encodeURIComponent(id)}`);
}
