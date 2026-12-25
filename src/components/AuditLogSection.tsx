import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  History,
  Search,
  X,
} from 'lucide-react';
import {
  AuditLogEntry,
  formatMalayDateTime,
  getLocalDateKey,
  MAX_AUDIT_RECORDS,
  subscribeToAuditLogs,
} from '../lib/auditLog';

type SortField = 'email' | 'action' | 'createdAtMs';
type SortDirection = 'asc' | 'desc';
type PageLimitOption = 20 | 40 | 60 | 80 | 100 | 'all';

const LIMIT_OPTIONS: Array<{ value: PageLimitOption; label: string }> = [
  { value: 20, label: '20 rekod' },
  { value: 40, label: '40 rekod' },
  { value: 60, label: '60 rekod' },
  { value: 80, label: '80 rekod' },
  { value: 100, label: '100 rekod' },
  { value: 'all', label: 'Semua (maks. 200)' },
];

export function AuditLogSection() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [emailFilter, setEmailFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [displayLimit, setDisplayLimit] = useState<PageLimitOption>(20);
  const [sortField, setSortField] = useState<SortField>('createdAtMs');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  useEffect(() => {
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        setErrorMessage(
          'Tidak dapat menyambung ke pangkalan data Firestore. Pastikan Cloud Firestore telah diaktifkan dalam projek Firebase anda dan peraturan akses (Firestore Rules) telah ditetapkan.'
        );
        setIsLoading(false);
      }
    }, 8000);

    const unsubscribe = subscribeToAuditLogs(
      (entries) => {
        settled = true;
        window.clearTimeout(timeoutId);
        setLogs(entries);
        setErrorMessage(null);
        setIsLoading(false);
      },
      (message) => {
        settled = true;
        window.clearTimeout(timeoutId);
        setErrorMessage(message);
        setIsLoading(false);
      }
    );

    return () => {
      window.clearTimeout(timeoutId);
      unsubscribe();
    };
  }, []);

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'createdAtMs' ? 'desc' : 'asc');
    }
  }

  function renderSortIcon(field: SortField) {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />;
    }
    if (sortDirection === 'asc') {
      return <ArrowUp className="w-3.5 h-3.5 text-[#0F294A] shrink-0" aria-hidden="true" />;
    }
    return <ArrowDown className="w-3.5 h-3.5 text-[#0F294A] shrink-0" aria-hidden="true" />;
  }

  const hasActiveFilters = emailFilter.trim().length > 0 || dateFilter.length > 0;

  const filteredAndSortedLogs = useMemo(() => {
    const normalizedEmail = emailFilter.trim().toLowerCase();

    const filtered = logs.filter((entry) => {
      if (normalizedEmail && !entry.email.toLowerCase().includes(normalizedEmail)) {
        return false;
      }
      if (dateFilter && getLocalDateKey(entry.createdAtMs) !== dateFilter) {
        return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let comparison = 0;
      if (sortField === 'createdAtMs') {
        comparison = a.createdAtMs - b.createdAtMs;
      } else if (sortField === 'email') {
        comparison = a.email.localeCompare(b.email, 'ms', { sensitivity: 'base' });
      } else {
        comparison = a.action.localeCompare(b.action, 'ms', { sensitivity: 'base' });
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return sorted;
  }, [logs, emailFilter, dateFilter, sortField, sortDirection]);

  const visibleLogs = useMemo(() => {
    if (displayLimit === 'all') {
      return filteredAndSortedLogs.slice(0, MAX_AUDIT_RECORDS);
    }
    return filteredAndSortedLogs.slice(0, displayLimit);
  }, [filteredAndSortedLogs, displayLimit]);

  return (
    <section
      aria-labelledby="audit-log-heading"
      className="mt-10 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden"
    >
      <div className="p-6 sm:p-7 border-b border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-slate-100 text-[#0F294A] shrink-0">
              <History className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="audit-log-heading"
                className="text-lg sm:text-xl font-bold text-slate-900 leading-snug"
              >
                Rekod Log Audit Capaian dan Penggunaan
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Paparan khas Admin · PPMIK: Portal Pengurusan Modal Insan dan Kepakaran · PMPIAB: Portal Maklumat Program IAB
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500 tabular-nums lg:text-right shrink-0">
            Had simpanan maksimum: {MAX_AUDIT_RECORDS} rekod terkini
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-5">
            <label
              htmlFor="audit-email-filter"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Tapis mengikut e-mel
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="audit-email-filter"
                type="text"
                value={emailFilter}
                onChange={(e) => setEmailFilter(e.target.value)}
                placeholder="Cari e-mel pengguna..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15 transition-colors"
              />
              {emailFilter && (
                <button
                  type="button"
                  onClick={() => setEmailFilter('')}
                  aria-label="Kosongkan carian e-mel"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-xs cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="audit-date-filter"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Tapis mengikut tarikh
            </label>
            <div className="relative">
              <Calendar
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="audit-date-filter"
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15 transition-colors tabular-nums"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="audit-display-limit"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Bilangan paparan
            </label>
            <select
              id="audit-display-limit"
              value={String(displayLimit)}
              onChange={(e) => {
                const val = e.target.value;
                setDisplayLimit(val === 'all' ? 'all' : (Number(val) as PageLimitOption));
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-[#0F294A] focus:ring-2 focus:ring-[#0F294A]/15 transition-colors cursor-pointer"
            >
              {LIMIT_OPTIONS.map((opt) => (
                <option key={String(opt.value)} value={String(opt.value)}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 flex items-center lg:justify-end">
            <button
              type="button"
              onClick={() => {
                setEmailFilter('');
                setDateFilter('');
              }}
              disabled={!hasActiveFilters}
              className="w-full lg:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F294A] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Set Semula</span>
            </button>
          </div>
        </div>
      </div>

      {errorMessage ? (
        <div className="p-6">
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th scope="col" className="py-3 pl-6 pr-3 w-14 tabular-nums">
                  Bil.
                </th>
                <th
                  scope="col"
                  aria-sort={
                    sortField === 'email'
                      ? sortDirection === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="py-3 px-4"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('email')}
                    className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F294A] rounded-xs whitespace-nowrap cursor-pointer"
                  >
                    <span>E-mel Pengguna</span>
                    {renderSortIcon('email')}
                  </button>
                </th>
                <th
                  scope="col"
                  aria-sort={
                    sortField === 'action'
                      ? sortDirection === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="py-3 px-4"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('action')}
                    className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F294A] rounded-xs whitespace-nowrap cursor-pointer"
                  >
                    <span>Aktiviti</span>
                    {renderSortIcon('action')}
                  </button>
                </th>
                <th
                  scope="col"
                  aria-sort={
                    sortField === 'createdAtMs'
                      ? sortDirection === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="py-3 pl-4 pr-6 text-right"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('createdAtMs')}
                    className="inline-flex items-center justify-end gap-1.5 font-semibold text-slate-700 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F294A] rounded-xs whitespace-nowrap cursor-pointer"
                  >
                    <span>Tarikh &amp; Masa</span>
                    {renderSortIcon('createdAtMs')}
                  </button>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={index}>
                    <td className="py-3 pl-6 pr-3">
                      <div className="h-4 w-6 rounded bg-slate-200 animate-pulse" />
                    </td>
                    <td className="py-3 px-4">
                      <div className="h-4 w-48 rounded bg-slate-200 animate-pulse" />
                    </td>
                    <td className="py-3 px-4">
                      <div className="h-4 w-40 rounded bg-slate-200 animate-pulse" />
                    </td>
                    <td className="py-3 pl-4 pr-6">
                      <div className="h-4 w-32 rounded bg-slate-200 animate-pulse ml-auto" />
                    </td>
                  </tr>
                ))
              ) : visibleLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 px-6 text-center text-sm text-slate-500">
                    {hasActiveFilters
                      ? 'Tiada rekod log audit sepadan dengan tapisan tarikh atau e-mel yang dipilih.'
                      : 'Belum ada rekod log audit capaian dan penggunaan yang direkodkan.'}
                  </td>
                </tr>
              ) : (
                visibleLogs.map((entry, index) => (
                  <tr key={entry.id} className="hover:bg-slate-50/90 transition-colors">
                    <td className="py-3 pl-6 pr-3 text-slate-500 tabular-nums">
                      {index + 1}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 break-all">
                      {entry.email}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {entry.action}
                    </td>
                    <td className="py-3 pl-4 pr-6 text-right text-slate-600 tabular-nums whitespace-nowrap">
                      {formatMalayDateTime(entry.createdAtMs)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500 tabular-nums">
        <span>
          Memaparkan {visibleLogs.length} daripada {filteredAndSortedLogs.length} rekod
          {hasActiveFilters ? ` (jumlah keseluruhan tersimpan: ${logs.length})` : ''}
        </span>
        <span>Maksimum {MAX_AUDIT_RECORDS} rekod terkini disimpan</span>
      </div>
    </section>
  );
}
