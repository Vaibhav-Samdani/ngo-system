-- AlterTable
ALTER TABLE "Donation" ADD COLUMN     "description" TEXT,
ADD COLUMN     "purpose" TEXT;

-- CreateIndex
CREATE INDEX "ledger_account_type_isActive_idx" ON "ledger_account"("type", "isActive");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_categoryAccountId_fkey" FOREIGN KEY ("categoryAccountId") REFERENCES "ledger_account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
