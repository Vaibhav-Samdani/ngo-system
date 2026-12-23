"use server";

import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import type { AuditAction } from "@/generated/prisma/client";

export type AuditLogFilters = {
  search?: string;
  action?: AuditAction | "ALL";
  entityType?: string;
  userId?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
};

export async function getAuditLogs(filters: AuditLogFilters = {}) {
  await requirePermission("audit:read");

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, filters.pageSize ?? 50));
  const skip = (page - 1) * pageSize;

  const where: Record<string, unknown> = {};

  if (filters.action && filters.action !== "ALL") {
    where.action = filters.action;
  }

  if (filters.entityType && filters.entityType !== "ALL") {
    where.entityType = filters.entityType;
  }

  if (filters.userId && filters.userId !== "ALL") {
    where.userId = filters.userId;
  }

  if (filters.fromDate || filters.toDate) {
    const createdAt: Record<string, Date> = {};
    if (filters.fromDate) {
      createdAt.gte = new Date(`${filters.fromDate}T00:00:00.000Z`);
    }
    if (filters.toDate) {
      createdAt.lte = new Date(`${filters.toDate}T23:59:59.999Z`);
    }
    where.createdAt = createdAt;
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { entityType: { contains: q, mode: "insensitive" } },
      { entityId: { contains: q, mode: "insensitive" } },
      { ipAddress: { contains: q, mode: "insensitive" } },
      {
        user: {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
          ],
        },
      },
    ];
  }

  const [logs, totalCount, entityTypesRaw, users, actionCounts] =
    await Promise.all([
      db.activityLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
      db.activityLog.count({ where }),
      db.activityLog.findMany({
        distinct: ["entityType"],
        select: { entityType: true },
        orderBy: { entityType: "asc" },
      }),
      db.user.findMany({
        select: { id: true, name: true, email: true },
        orderBy: { name: "asc" },
      }),
      db.activityLog.groupBy({
        by: ["action"],
        _count: { action: true },
      }),
    ]);

  const countByAction = new Map(
    actionCounts.map((row) => [row.action, row._count.action])
  );

  return {
    logs: logs.map((l) => ({
      id: l.id,
      userId: l.userId,
      userName: l.user.name,
      userEmail: l.user.email,
      userRole: l.user.role,
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId,
      previousValue: l.previousValue,
      newValue: l.newValue,
      ipAddress: l.ipAddress,
      createdAt: l.createdAt.toISOString(),
    })),
    totalCount,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    entityTypes: entityTypesRaw.map((e) => e.entityType),
    users,
    summary: {
      totalAll: actionCounts.reduce((s, r) => s + r._count.action, 0),
      creates: countByAction.get("CREATE") ?? 0,
      updates: countByAction.get("UPDATE") ?? 0,
      cancellations: countByAction.get("CANCEL") ?? 0,
    },
  };
}