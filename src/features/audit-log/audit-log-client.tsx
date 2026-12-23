"use client";

import { useState } from "react";
import { getAuditLogs } from "@/features/audit-log/actions";
import type { AuditAction } from "@/generated/prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChevronDown, ChevronRight, Download, Search } from "lucide-react";

type LogRow = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  previousValue: unknown;
  newValue: unknown;
  ipAddress: string | null;
  createdAt: string;
};

type InitialData = Awaited<ReturnType<typeof getAuditLogs>>;

const ACTION_BADGE: Record<AuditAction, string> = {
  CREATE: "bg-success/15 text-success",
  UPDATE: "bg-primary/15 text-primary",
  CANCEL: "bg-amber-500/15 text-amber-400",
  DELETE: "bg-error/15 text-error",
  LOGIN: "bg-border/60 text-text",
  LOGOUT: "bg-border/60 text-text-secondary",
  EXPORT: "bg-border/60 text-text-secondary",
};

function formatJson(value: unknown): string {
  if (value === null || value === undefined) return "—";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function AuditLogClient({ initialData }: { initialData: InitialData }) {
  const [data, setData] = useState<InitialData>(initialData);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState<AuditAction | "ALL">("ALL");
  const [entityType, setEntityType] = useState("ALL");
  const [userId, setUserId] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const runQuery = async (page = 1) => {
    setLoading(true);
    try {
      const next = await getAuditLogs({
        search: search || undefined,
        action,
        entityType,
        userId,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page,
        pageSize: 50,
      });
      setData(next);
      setExpandedId(null);
    } finally {
      setLoading(false);
    }
  };

  const resetFilters = async () => {
    setSearch("");
    setAction("ALL");
    setEntityType("ALL");
    setUserId("ALL");
    setFromDate("");
    setToDate("");
    setLoading(true);
    try {
      const next = await getAuditLogs({ page: 1, pageSize: 50 });
      setData(next);
      setExpandedId(null);
    } finally {
      setLoading(false);
    }
  };

  const exportCsv = () => {
    const header = [
      "Timestamp",
      "User Name",
      "User Email",
      "Role",
      "Action",
      "Module",
      "Record ID",
      "IP Address",
    ];
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = data.logs.map((l) => [
      escape(new Date(l.createdAt).toISOString()),
      escape(l.userName),
      escape(l.userEmail),
      escape(l.userRole),
      escape(l.action),
      escape(l.entityType),
      escape(l.entityId),
      escape(l.ipAddress ?? ""),
    ]);

    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ngo-audit-log-page-${data.page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">Total Logged Events</p>
          <p className="text-xl font-semibold font-mono mt-1">
            {data.summary.totalAll}
          </p>
        </div>
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">Created</p>
          <p className="text-xl font-semibold font-mono text-success mt-1">
            {data.summary.creates}
          </p>
        </div>
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">Updated</p>
          <p className="text-xl font-semibold font-mono text-primary mt-1">
            {data.summary.updates}
          </p>
        </div>
        <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4">
          <p className="text-xs text-text-secondary">Cancellations / Reversals</p>
          <p className="text-xl font-semibold font-mono text-amber-400 mt-1">
            {data.summary.cancellations}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-surface border border-border rounded-[var(--radius-card)] p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <div className="md:col-span-2 relative">
            <Input
              placeholder="Search user, module, record ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            value={action}
            onChange={(e) => setAction(e.target.value as AuditAction | "ALL")}
            className="rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="ALL">All Actions</option>
            <option value="CREATE">CREATE</option>
            <option value="UPDATE">UPDATE</option>
            <option value="CANCEL">CANCEL</option>
            <option value="DELETE">DELETE</option>
            <option value="LOGIN">LOGIN</option>
            <option value="LOGOUT">LOGOUT</option>
            <option value="EXPORT">EXPORT</option>
          </select>

          <select
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className="rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="ALL">All Modules</option>
            {data.entityTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="rounded-[var(--radius-button)] border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="ALL">All Users</option>
            {data.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.email})
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <Button
              type="button"
              onClick={() => runQuery(1)}
              disabled={loading}
              className="flex-1 gap-1"
            >
              <Search size={14} /> {loading ? "Loading…" : "Filter"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={resetFilters}
              disabled={loading}
            >
              Reset
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-text-secondary">Date Range:</span>
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-40 h-8 text-xs"
            />
            <span className="text-text-secondary">to</span>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-40 h-8 text-xs"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={exportCsv}
            disabled={data.logs.length === 0}
            className="gap-1.5 text-xs h-8"
          >
            <Download size={13} /> Export CSV
          </Button>
        </div>
      </div>

      {/* Audit Table */}
      <div className="bg-surface border border-border rounded-[var(--radius-card)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-text-secondary">
              <tr>
                <th className="p-3 w-8"></th>
                <th className="p-3">Date & Time</th>
                <th className="p-3">User</th>
                <th className="p-3">Action</th>
                <th className="p-3">Module</th>
                <th className="p-3">Record ID</th>
                <th className="p-3">IP</th>
              </tr>
            </thead>
            <tbody>
              {data.logs.map((log: LogRow) => {
                const isOpen = expandedId === log.id;
                const hasPayload =
                  log.previousValue !== null || log.newValue !== null;

                return (
                  <tr
                    key={log.id}
                    className="border-b border-border/40 last:border-0 align-top"
                  >
                    <td className="p-3">
                      {hasPayload && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId(isOpen ? null : log.id)
                          }
                          className="text-text-muted hover:text-text"
                          aria-label="Toggle payload diff"
                        >
                          {isOpen ? (
                            <ChevronDown size={15} />
                          ) : (
                            <ChevronRight size={15} />
                          )}
                        </button>
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap font-mono text-xs">
                      {new Date(log.createdAt).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="p-3">
                      <div className="font-medium text-xs">{log.userName}</div>
                      <div className="text-[11px] text-text-secondary">
                        {log.userEmail}
                      </div>
                    </td>
                    <td className="p-3">
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded font-medium ${ACTION_BADGE[log.action]}`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="p-3 font-medium text-xs">
                      {log.entityType}
                    </td>
                    <td className="p-3 font-mono text-xs break-all max-w-[220px]">
                      {log.entityId}
                      {isOpen && (
                        <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-3 text-[11px]">
                          <div className="rounded border border-border bg-background p-2.5 overflow-x-auto">
                            <p className="font-semibold text-text-secondary mb-1">
                              Previous Value
                            </p>
                            <pre className="whitespace-pre-wrap break-words">
                              {formatJson(log.previousValue)}
                            </pre>
                          </div>
                          <div className="rounded border border-border bg-background p-2.5 overflow-x-auto">
                            <p className="font-semibold text-text-secondary mb-1">
                              New Value
                            </p>
                            <pre className="whitespace-pre-wrap break-words">
                              {formatJson(log.newValue)}
                            </pre>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="p-3 font-mono text-xs text-text-muted">
                      {log.ipAddress ?? "—"}
                    </td>
                  </tr>
                );
              })}

              {data.logs.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="p-6 text-center text-text-secondary"
                  >
                    No activity log entries match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="p-4 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
          <span>
            Showing page <strong className="text-text">{data.page}</strong> of{" "}
            <strong className="text-text">{data.totalPages}</strong> (
            {data.totalCount} records)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={loading || data.page <= 1}
              onClick={() => runQuery(data.page - 1)}
              className="h-8 text-xs"
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={loading || data.page >= data.totalPages}
              onClick={() => runQuery(data.page + 1)}
              className="h-8 text-xs"
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}