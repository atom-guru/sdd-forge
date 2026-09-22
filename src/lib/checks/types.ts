import type {
  controls, criteriaScope, cuecs, documents, incidents, projects, publicClaims, publicSources,
  sections, systemChanges, vendors,
} from "@/db/schema";

export type CheckContext = {
  project: typeof projects.$inferSelect;
  sections: (typeof sections.$inferSelect)[];
  controls: (typeof controls.$inferSelect)[];
  scope: (typeof criteriaScope.$inferSelect)[];
  vendors: (typeof vendors.$inferSelect)[];
  cuecs: (typeof cuecs.$inferSelect)[];
  incidents: (typeof incidents.$inferSelect)[];
  changes: (typeof systemChanges.$inferSelect)[];
  documents: (typeof documents.$inferSelect)[];
  publicSources: (typeof publicSources.$inferSelect)[];
  publicClaims: (typeof publicClaims.$inferSelect)[];
  applicableCriteria: string[];
};

export type Side = { label: string; where?: string; quote?: string } | null;

export type FindingDraft = {
  ruleId: string;
  kind: "coverage" | "contradiction" | "scope" | "registers" | "period" | "language" | "hygiene" | "completeness";
  severity: "high" | "medium" | "low" | "info";
  title: string;
  detail?: string;
  left?: Side;
  right?: Side;
  /** Stable across runs so triage survives a re-run. */
  fingerprint: string;
};

export type Rule = {
  id: string;
  label: string;
  kind: FindingDraft["kind"];
  /** Some rules only make sense once the relevant thing has been uploaded. */
  needs?: ("controls" | "policies" | "assertion" | "prior" | "public")[];
  run: (ctx: CheckContext) => FindingDraft[];
};
