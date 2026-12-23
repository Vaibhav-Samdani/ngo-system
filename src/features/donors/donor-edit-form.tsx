"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateDonor } from "@/features/donors/actions";

export type EditableDonor = {
  id: string;
  donorCode: string;
  name: string;
  phone: string | null;
  email: string | null;
  panOrTaxId: string | null;
  address: string | null;
  whatsappOptIn: boolean;
  isActive: boolean;
};

export function DonorEditForm({ donor }: { donor: EditableDonor }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [name, setName] = useState(donor.name);
  const [phone, setPhone] = useState(donor.phone ?? "");
  const [email, setEmail] = useState(donor.email ?? "");
  const [panOrTaxId, setPanOrTaxId] = useState(donor.panOrTaxId ?? "");
  const [address, setAddress] = useState(donor.address ?? "");
  const [whatsappOptIn, setWhatsappOptIn] = useState(donor.whatsappOptIn);
  const [isActive, setIsActive] = useState(donor.isActive);
  const [error, setError] = useState<string | null>(null);

  const safeCode =
    donor.donorCode && !/nan/i.test(donor.donorCode)
      ? donor.donorCode
      : `DNR-${donor.id.slice(-5).toUpperCase()}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await updateDonor(donor.id, {
        name,
        phone,
        email,
        panOrTaxId,
        address,
        whatsappOptIn,
        isActive,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      router.push(`/donors/${donor.id}`);
      router.refresh();
    });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary">Edit Donor</h1>
          <p className="font-mono text-xs text-text-secondary">{safeCode}</p>
        </div>
        <Link href={`/donors/${donor.id}`}>
          <Button type="button" variant="outline" size="sm">
            <ArrowLeft size={14} className="mr-1.5" />
            Back to Profile
          </Button>
        </Link>
      </div>

      {error && (
        <div className="rounded border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-600">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 md:p-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Donor Name *
            </label>
            <Input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Mobile Number (10 digits)
            </label>
            <Input
              type="tel"
              inputMode="numeric"
              value={phone}
              onChange={(e) =>
                setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
              }
              placeholder="9876543210"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              PAN (80G)
            </label>
            <Input
              type="text"
              maxLength={10}
              value={panOrTaxId}
              onChange={(e) =>
                setPanOrTaxId(
                  e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()
                )
              }
              placeholder="ABCDE1234F"
              className="font-mono uppercase"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Email (optional)
            </label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="donor@example.com"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              Address (optional)
            </label>
            <Input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Sanganer, Bhilwara"
            />
          </div>

          <div className="flex flex-col gap-2 pt-1 sm:col-span-2">
            <label className="flex items-center gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={whatsappOptIn}
                onChange={(e) => setWhatsappOptIn(e.target.checked)}
              />
              Opted in for WhatsApp receipt messages
            </label>
            <label className="flex items-center gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              Active donor record
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
          <Link href={`/donors/${donor.id}`}>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </Link>
          <Button type="submit" disabled={isPending}>
            <Save size={14} className="mr-1.5" />
            {isPending ? "Saving…" : "Save Changes"}
          </Button>
        </div>
      </form>
    </div>
  );
}