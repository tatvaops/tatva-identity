/** Console destination for an audit-log entity, when one exists. */
export function auditEntityHref(kind: string | null | undefined, id: string | null | undefined): string | null {
  if (!kind || !id) return null;
  const normalised = kind.trim().toLowerCase();
  if (normalised === "profile" || normalised === "person") return `/admin/people/${id}`;
  if (normalised === "organisation" || normalised === "org") return `/admin/organisations/${id}`;
  if (normalised === "job" || normalised === "gig") {
    return `/admin/opportunities?q=${encodeURIComponent(id.slice(0, 8))}`;
  }
  if (normalised === "project" || normalised === "network_project") {
    return `/admin/projects?q=${encodeURIComponent(id.slice(0, 8))}`;
  }
  if (normalised === "content_report" || normalised === "post" || normalised === "report") {
    return "/admin/moderation";
  }
  if (normalised === "verification_request" || normalised === "verification") {
    return "/admin/verifications";
  }
  if (normalised === "site_journal" || normalised === "journal") {
    return "/admin/site-journals";
  }
  if (normalised === "platform_admin" || normalised === "operator") {
    return "/admin/settings#operators";
  }
  if (normalised === "api_credential" || normalised === "credential") {
    return "/admin/settings#api-credentials";
  }
  if (normalised === "forum_link") return "/admin/forums";
  return null;
}
