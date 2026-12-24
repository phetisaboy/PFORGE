-- Extend the existing assessment job allowlist for the integrated offline domain analyzer.
-- This does not enable live target activity or change approval requirements.

alter table public.assessment_jobs
  drop constraint if exists assessment_jobs_job_type_check;

alter table public.assessment_jobs
  add constraint assessment_jobs_job_type_check
  check (job_type in (
    'document_review',
    'sarif_import',
    'report_generation',
    'domain_review'
  ));
