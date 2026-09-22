/**
 * Roles, with no server imports, so client components can read the labels
 * without dragging the database into the browser bundle.
 */
export type Role = "owner" | "admin" | "editor" | "contributor" | "reviewer" | "auditor";

/** Ordered from most to least. A check is "does your role sit at or above X". */
export const ROLE_RANK: Record<Role, number> = {
  owner: 60, admin: 50, editor: 40, reviewer: 30, contributor: 20, auditor: 10,
};

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  editor: "Editor",
  reviewer: "Reviewer",
  contributor: "Contributor",
  auditor: "Auditor (read-only)",
};

export const ROLE_HELP: Record<Role, string> = {
  owner: "Everything, including settings and deleting the organisation.",
  admin: "Manage people, projects and settings. Cannot delete the organisation.",
  editor: "Write and edit any section, run checks, take versions.",
  reviewer: "Comment and approve sections. Cannot edit the text directly.",
  contributor: "Edit only the sections they were invited to. Cannot take versions.",
  auditor: "Read the document and leave comments. Changes nothing.",
};

export const atLeast = (role: Role, min: Role) => ROLE_RANK[role] >= ROLE_RANK[min];
