import { redirect } from "next/navigation";
import { getCurrentUser, type Role } from "@/lib/rbac";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }

  const safeUser = {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role as Role,
  };

  return (
    <div className="min-h-screen flex bg-background text-text">
      <div className="print:hidden">
        {/* <Sidebar role={safeUser.role} /> */}
        <Sidebar role={safeUser.role} variant="desktop" />
        <Sidebar role={safeUser.role} variant="mobile" />
      </div>
      <div className="flex-1 flex flex-col min-w-0">
        <div className="print:hidden">
          <Topbar user={safeUser} />
        </div>
        <main className="flex-1 p-4 md:p-6 overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
}