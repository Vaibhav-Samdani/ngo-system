import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import { DonationEntryForm } from "@/features/donations/donation-entry-form";

export const dynamic = "force-dynamic";

export default async function DonationsPage() {
  await requirePermission("donation:create");

  const [donors, funds] = await Promise.all([
    db.donor.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, donorCode: true, phone: true, panOrTaxId: true },
    }),
    db.fund.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
  ]);

  return <DonationEntryForm donors={donors} funds={funds} />;
}