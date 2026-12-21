import React, {useEffect, useMemo, useState} from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {Download, History, Search} from 'lucide-react';
import {useAuth, type AuditAction} from '../contexts/AuthContext';
import {
  ALLOWED_WORK_DOMAIN,
  OperationType,
  db,
  handleFirestoreError,
} from '../lib/firebase';

export interface AuditLogEntry {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  action: AuditAction;
  planId?: string;
  planName?: string;
  summary: string;
  details?: string;
  createdAt?: Timestamp | null;
}

const ACTION_LABELS: Record<AuditAction, string> = {
  login: 'Ingreso',
  logout: 'Salida',
  plan_create: 'Plano creado',
  plan_update: 'Plano editado',
  plan_delete: 'Plano eliminado',
  plan_import: 'Respaldo importado',
  body_edit: 'Cuerpo editado',
  cad_edit: 'Trazo CAD',
  pdf_export: 'PDF exportado',
};

const ACTION_COLORS: Record<AuditAction, string> = {
  login: 'text-emerald-400',
  logout: 'text-neutral-400',
  plan_create: 'text-sky-400',
  plan_update: 'text-sky-300',
  plan_delete: 'text-red-400',
  plan_import: 'text-indigo-300',
  body_edit: 'text-amber-300',
  cad_edit: 'text-cyan-300',
  pdf_export: 'text-lime-300',
};

type LogFilter = 'todos' | 'ingresos' | 'ediciones' | 'planos' | 'pdf';

