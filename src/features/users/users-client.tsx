"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  UserPlus,
  Shield,
  KeyRound,
  LogOut,
  Pencil,
  Check,
  X,
} from "lucide-react";
import {
  createStaffUser,
  resetStaffPassword,
  revokeUserSessions,
  toggleUserActive,
  updateStaffUser,
} from "@/features/users/actions";
import type { Role } from "@/lib/rbac";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type StaffRow = {
  id: string;
  name: string;
  username: string;
  email: string;
  phoneNumber: string | null;
  emailVerified: boolean;
  role: Role;
  isActive: boolean;
  createdAt: string;
  activeSessions: number;
  activityCount: number;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UsersClient({
  initialUsers,
  currentUserId,
}: {
  initialUsers: StaffRow[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Create form state
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [role, setRole] = useState<Role>("DATA_ENTRY_OPERATOR");
  const [password, setPassword] = useState("");

  // Edit row state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRole, setEditRole] = useState<Role>("DATA_ENTRY_OPERATOR");
  const [editActive, setEditActive] = useState(true);

  // Password reset modal state
  const [resetUser, setResetUser] = useState<{ id: string; name: string; username: string } | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const startEdit = (u: StaffRow) => {
    setEditingId(u.id);
    setEditName(u.name);
    setEditUsername(u.username);
    setEditPhone(u.phoneNumber ?? "");
    setEditRole(u.role);
    setEditActive(u.isActive);
    setNotice(null);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    startTransition(async () => {
      const res = await createStaffUser({
        name,
        username,
        email,
        phoneNumber: phoneNumber || undefined,
        role,
        password: password || undefined,
      });

      if (!res.ok) {
        setNotice({ type: "err", text: res.error });
        return;
      }

      setName("");
      setUsername("");
      setEmail("");
      setPhoneNumber("");
      setPassword("");
      setRole("DATA_ENTRY_OPERATOR");
      setNotice({ type: "ok", text: "Staff account created." });
      router.refresh();
    });
  };

  const handleSaveEdit = (userId: string) => {
    setNotice(null);

    startTransition(async () => {
      const res = await updateStaffUser({
        userId,
        name: editName,
        username: editUsername,
        phoneNumber: editPhone || undefined,
        role: editRole,
        isActive: editActive,
      });

      if (!res.ok) {
        setNotice({ type: "err", text: res.error });
        return;
      }

      setEditingId(null);
      setNotice({ type: "ok", text: "Staff details updated." });
      router.refresh();
    });
  };

  const handleResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser) return;
    setNotice(null);

    startTransition(async () => {
      const res = await resetStaffPassword(resetUser.id, newPassword);
      if (!res.ok) {
        setNotice({ type: "err", text: res.error });
        return;
      }

      setNotice({
        type: "ok",
        text: `Password reset for @${resetUser.username}. Active sessions revoked.`,
      });
      setResetUser(null);
      setNewPassword("");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-primary">Staff &amp; Access</h1>
          <p className="text-sm text-text-secondary">
            Maharana Pratap Gau Upchar Kendra, Sanganer · Admin-managed accounts
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded bg-primary/10 text-primary">
          <Shield size={14} />
          RBAC Enforced
        </div>
      </div>

      {notice && (
        <div
          className={cn(
            "text-xs rounded-[var(--radius-button)] border px-3.5 py-2.5",
            notice.type === "ok"
              ? "bg-success/10 border-success/30 text-success"
              : "bg-error/10 border-error/30 text-error"
          )}
        >
          {notice.text}
        </div>
      )}

      {/* Create Staff Form */}
      <form
        onSubmit={handleCreate}
        className="bg-surface border border-border rounded-[var(--radius-card)] p-4 md:p-5 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-primary">
          <UserPlus size={16} />
          Create Staff Account
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Input
            placeholder="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            placeholder="Username (e.g. accountant1)"
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ""))}
            required
          />
          <Input
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            inputMode="numeric"
            maxLength={10}
            placeholder="10-digit mobile (optional)"
            value={phoneNumber}
            onChange={(e) =>
              setPhoneNumber(e.target.value.replace(/\D/g, "").slice(0, 10))
            }
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className="h-9 rounded-[var(--radius-button)] border border-border bg-background px-3 text-sm text-text"
          >
            <option value="DATA_ENTRY_OPERATOR">Data Entry Operator</option>
            <option value="ACCOUNTANT">Accountant</option>
            <option value="ADMIN">Admin</option>
          </select>
          <Input
            type="password"
            placeholder="Initial password (min 8 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : "Create User"}
          </Button>
        </div>
      </form>

      {/* Staff Table */}
      <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-background/70 text-xs text-text-secondary">
              <th className="py-3 px-4 font-medium">Staff Member</th>
              <th className="py-3 px-4 font-medium">Username</th>
              <th className="py-3 px-4 font-medium">10-Digit Phone</th>
              <th className="py-3 px-4 font-medium">Role</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium">Sessions</th>
              <th className="py-3 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {initialUsers.map((u) => {
              const isEditing = editingId === u.id;
              const isSelf = u.id === currentUserId;

              return (
                <tr key={u.id} className="hover:bg-background/40">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-full bg-primary/15 border border-primary/25 text-primary font-semibold text-xs flex items-center justify-center shrink-0">
                        {getInitials(isEditing ? editName : u.name)}
                      </div>
                      <div className="min-w-0">
                        {isEditing ? (
                          <Input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="h-8 text-xs"
                          />
                        ) : (
                          <div className="font-medium text-text truncate">
                            {u.name}
                            {isSelf && (
                              <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-accent/15 text-accent font-semibold">
                                You
                              </span>
                            )}
                          </div>
                        )}
                        <div className="text-xs text-text-muted truncate">{u.email}</div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-4 font-mono text-xs">
                    {isEditing ? (
                      <Input
                        value={editUsername}
                        onChange={(e) =>
                          setEditUsername(e.target.value.replace(/\s+/g, ""))
                        }
                        className="h-8 text-xs font-mono w-36"
                      />
                    ) : (
                      `@${u.username}`
                    )}
                  </td>

                  <td className="py-3 px-4 font-mono text-xs">
                    {isEditing ? (
                      <Input
                        inputMode="numeric"
                        maxLength={10}
                        value={editPhone}
                        onChange={(e) =>
                          setEditPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                        }
                        className="h-8 text-xs font-mono w-32"
                      />
                    ) : (
                      u.phoneNumber ?? "—"
                    )}
                  </td>

                  <td className="py-3 px-4">
                    {isEditing ? (
                      <select
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value as Role)}
                        disabled={isSelf}
                        className="h-8 rounded border border-border bg-background px-2 text-xs"
                      >
                        <option value="DATA_ENTRY_OPERATOR">DATA_ENTRY_OPERATOR</option>
                        <option value="ACCOUNTANT">ACCOUNTANT</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    ) : (
                      <span className="text-xs font-medium px-2 py-0.5 rounded bg-background border border-border">
                        {u.role}
                      </span>
                    )}
                  </td>

                  <td className="py-3 px-4">
                    {isEditing ? (
                      <label className="inline-flex items-center gap-1.5 text-xs">
                        <input
                          type="checkbox"
                          checked={editActive}
                          disabled={isSelf}
                          onChange={(e) => setEditActive(e.target.checked)}
                        />
                        Active
                      </label>
                    ) : (
                      <button
                        type="button"
                        disabled={isSelf || isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await toggleUserActive(u.id);
                            if (!res.ok) {
                              setNotice({ type: "err", text: res.error });
                              return;
                            }
                            router.refresh();
                          })
                        }
                        className={cn(
                          "text-xs font-medium px-2 py-0.5 rounded border",
                          u.isActive
                            ? "bg-success/10 border-success/30 text-success"
                            : "bg-error/10 border-error/30 text-error",
                          isSelf && "opacity-70 cursor-not-allowed"
                        )}
                      >
                        {u.isActive ? "Active" : "Disabled"}
                      </button>
                    )}
                  </td>

                  <td className="py-3 px-4 text-xs text-text-secondary font-mono">
                    {u.activeSessions}
                  </td>

                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {isEditing ? (
                        <>
                          <Button
                            size="sm"
                            disabled={isPending}
                            onClick={() => handleSaveEdit(u.id)}
                          >
                            <Check size={14} />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingId(null)}
                          >
                            <X size={14} />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => startEdit(u)}
                            title="Edit user"
                          >
                            <Pencil size={14} />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setResetUser({
                                id: u.id,
                                name: u.name,
                                username: u.username,
                              });
                              setNewPassword("");
                            }}
                            title="Reset password"
                          >
                            <KeyRound size={14} />
                          </Button>
                          {u.activeSessions > 0 && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() =>
                                startTransition(async () => {
                                  const res = await revokeUserSessions(u.id);
                                  if (!res.ok) {
                                    setNotice({ type: "err", text: res.error });
                                    return;
                                  }
                                  setNotice({
                                    type: "ok",
                                    text: `Revoked ${res.data.revokedCount} session(s) for @${u.username}.`,
                                  });
                                  router.refresh();
                                })
                              }
                              title="Revoke sessions"
                            >
                              <LogOut size={14} />
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Admin Password Reset Modal */}
      {resetUser && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleResetPassword}
            className="w-full max-w-sm bg-surface border border-border rounded-[var(--radius-card)] p-5 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-primary">Reset Password</h2>
              <p className="text-xs text-text-secondary">
                Set a new password for {resetUser.name} (@{resetUser.username})
              </p>
            </div>

            <Input
              type="password"
              minLength={8}
              placeholder="New password (min 8 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setResetUser(null);
                  setNewPassword("");
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Resetting…" : "Update Password"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}