-- Tighten audit engine-version metadata validation.
-- The original check allowed an empty string; retain the 40-character cap
-- while requiring a non-empty version identifier.

alter table public.assessment_review_events
  drop constraint if exists assessment_review_events_engine_version_check;

alter table public.assessment_review_events
  add constraint assessment_review_events_engine_version_check
  check (char_length(engine_version) between 1 and 40);
