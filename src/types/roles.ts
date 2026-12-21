export type UserRole = 'admin' | 'editor' | 'viewer';

export interface AccessGrant {
  email: string; // lowercase email used as doc ID
  displayName: string;
  role: UserRole;
  addedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  editor: 'Editor',
  viewer: 'Lector / Visor',
};

export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Lector',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: 'Acceso total: crear, editar y borrar planos, gestionar usuarios y ver historial.',
  editor: 'Puede crear, editar, importar, exportar e imprimir planos y cuerpos.',
  viewer: 'Solo lectura: puede abrir, revisar, medir, exportar e imprimir planos sin modificarlos.',
};

export const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  admin: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  editor: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
  viewer: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
};