export const HistoryView: React.FC = () => {
  const {user, authReady} = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<LogFilter>('todos');
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !user) return;
    setLoading(true);
    setErrorMsg(null);
    const path = 'audit_logs';
    const q = query(
      collection(db, path),
      where('companyDomain', '==', ALLOWED_WORK_DOMAIN),
      limit(200)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: AuditLogEntry[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AuditLogEntry, 'id'>),
          }))
          .sort((a, b) => {
            const ta = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
            const tb = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
            return tb - ta;
          });
        setLogs(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        setErrorMsg(
          'No se pudo cargar el historial en este momento (verifica conexión o índices de Firestore).'
        );
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // surfaced in console
        }
      }
    );

    return unsub;
  }, [authReady, user]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (filter === 'ingresos' && entry.action !== 'login' && entry.action !== 'logout')
        return false;
      if (filter === 'ediciones' && entry.action !== 'body_edit' && entry.action !== 'cad_edit')
        return false;
      if (
        filter === 'planos' &&
        !['plan_create', 'plan_update', 'plan_delete', 'plan_import'].includes(entry.action)
      )
        return false;
      if (filter === 'pdf' && entry.action !== 'pdf_export') return false;
      if (!q) return true;
      return (
        entry.userName.toLowerCase().includes(q) ||
        entry.userEmail.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        (entry.planName ?? '').toLowerCase().includes(q)
      );
    });
  }, [logs, filter, search]);

  const uniqueUsers = useMemo(() => {
    const set = new Set(logs.map((l) => l.userEmail));
    return set.size;
  }, [logs]);

  const totalLogins = useMemo(
    () => logs.filter((l) => l.action === 'login').length,
    [logs]
  );

  const totalEdits = useMemo(
    () =>
      logs.filter((l) =>
        ['body_edit', 'cad_edit', 'plan_update', 'plan_create', 'plan_import'].includes(
          l.action
        )
      ).length,
    [logs]
  );

  const formatDate = (ts?: Timestamp | null) => {
    if (!ts || typeof ts.toDate !== 'function') return 'Pendiente...';
    return ts.toDate().toLocaleString('es-CL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const handleExportCsv = () => {
    const header = ['Fecha y Hora', 'Usuario', 'Correo', 'Accion', 'Plano', 'Detalle'];
    const rows = filtered.map((l) => [
      `"${formatDate(l.createdAt)}"`,
      `"${l.userName.replace(/"/g, '""')}"`,
      l.userEmail,
      ACTION_LABELS[l.action],
      `"${(l.planName ?? '').replace(/"/g, '""')}"`,
      `"${l.summary.replace(/"/g, '""')}"`,
    ]);
    const csv = '\uFEFF' + [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HISTORIAL_ALIMAR_REDCAD.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 bg-black overflow-y-auto">
      <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1d232d] pb-5">
          <div>
            <p className="text-xs text-neutral-400">
              Registro inmutable · Cuentas @{ALLOWED_WORK_DOMAIN}
            </p>
            <h1 className="text-2xl font-semibold text-neutral-100 mt-1 flex items-center gap-2.5">
              <History className="w-5 h-5 text-sky-400" />
              Historial de ingresos y modificaciones
            </h1>
          </div>
          <button
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-200 bg-[#0d121a] hover:bg-[#17202e] border border-[#242f40] rounded disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
        </div>

        {/* Summary metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pb-5 border-b border-[#1d232d]">
          <div>
            <div className="text-xs text-neutral-400">Usuarios registrados</div>
            <div className="text-2xl font-mono font-semibold text-neutral-100 tabular-nums mt-0.5">
              {uniqueUsers}
            </div>
          </div>
          <div>
            <div className="text-xs text-neutral-400">Ingresos totales</div>
            <div className="text-2xl font-mono font-semibold text-emerald-400 tabular-nums mt-0.5">
              {totalLogins}
            </div>
          </div>
          <div>
            <div className="text-xs text-neutral-400">Modificaciones</div>
            <div className="text-2xl font-mono font-semibold text-sky-300 tabular-nums mt-0.5">
              {totalEdits}
            </div>
          </div>
          <div>
            <div className="text-xs text-neutral-400">Eventos mostrados</div>
            <div className="text-2xl font-mono font-semibold text-neutral-200 tabular-nums mt-0.5">
              {filtered.length}
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-[#0b0f16] border border-[#1d232d] p-0.5 rounded-md">
            {(
              [
                {id: 'todos', label: 'Todos'},
                {id: 'ingresos', label: 'Ingresos'},
                {id: 'ediciones', label: 'Ediciones'},
                {id: 'planos', label: 'Planos'},
                {id: 'pdf', label: 'PDF'},
              ] as Array<{id: LogFilter; label: string}>
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setFilter(item.id)}
                className={`px-2.5 py-1 text-xs rounded whitespace-nowrap cursor-pointer ${
                  filter === item.id
                    ? 'bg-[#1b2432] text-sky-300'
                    : 'text-neutral-400 hover:text-neutral-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar usuario o acción..."
              className="pl-8 pr-3 py-1.5 text-xs bg-[#0b0f16] border border-[#1d232d] rounded-md text-neutral-100 focus:border-sky-400 outline-none w-60"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs">
            {errorMsg}
          </div>
        )}

        {/* Log table */}
        <div className="overflow-x-auto border border-[#1d232d] rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0b0f16] border-b border-[#1d232d] text-neutral-400">
                <th className="py-2.5 px-3 font-medium">Fecha y hora</th>
                <th className="py-2.5 px-3 font-medium">Usuario</th>
                <th className="py-2.5 px-3 font-medium">Acción</th>
                <th className="py-2.5 px-3 font-medium">Plano</th>
                <th className="py-2.5 px-3 font-medium">Descripción</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-neutral-500">
                    Cargando historial en tiempo real...
                  </td>
                </tr>
              )}
              {!loading &&
                filtered.map((entry) => (
                  <tr
                    key={entry.id}
                    className="border-b border-[#151b24] hover:bg-[#0d121a] transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-400 whitespace-nowrap">
                      {formatDate(entry.createdAt)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="text-neutral-100 font-medium">{entry.userName}</div>
                      <div className="text-[11px] font-mono text-neutral-500">
                        {entry.userEmail}
                      </div>
                    </td>
                    <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${ACTION_COLORS[entry.action]}`}>
                      {ACTION_LABELS[entry.action]}
                    </td>
                    <td className="py-2.5 px-3 text-neutral-300 max-w-[180px] truncate">
                      {entry.planName || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-neutral-300">
                      <div>{entry.summary}</div>
                      {entry.details && (
                        <div className="text-[11px] text-neutral-500 mt-0.5">{entry.details}</div>
                      )}
                    </td>
                  </tr>
                ))}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-neutral-500">
                    No hay eventos registrados para este filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
