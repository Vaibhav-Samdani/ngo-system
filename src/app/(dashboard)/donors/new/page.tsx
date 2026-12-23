import { DonorForm } from "@/features/donors/donor-form";

export default function NewDonorPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Add donor</h1>
      <DonorForm />
    </div>
  );
}
