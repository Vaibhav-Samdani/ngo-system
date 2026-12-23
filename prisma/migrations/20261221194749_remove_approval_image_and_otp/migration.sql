/*
  Warnings:

  - The values [OTP] on the enum `WhatsAppMessageType` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `approvalStatus` on the `user` table. All the data in the column will be lost.
  - You are about to drop the column `approvedAt` on the `user` table. All the data in the column will be lost.
  - You are about to drop the column `approvedById` on the `user` table. All the data in the column will be lost.
  - You are about to drop the column `image` on the `user` table. All the data in the column will be lost.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "WhatsAppMessageType_new" AS ENUM ('RECEIPT', 'THANK_YOU', 'REMINDER', 'APPEAL', 'FESTIVAL_GREETING', 'CUSTOM');
ALTER TABLE "WhatsAppMessage" ALTER COLUMN "messageType" TYPE "WhatsAppMessageType_new" USING ("messageType"::text::"WhatsAppMessageType_new");
ALTER TYPE "WhatsAppMessageType" RENAME TO "WhatsAppMessageType_old";
ALTER TYPE "WhatsAppMessageType_new" RENAME TO "WhatsAppMessageType";
DROP TYPE "public"."WhatsAppMessageType_old";
COMMIT;

-- AlterTable
ALTER TABLE "user" DROP COLUMN "approvalStatus",
DROP COLUMN "approvedAt",
DROP COLUMN "approvedById",
DROP COLUMN "image",
ALTER COLUMN "emailVerified" SET DEFAULT true,
ALTER COLUMN "isActive" SET DEFAULT true;

-- DropEnum
DROP TYPE "ApprovalStatus";
