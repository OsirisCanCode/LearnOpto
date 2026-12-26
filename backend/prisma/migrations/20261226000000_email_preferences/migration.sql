-- AlterTable
ALTER TABLE "UserPreference" ADD COLUMN IF NOT EXISTS "weeklyDigestEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "digestLastSentAt" TIMESTAMP(3);
