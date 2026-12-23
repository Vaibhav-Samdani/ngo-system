import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import { DonorEditForm } from "@/features/donors/donor-edit-form";

export const dynamic = "force-dynamic";

export default async function EditDonorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("donor:write");
  const { id } = await params;

  const donor = await db.donor.findUnique({
    where: { id },
    select: {
      id: true,
      donorCode: true,
      name: true,
      phone: true,
      email: true,
      panOrTaxId: true,
      address: true,
      whatsappOptIn: true,
      isActive: true,
    },
  });

  if (!donor) notFound();

  return <DonorEditForm donor={donor} />;
}