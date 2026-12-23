import { getAuditLogs } from "@/features/audit-log/actions";
import { AuditLogClient } from "@/features/audit-log/audit-log-client";

export const dynamic = "force-dynamic";

export default async function AuditLogPage() {
  const initialData = await getAuditLogs({ page: 1, pageSize: 50 });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-primary">Activity Logs</h1>
        <p className="text-sm text-text-secondary">
          Immutable audit trail of donations, expenses, journal entries, reconciliations, and user changes.
        </p>
      </div>

      <AuditLogClient initialData={initialData} />
    </div>
  );
}