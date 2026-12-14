-- PasskeyCredential was created with `prisma db push` and never had a migration of its own,
-- so every statement here tolerates it being absent (fresh databases built from migrations).

-- DropForeignKey
ALTER TABLE IF EXISTS "PasskeyCredential" DROP CONSTRAINT IF EXISTS "PasskeyCredential_userId_fkey";

-- AlterTable
ALTER TABLE "User" DROP COLUMN IF EXISTS "failedLoginCount",
DROP COLUMN IF EXISTS "lastFailedLoginAt",
DROP COLUMN IF EXISTS "passwordHash";

-- DropTable
DROP TABLE IF EXISTS "PasskeyCredential";
