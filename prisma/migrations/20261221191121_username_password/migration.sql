-- 1. Add columns as nullable first so existing rows don't fail
ALTER TABLE "user"
  ADD COLUMN IF NOT EXISTS "displayUsername" TEXT,
  ADD COLUMN IF NOT EXISTS "username" TEXT;

-- 2. Backfill unique usernames for existing rows
UPDATE "user"
SET
  "username" = CASE
    WHEN "email" = 'vaibhavsamdani25@gmail.com' THEN 'admin'
    ELSE LOWER(SPLIT_PART("email", '@', 1)) || '_' || RIGHT("id", 4)
  END,
  "displayUsername" = CASE
    WHEN "email" = 'vaibhavsamdani25@gmail.com' THEN 'admin'
    ELSE LOWER(SPLIT_PART("email", '@', 1)) || '_' || RIGHT("id", 4)
  END
WHERE "username" IS NULL;

-- 3. Enforce NOT NULL and unique constraint
ALTER TABLE "user" ALTER COLUMN "username" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "user_username_key" ON "user"("username");