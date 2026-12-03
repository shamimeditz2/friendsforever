import React, { useMemo, useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { formatDhakaDateTime } from '../../lib/formatters';

export const AuditLogsViewer: React.FC = () => {
  const { auditLogs } = useData();
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');

  const modules = useMemo(() => {
    const s = new Set<string>();
    auditLogs.forEach((l) => s.add(l.module));
    return Array.from(s);
  }, [auditLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs
      .filter((l) => {
        if (moduleFilter !== 'all' && l.module !== moduleFilter) return false;
        if (!q) return true;
        return (
          l.action.toLowerCase().includes(q) ||
          l.userName.toLowerCase().includes(q) ||
          l.recordId.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ta = formatDhakaDateTime(b.timestamp);
        const tb = formatDhakaDateTime(a.timestamp);
        return ta.localeCompare(tb);
      });
  }, [auditLogs, search, moduleFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172D25]">
            Immutable Audit History · অডিট লগ
          </h1>
          <p className="text-xs text-[#172D25]/65 mt-0.5">
            Append-only audit records enforced by Firestore security rules. Cannot be modified or deleted.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#075B43]">
          <ShieldCheck className="w-4 h-4" />
          Append-Only Enforced
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#075B43]/12 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#172D25]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by actor, action, or record ID..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#075B43]/20 text-sm"
          />
        </div>
        <select
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
        >
          <option value="all">All Modules</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F3F7F4] text-[#172D25]/70">
              <tr>
                <th className="text-left px-4 py-3">Timestamp (Dhaka)</th>
                <th className="text-left px-4 py-3">Actor & Role</th>
                <th className="text-left px-4 py-3">Action</th>
                <th className="text-left px-4 py-3">Module / Record</th>
                <th className="text-left px-4 py-3">Changes / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#075B43]/10">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#172D25]/60">
                    No audit records found.
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.logId} className="align-top hover:bg-[#F3F7F4]/40">
                    <td className="px-4 py-3 whitespace-nowrap text-[#172D25]/70">
                      {formatDhakaDateTime(log.timestamp)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#172D25]">{log.userName}</p>
                      <p className="text-[11px] text-[#075B43] uppercase">{log.role}</p>
                    </td>
                    <td className="px-4 py-3 font-mono-num font-bold text-[#075B43]">
                      {log.action}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{log.module}</p>
                      <p className="font-mono-num text-[11px] text-[#172D25]/60">{log.recordId}</p>
                    </td>
                    <td className="px-4 py-3 max-w-md break-words space-y-1">
                      {log.reason && <p className="font-semibold text-[#172D25]">Reason: {log.reason}</p>}
                      {log.previousData && (
                        <p className="text-[11px] text-[#172D25]/60">Prev: {log.previousData}</p>
                      )}
                      {log.newData && (
                        <p className="text-[11px] text-[#075B43]">New: {log.newData}</p>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
