/** A project an organisation named the member on, which the member has not answered yet. */
export type PendingProjectMention = {
  /** The project_contributors row id: what respondToProjectMention takes as contributorId. */
  id: string;
  roleTitle: string | null;
  project: { id: string; slug: string; name: string; city: string | null };
  /** The organisation that named the member. Null when it is gone or cannot be read. */
  organisation: { name: string; slug: string | null } | null;
};
