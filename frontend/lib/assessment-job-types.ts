export const JOB_TYPES = [
  "document_review",
  "sarif_import",
  "report_generation",
  "domain_review",
] as const;

export type JobType = (typeof JOB_TYPES)[number];
