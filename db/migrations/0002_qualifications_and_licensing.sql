-- JapaPlan migration 0002: distinct academic qualifications & professional registration metadata
-- Additive and non-destructive: preserves existing JSONB assessment answers untouched without
-- silently converting legacy combined "bachelors / hnd" or "diploma" answers.

ALTER TABLE assessments
  ADD COLUMN IF NOT EXISTS education_level TEXT,
  ADD COLUMN IF NOT EXISTS professional_field TEXT,
  ADD COLUMN IF NOT EXISTS registration_status TEXT;

-- Backfill indexed summary columns from existing JSONB answers without mutating answers.
UPDATE assessments
SET
  education_level = COALESCE(education_level, NULLIF(answers->>'education', '')),
  professional_field = COALESCE(professional_field, NULLIF(answers->'professional'->>'field', '')),
  registration_status = COALESCE(registration_status, NULLIF(answers->'professional'->>'registrationStatus', ''))
WHERE education_level IS NULL OR professional_field IS NULL OR registration_status IS NULL;

CREATE INDEX IF NOT EXISTS idx_assessments_education_level ON assessments (education_level) WHERE education_level IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assessments_professional_field ON assessments (professional_field) WHERE professional_field IS NOT NULL;
