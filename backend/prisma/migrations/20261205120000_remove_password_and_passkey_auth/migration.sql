-- DropForeignKey
ALTER TABLE "PasskeyCredential" DROP CONSTRAINT "PasskeyCredential_userId_fkey";

-- AlterTable
ALTER TABLE "User" DROP COLUMN "failedLoginCount",
DROP COLUMN "lastFailedLoginAt",
DROP COLUMN "passwordHash";

-- DropTable
DROP TABLE "PasskeyCredential";

