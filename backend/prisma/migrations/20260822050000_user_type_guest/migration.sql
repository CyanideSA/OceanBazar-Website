-- Add guest to UserType enum (Postgres)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'UserType'
      AND e.enumlabel = 'guest'
  ) THEN
    ALTER TYPE "UserType" ADD VALUE 'guest';
  END IF;
END
$$;
