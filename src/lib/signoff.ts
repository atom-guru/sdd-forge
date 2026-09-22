/**
 * The exact wording each signer agrees to.
 *
 * It lives apart from the action that records it so the text can be shown to
 * somebody before they sign — a sign-off against a statement nobody read is
 * not worth recording.
 */
export const STATEMENTS: Record<string, string> = {
  preparer:
    "I prepared this description and believe it presents the system as it was designed and operated, " +
    "without omitting or distorting information a user entity would find relevant.",
  reviewer:
    "I have reviewed this description against the records available to me and consider it a fair account of " +
    "the system.",
  approver:
    "I approve this description for circulation to our service auditor.",
  management:
    "On behalf of management, I assert that this description presents the system that was designed and " +
    "implemented, and that it does not omit or distort information likely to be relevant to a broad range of " +
    "user entities and the independent auditors who report on it.",
};

export const STAGE_LABEL: Record<string, string> = {
  preparer: "Prepared by",
  reviewer: "Reviewed by",
  approver: "Approved for the auditor",
  management: "Management's assertion",
};
