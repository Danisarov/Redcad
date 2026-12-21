import React, {useEffect, useState} from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Check,
  Copy,
  Eye,
  Pencil,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {useAuth} from '../contexts/AuthContext';
import {BOOTSTRAP_ADMIN_EMAILS, db} from '../lib/firebase';
import {
  ROLE_BADGE_CLASSES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type AccessGrant,
  type UserRole,
} from '../types/roles';

export const UsersView: React.FC = () => {
  const {user, isAdmin, recordAuditEvent} = useAuth();
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('editor');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; msg: string} | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    setLoading(true);
    const unsub = onSnapshot(
      collection(db, 'access_grants'),
      (snap) => {
        const list: AccessGrant[] = snap.docs
          .map((d) => d.data() as AccessGrant)
          .sort((a, b) => a.email.localeCompare(b.email));
        setGrants(list);
        setLoading(false);
      },
      (err) => {
        console.warn('Error cargando usuarios autorizados:', err);
        setLoading(false);
      }
    );
    return unsub;
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="flex-1 bg-black flex items-center justify-center p-6 text-neutral-400 text-sm">
        Solo la administradora puede gestionar accesos y roles de usuario.
      </div>
    );
  }

  const showFeedback = (type: 'ok' | 'err', msg: string) => {
    setFeedback({type, msg});
    window.setTimeout(() => setFeedback(null), 3500);
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      showFeedback('err', 'No se pudo copiar el enlace.');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const normEmail = email.trim().toLowerCase();
    const emailRe = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
    if (!emailRe.test(normEmail)) {
      showFeedback('err', 'Ingresa un correo electrónico válido.');
      return;
    }
    if (BOOTSTRAP_ADMIN_EMAILS.includes(normEmail)) {
      showFeedback('err', 'Este correo ya es Administrador principal.');
      return;
    }
    setSaving(true);
    try {
      const ref = doc(db, 'access_grants', normEmail);
      await setDoc(ref, {
        email: normEmail,
        displayName: (displayName.trim() || normEmail.split('@')[0]).slice(0, 120),
        role,
        addedByEmail: user?.email ?? 'danielaroavega@gmail.com',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditEvent({
        action: 'plan_update',
        summary: `Otorgó acceso "${ROLE_LABELS[role]}" a ${normEmail}`,
      });
      setEmail('');
      setDisplayName('');
      showFeedback('ok', `Acceso otorgado a ${normEmail} como ${ROLE_LABELS[role]}.`);
    } catch (err) {
      console.error(err);
      showFeedback('err', 'No se pudo guardar el acceso. Verifica tu conexión.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangeRole = async (grant: AccessGrant, nextRole: UserRole) => {
    if (grant.role === nextRole) return;
    try {
      await updateDoc(doc(db, 'access_grants', grant.email), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      await recordAuditEvent({
        action: 'plan_update',
        summary: `Cambió rol de ${grant.email} a ${ROLE_LABELS[nextRole]}`,
      });
      showFeedback('ok', `Rol de ${grant.email} actualizado a ${ROLE_LABELS[nextRole]}.`);
    } catch (err) {
      console.error(err);
      showFeedback('err', 'Error al actualizar el rol.');
    }
  };

  const handleRevoke = async (grant: AccessGrant) => {
    try {
      await deleteDoc(doc(db, 'access_grants', grant.email));
      await recordAuditEvent({
        action: 'plan_delete',
        summary: `Revocó acceso a ${grant.email}`,
      });
      showFeedback('ok', `Se revocó el acceso de ${grant.email}.`);
    } catch (err) {
      console.error(err);
      showFeedback('err', 'No se pudo revocar el acceso.');
    }
  };

  return (
    <div className="flex-1 bg-black overflow-y-auto">
      <div className="max-w-5xl mx-auto px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1d232d] pb-5">
          <div>
            <p className="text-xs text-neutral-400">
              Control de acceso por roles · Administradora: Daniela I. Roa Vega
            </p>
            <h1 className="text-2xl font-semibold text-neutral-100 mt-1 flex items-center gap-2.5">
              <Users className="w-5 h-5 text-sky-400" />
              Compartir y gestionar usuarios
            </h1>
          </div>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0e1520] hover:bg-[#172336] text-sky-300 border border-sky-400/40 rounded cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedLink ? 'Enlace copiado' : 'Copiar enlace para compartir'}
          </button>
        </div>

        {/* Role explanation cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(['admin', 'editor', 'viewer'] as UserRole[]).map((r) => (
            <div
              key={r}
              className="p-3.5 rounded-md bg-[#090d14] border border-[#1d2635] space-y-1.5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-100">
                {r === 'admin' && <ShieldCheck className="w-4 h-4 text-sky-400" />}
                {r === 'editor' && <Pencil className="w-4 h-4 text-emerald-400" />}
                {r === 'viewer' && <Eye className="w-4 h-4 text-amber-400" />}
                {ROLE_LABELS[r]}
              </div>
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                {ROLE_DESCRIPTIONS[r]}
              </p>
            </div>
          ))}
        </div>

        {/* Invite form */}
        <form
          onSubmit={handleInvite}
          className="p-4 rounded-md bg-[#090d14] border border-[#1d2635] space-y-3"
        >
          <div className="text-xs font-semibold text-neutral-100 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-sky-400" />
            Dar acceso a un nuevo usuario
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[11px] text-neutral-400 mb-1">
                Correo de Google
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nombre@gmail.com"
                className="w-full px-2.5 py-1.5 text-xs bg-black border border-[#242f40] rounded text-neutral-100 focus:border-sky-400 outline-none font-mono"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] text-neutral-400 mb-1">
                Nombre (opcional)
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ej: Juan Pérez"
                className="w-full px-2.5 py-1.5 text-xs bg-black border border-[#242f40] rounded text-neutral-100 focus:border-sky-400 outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-neutral-400 mb-1">Rol</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-2 py-1.5 text-xs bg-black border border-[#242f40] rounded text-neutral-100 focus:border-sky-400 outline-none"
              >
                <option value="viewer">Lector / Visor</option>
                <option value="editor">Editor</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="w-full py-1.5 px-3 text-xs font-semibold bg-sky-400 hover:bg-sky-300 text-neutral-950 rounded disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Guardando...' : 'Agregar'}
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`text-xs px-3 py-1.5 rounded border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/40 text-red-300'
              }`}
            >
              {feedback.msg}
            </div>
          )}
        </form>

        {/* Users table */}
        <div className="overflow-x-auto border border-[#1d232d] rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0b0f16] border-b border-[#1d232d] text-neutral-400">
                <th className="py-2.5 px-3 font-medium">Usuario</th>
                <th className="py-2.5 px-3 font-medium">Correo</th>
                <th className="py-2.5 px-3 font-medium">Rol asignado</th>
                <th className="py-2.5 px-3 font-medium">Otorgado por</th>
                <th className="py-2.5 px-3 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {/* Bootstrap principal admins */}
              {BOOTSTRAP_ADMIN_EMAILS.map((admEmail, idx) => (
                <tr key={admEmail} className="border-b border-[#151b24] bg-[#0a0f18]">
                  <td className="py-2.5 px-3 font-medium text-neutral-100">
                    {idx === 0 ? 'Daniela I. Roa Vega (Creadora)' : 'Cuenta principal'}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-sky-300">{admEmail}</td>
                  <td className="py-2.5 px-3">
                    <span className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium ${ROLE_BADGE_CLASSES.admin}`}>
                      Administrador (Principal)
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-neutral-500">Propietaria</td>
                  <td className="py-2.5 px-3 text-right text-[11px] text-neutral-500">
                    Fijo
                  </td>
                </tr>
              ))}

              {loading && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-neutral-500">
                    Cargando usuarios invitados...
                  </td>
                </tr>
              )}

              {!loading &&
                grants.map((g) => (
                  <tr key={g.email} className="border-b border-[#151b24] hover:bg-[#0d121a]">
                    <td className="py-2.5 px-3 font-medium text-neutral-100">
                      {g.displayName || g.email.split('@')[0]}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-neutral-300">{g.email}</td>
                    <td className="py-2.5 px-3">
                      <select
                        value={g.role}
                        onChange={(e) => handleChangeRole(g, e.target.value as UserRole)}
                        className="px-2 py-1 text-[11px] bg-black border border-[#242f40] rounded text-neutral-100 outline-none focus:border-sky-400 cursor-pointer"
                      >
                        <option value="viewer">Lector / Visor</option>
                        <option value="editor">Editor</option>
                        <option value="admin">Administrador</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-400">
                      {g.addedByEmail}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleRevoke(g)}
                        title="Quitar acceso"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-red-400 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Quitar
                      </button>
                    </td>
                  </tr>
                ))}

              {!loading && grants.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-neutral-500">
                    Aún no has agregado usuarios adicionales. Usa el formulario superior para compartir la app como Editor o Lector.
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
