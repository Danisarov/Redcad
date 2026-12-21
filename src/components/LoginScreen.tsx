import React from 'react';
import {AlertCircle, DraftingCompass, Loader2, Lock, ShieldCheck} from 'lucide-react';
import {useAuth} from '../contexts/AuthContext';

export const LoginScreen: React.FC = () => {
  const {signInWithWorkGoogle, isSigningIn, authError} = useAuth();

  return (
    <div className="h-screen w-screen bg-black text-neutral-100 flex items-center justify-center p-6 relative overflow-hidden">
      {/* Subtle CAD drafting background grid */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-40">
        <defs>
          <pattern
            id="login-grid"
            width="48"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 48 0 L 0 0 0 48"
              fill="none"
              stroke="#141a24"
              strokeWidth="0.8"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#login-grid)" />
      </svg>

      <div className="relative z-10 w-full max-w-md bg-[#070a0f] border border-[#1f2835] rounded-lg p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-14 h-14 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center">
            <DraftingCompass className="w-8 h-8 text-sky-400" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white">
              RedCAD
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              Editor Técnico CAD · Planos y Ploteo Vectorial
            </p>
          </div>
        </div>

        <div className="border-t border-b border-[#1b222e] py-4 space-y-2.5 text-xs text-neutral-300">
          <div className="flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <span>
              Acceso controlado mediante cuentas de Google autorizadas con rol asignado (
              <strong className="text-sky-300">Administrador</strong>,{' '}
              <strong className="text-emerald-300">Editor</strong> o{' '}
              <strong className="text-amber-300">Lector</strong>).
            </span>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Cada ingreso, edición de planos, trazo CAD y exportación queda registrado en el historial de auditoría.
            </span>
          </div>
        </div>

        {authError && (
          <div className="flex items-start gap-2.5 p-3 rounded bg-red-500/10 border border-red-500/40 text-red-300 text-xs leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        <button
          onClick={signInWithWorkGoogle}
          disabled={isSigningIn}
          className="w-full py-2.5 px-4 rounded-md bg-white hover:bg-neutral-200 disabled:opacity-60 text-neutral-950 font-semibold text-xs flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
        >
          {isSigningIn ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
          )}
          {isSigningIn ? 'Verificando cuenta...' : 'Ingresar con cuenta de Google'}
        </button>

        <p className="text-[11px] text-center text-neutral-500">
          Creado por <span className="text-neutral-300 font-medium">Daniela I. Roa Vega</span>
        </p>
      </div>
    </div>
  );
};
