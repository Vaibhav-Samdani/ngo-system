import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export type Role = "ADMIN" | "ACCOUNTANT" | "DATA_ENTRY_OPERATOR";

export const ALL_PERMISSIONS = [
  "user:manage",
  "fund:manage",
  "donor:read",
  "donor:write",
  "donor:delete",
  "donation:read",
  "donation:create",
  "donation:cancel",
  "receipt:print",
  "expense:read",
  "expense:create",
  "expense:cancel",
  "accounting:read",
  "accounting:write",
  "reconciliation:read",
  "reconciliation:write",
  "report:read",
  "report:export",
  "audit:read",
  "whatsapp:read",
  "whatsapp:send",
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

/**
 * What each role may do. Checked on the server for every mutating action and
 * every sensitive read — frontend button-hiding is never the actual
 * authorization boundary.
 */
const DATA_ENTRY_PERMISSIONS = new Set<Permission>([
  "donor:read",
  "donor:write",
  "donation:read",
  "donation:create",
  "receipt:print",
  "whatsapp:read",
]);

const ACCOUNTANT_PERMISSIONS = new Set<Permission>([
  ...DATA_ENTRY_PERMISSIONS,
  "donation:cancel",
  "expense:read",
  "expense:create",
  "expense:cancel",
  "accounting:read",
  "accounting:write",
  "reconciliation:read",
  "reconciliation:write",
  "report:read",
  "report:export",
  "audit:read",
  "whatsapp:send",
]);

const ADMIN_PERMISSIONS = new Set<Permission>([
  ...ACCOUNTANT_PERMISSIONS,
  "user:manage",
  "fund:manage",
  "donor:delete",
]);

export const PERMISSIONS: Record<Role, Set<Permission>> = {
  ADMIN: ADMIN_PERMISSIONS,
  ACCOUNTANT: ACCOUNTANT_PERMISSIONS,
  DATA_ENTRY_OPERATOR: DATA_ENTRY_PERMISSIONS,
};

export class ForbiddenError extends Error {
  public readonly permission: Permission;

  constructor(permission: Permission) {
    super(`Not permitted: ${permission}`);
    this.name = "ForbiddenError";
    this.permission = permission;
  }
}

export class UnauthenticatedError extends Error {
  constructor() {
    super("Not signed in");
    this.name = "UnauthenticatedError";
  }
}

export function hasPermission(
  role: string | null | undefined,
  permission: Permission
): boolean {
  if (!role) return false;
  const rolePermissions = PERMISSIONS[role as Role];
  return rolePermissions ? rolePermissions.has(permission) : false;
}

/** Reads the current session in a Server Component / Server Action / Route Handler. */
export async function getCurrentUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) return null;

  const user = await db.user.findUnique({ where: { id: session.user.id } });
  if (!user || !user.isActive) return null;

  return user;
}

/** Throws UnauthenticatedError / ForbiddenError — call at the top of every server action. */
export async function requirePermission(permission: Permission) {
  const user = await getCurrentUser();
  if (!user) throw new UnauthenticatedError();

  if (!hasPermission(user.role, permission)) {
    throw new ForbiddenError(permission);
  }

  return user;
}