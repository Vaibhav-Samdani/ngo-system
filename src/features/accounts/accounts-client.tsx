"use client";

import { useMemo, useState, useTransition } from "react";
import {
  createAccountCategory,
  createLedgerAccount,
  deleteLedgerAccount,
  updateLedgerAccount,
} from "./actions";

type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE";

interface CategoryRow {
  id: string;
  name: string;
  type: AccountType;
}

interface AccountRow {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  categoryId: string;
  categoryName: string;
  isSystem: boolean;
  isActive: boolean;
  journalLineCount: number;
  balance: string;
}

const TYPE_BADGE_STYLES: Record<AccountType, string> = {
  ASSET: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  LIABILITY: "bg-amber-50 text-amber-800 ring-amber-600/20",
  EQUITY: "bg-slate-100 text-slate-700 ring-slate-500/20",
  INCOME: "bg-teal-50 text-teal-800 ring-teal-600/20",
  EXPENSE: "bg-rose-50 text-rose-800 ring-rose-600/20",
};

function formatInr(raw: string): string {
  const num = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(num)) return raw;
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function AccountsClient({
  initialCategories,
  initialAccounts,
}: {
  initialCategories: CategoryRow[];
  initialAccounts: AccountRow[];
}) {
  const [categories, setCategories] = useState(initialCategories);
  const [accounts, setAccounts] = useState(initialAccounts);
  const [typeFilter, setTypeFilter] = useState<AccountType | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [search, setSearch] = useState("");
  const [showForms, setShowForms] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // New Account form state
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("EXPENSE");
  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );
  const [categoryId, setCategoryId] = useState(
    initialCategories.find((c) => c.type === "EXPENSE")?.id ?? ""
  );

  // New Category form state
  const [catName, setCatName] = useState("");
  const [catType, setCatType] = useState<AccountType>("EXPENSE");

  const stats = useMemo(() => {
    const activeCount = accounts.filter((a) => a.isActive).length;
    const systemCount = accounts.filter((a) => a.isSystem).length;
    return { total: accounts.length, activeCount, systemCount };
  }, [accounts]);

  const visibleAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((a) => {
      const matchesType = typeFilter === "ALL" || a.type === typeFilter;
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" ? a.isActive : !a.isActive);
      const matchesQuery =
        !q ||
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.categoryName.toLowerCase().includes(q);
      return matchesType && matchesStatus && matchesQuery;
    });
  }, [accounts, typeFilter, statusFilter, search]);

  function clearFeedback() {
    setError(null);
    setNotice(null);
  }

  function handleTypeChange(nextType: AccountType) {
    setType(nextType);
    const firstMatch = categories.find((c) => c.type === nextType);
    setCategoryId(firstMatch?.id ?? "");
  }

  function onCreateAccount(e: React.FormEvent) {
    e.preventDefault();
    clearFeedback();
    startTransition(async () => {
      try {
        const created = await createLedgerAccount({ code, name, type, categoryId });
        const cat = categories.find((c) => c.id === created.categoryId);
        setAccounts((prev) => [
          ...prev,
          {
            id: created.id,
            code: created.code,
            name: created.name,
            type: created.type,
            categoryId: created.categoryId,
            categoryName: cat?.name ?? "",
            isSystem: created.isSystem,
            isActive: created.isActive,
            journalLineCount: 0,
            balance: "0.00",
          },
        ]);
        setCode("");
        setName("");
        setNotice(`Account ${created.code} added to Chart of Accounts.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to create account.");
      }
    });
  }

  function onCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    clearFeedback();
    startTransition(async () => {
      try {
        const created = await createCategoryActionWrapper(catName, catType);
        setCategories((prev) => [...prev, created]);
        if (catType === type) setCategoryId(created.id);
        setCatName("");
        setNotice(`Category "${created.name}" created.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to create category.");
      }
    });
  }

  function onToggleActive(row: AccountRow) {
    clearFeedback();
    startTransition(async () => {
      try {
        await updateLedgerAccount({
          id: row.id,
          name: row.name,
          categoryId: row.categoryId,
          isActive: !row.isActive,
        });
        setAccounts((prev) =>
          prev.map((a) => (a.id === row.id ? { ...a, isActive: !a.isActive } : a))
        );
        setNotice(
          `${row.name} marked as ${!row.isActive ? "Active" : "Inactive"}.`
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to update account.");
      }
    });
  }

  function onDelete(row: AccountRow) {
    clearFeedback();
    startTransition(async () => {
      try {
        await deleteLedgerAccount(row.id);
        setAccounts((prev) => prev.filter((a) => a.id !== row.id));
        setNotice(`Removed ${row.code} · ${row.name}.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete account.");
      }
    });
  }

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-gray-900">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Header & Summary Strip */}
        <header className="flex flex-col gap-4 border-b border-gray-200 pb-5 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-gray-950">
              Chart of Accounts
            </h1>
            <p className="max-w-2xl text-sm text-gray-600">
              Configure ledger heads, categories, and active status. Balances reflect
              posted double-entry lines only.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs">
              <span className="text-gray-500">Accounts</span>{" "}
              <span className="ml-1 font-semibold tabular-nums text-gray-900">
                {stats.total}
              </span>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs">
              <span className="text-gray-500">Active</span>{" "}
              <span className="ml-1 font-semibold tabular-nums text-emerald-700">
                {stats.activeCount}
              </span>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs">
              <span className="text-gray-500">System</span>{" "}
              <span className="ml-1 font-semibold tabular-nums text-gray-900">
                {stats.systemCount}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowForms((v) => !v)}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-800 transition hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#184E3A]/30"
            >
              {showForms ? "Hide creation forms" : "Show creation forms"}
            </button>
          </div>
        </header>

        {/* Feedback Banners */}
        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-xs font-medium underline underline-offset-2"
            >
              Dismiss
            </button>
          </div>
        )}

        {notice && !error && (
          <div
            role="status"
            className="flex items-start justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-medium underline underline-offset-2"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Creation Forms */}
        {showForms && (
          <section className="grid gap-5 lg:grid-cols-2">
            <form
              onSubmit={onCreateAccount}
              className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-gray-900">
                  Add ledger account
                </h2>
                <span className="text-xs text-gray-400">Normal balance auto-mapped</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-medium text-gray-700">
                  <span>Account code</span>
                  <input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="5010"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 focus:border-[#184E3A] focus:outline-none focus:ring-2 focus:ring-[#184E3A]/20"
                  />
                </label>

                <label className="space-y-1 text-xs font-medium text-gray-700">
                  <span>Account name</span>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Fodder & Silage"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#184E3A] focus:outline-none focus:ring-2 focus:ring-[#184E3A]/20"
                  />
                </label>

                <label className="space-y-1 text-xs font-medium text-gray-700">
                  <span>Account type</span>
                  <select
                    value={type}
                    onChange={(e) => handleTypeChange(e.target.value as AccountType)}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#184E3A] focus:outline-none focus:ring-2 focus:ring-[#184E3A]/20"
                  >
                    <option value="ASSET">Asset</option>
                    <option value="LIABILITY">Liability</option>
                    <option value="EQUITY">Equity</option>
                    <option value="INCOME">Income</option>
                    <option value="EXPENSE">Expense</option>
                  </select>
                </label>

                <label className="space-y-1 text-xs font-medium text-gray-700">
                  <span>Category</span>
                  <select
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#184E3A] focus:outline-none focus:ring-2 focus:ring-[#184E3A]/20"
                  >
                    {filteredCategories.length === 0 ? (
                      <option value="">Create a category for {type} first</option>
                    ) : (
                      filteredCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))
                    )}
                  </select>
                </label>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={isPending || !categoryId}
                  className="rounded-lg bg-[#184E3A] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#133E2E] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isPending ? "Saving..." : "Create account"}
                </button>
              </div>
            </form>

            <form
              onSubmit={onCreateCategory}
              className="flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-4"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-gray-900">
                    Add account category
                  </h2>
                  <span className="text-xs text-gray-400">Groups report lines</span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs font-medium text-gray-700">
                    <span>Category name</span>
                    <input
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="Field Grants"
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#184E3A] focus:outline-none focus:ring-2 focus:ring-[#184E3A]/20"
                    />
                  </label>

                  <label className="space-y-1 text-xs font-medium text-gray-700">
                    <span>Category type</span>
                    <select
                      value={catType}
                      onChange={(e) => setCatType(e.target.value as AccountType)}
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#184E3A] focus:outline-none focus:ring-2 focus:ring-[#184E3A]/20"
                    >
                      <option value="ASSET">Asset</option>
                      <option value="LIABILITY">Liability</option>
                      <option value="EQUITY">Equity</option>
                      <option value="INCOME">Income</option>
                      <option value="EXPENSE">Expense</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-900 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isPending ? "Saving..." : "Create category"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Filter & Search Toolbar */}
        <section className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", "ASSET", "INCOME", "EXPENSE", "LIABILITY", "EQUITY"] as const).map(
              (t) => {
                const active = typeFilter === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? "bg-[#184E3A] text-white"
                        : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                    }`}
                  >
                    {t === "ALL" ? "All" : t.charAt(0) + t.slice(1).toLowerCase()}
                  </button>
                );
              }
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")
              }
              aria-label="Filter by status"
              className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-800 focus:border-[#184E3A] focus:outline-none"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active only</option>
              <option value="INACTIVE">Inactive only</option>
            </select>

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, name, category..."
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 sm:w-60 focus:border-[#184E3A] focus:outline-none focus:ring-2 focus:ring-[#184E3A]/20"
            />
          </div>
        </section>

        {/* Accounts Table */}
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50/80 text-xs font-medium text-gray-500">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleAccounts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-12 text-center text-sm text-gray-500"
                    >
                      No accounts match these filters. Clear search or add a new account.
                    </td>
                  </tr>
                ) : (
                  visibleAccounts.map((row) => (
                    <tr
                      key={row.id}
                      className={`transition hover:bg-gray-50/70 ${
                        !row.isActive ? "bg-gray-50/50 text-gray-400" : ""
                      }`}
                    >
                      <td className="px-4 py-3 font-mono text-xs text-gray-700">
                        {row.code}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-gray-900">
                            {row.name}
                          </span>
                          {row.isSystem && (
                            <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-600">
                              System
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TYPE_BADGE_STYLES[row.type]}`}
                        >
                          {row.type.charAt(0) + row.type.slice(1).toLowerCase()}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{row.categoryName}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-gray-900">
                        ₹{formatInr(row.balance)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            row.isActive ? "text-emerald-700" : "text-gray-500"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              row.isActive ? "bg-emerald-600" : "bg-gray-400"
                            }`}
                          />
                          {row.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.isSystem ? (
                          <span className="text-xs text-gray-400">Locked</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => onToggleActive(row)}
                              className="rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
                            >
                              {row.isActive ? "Deactivate" : "Activate"}
                            </button>
                            {row.journalLineCount === 0 && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => onDelete(row)}
                                className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

async function createCategoryActionWrapper(name: string, type: AccountType) {
  return createAccountCategory({ name, type });
}