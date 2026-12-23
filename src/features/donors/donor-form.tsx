"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { donorSchema, type DonorInput } from "@/lib/validation/donor";
import { createDonor, updateDonor } from "./actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function DonorForm({ donorId, defaultValues }: { donorId?: string; defaultValues?: Partial<DonorInput> }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DonorInput>({
    resolver: zodResolver(donorSchema),
    defaultValues: { country: "India", whatsappOptIn: false, ...defaultValues },
  });

  const onSubmit = async (values: DonorInput) => {
    setServerError(null);
    const result = donorId ? await updateDonor(donorId, values) : await createDonor(values);
    if (!result.ok) {
      setServerError(result.error);
      return;
    }
    router.push(`/donors/${result.data.id}`);
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 max-w-xl">
      {serverError && <p className="text-sm text-error">{serverError}</p>}

      <div>
        <label className="text-sm font-medium block mb-1">Full name *</label>
        <Input {...register("name")} />
        {errors.name && <p className="text-xs text-error mt-1">{errors.name.message}</p>}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-sm font-medium block mb-1">Phone (WhatsApp)</label>
          <Input placeholder="+919812345678" {...register("phone")} />
          {errors.phone && <p className="text-xs text-error mt-1">{errors.phone.message}</p>}
        </div>
        <div>
          <label className="text-sm font-medium block mb-1">Email</label>
          <Input type="email" {...register("email")} />
          {errors.email && <p className="text-xs text-error mt-1">{errors.email.message}</p>}
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...register("whatsappOptIn")} className="h-4 w-4" />
        Donor has consented to receive WhatsApp messages (receipts, reminders, appeals)
      </label>

      <div>
        <label className="text-sm font-medium block mb-1">PAN / Tax ID</label>
        <Input {...register("panOrTaxId")} />
      </div>

      <div>
        <label className="text-sm font-medium block mb-1">Address</label>
        <Input {...register("address")} />
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Input placeholder="City" {...register("city")} />
        <Input placeholder="State" {...register("state")} />
        <Input placeholder="Postal code" {...register("postalCode")} />
      </div>

      <div>
        <label className="text-sm font-medium block mb-1">Notes</label>
        <textarea
          {...register("notes")}
          rows={3}
          className="w-full rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
        />
      </div>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Saving…" : donorId ? "Save changes" : "Add donor"}
      </Button>
    </form>
  );
}
