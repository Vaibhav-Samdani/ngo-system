/*
  Warnings:

  - A unique constraint covering the columns `[receiptNumber]` on the table `DonationReceipt` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `receiptNumber` to the `DonationReceipt` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "DonationReceipt" ADD COLUMN     "is80GEligible" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "issuedCount" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "lastIssuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "panSnapshot" TEXT,
ADD COLUMN     "receiptNumber" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "approvalNote" TEXT,
ADD COLUMN     "checkedAt" TIMESTAMP(3),
ADD COLUMN     "checkedById" TEXT,
ADD COLUMN     "needsChecker" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "WhatsAppMessage" ADD COLUMN     "lastAttemptAt" TIMESTAMP(3),
ADD COLUMN     "retryCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ReceiptSequence" (
    "id" TEXT NOT NULL,
    "fyKey" TEXT NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReceiptSequence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReceiptSequence_fyKey_key" ON "ReceiptSequence"("fyKey");

-- CreateIndex
CREATE UNIQUE INDEX "DonationReceipt_receiptNumber_key" ON "DonationReceipt"("receiptNumber");
