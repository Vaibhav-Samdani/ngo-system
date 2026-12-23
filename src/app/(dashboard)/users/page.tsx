import { redirect } from "next/navigation";
import { ForbiddenError, UnauthenticatedError } from "@/lib/rbac";
import { getUsersSnapshot } from "@/features/users/actions";
import { UsersClient } from "@/features/users/users-client";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  let snapshot;
  try {
    snapshot = await getUsersSnapshot();
  } catch (err) {
    if (err instanceof UnauthenticatedError) {
      redirect("/sign-in");
    }
    if (err instanceof ForbiddenError) {
      redirect("/dashboard");
    }
    throw err;
  }

  return (
    <UsersClient
      initialUsers={snapshot.users}
      currentUserId={snapshot.currentUserId}
    />
  );
}