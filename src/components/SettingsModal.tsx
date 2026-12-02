import React, { useState } from "react";
import { User } from "firebase/auth";
import {
  X,
  LogIn,
  LogOut,
  Cloud,
  Crown,
  Palette,
  BookOpen,
  HelpCircle,
  ChevronDown,
  Loader2,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import {
  AppVibrantTheme,
  BookPaperTheme,
  PaywallReason,
} from "../types";
import { formatAuthError } from "../firebase";

interface SettingsModalProps {
  onClose: () => void;
  user: User | null;
  authLoading: boolean;
  isPro: boolean;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onVerifyAccess: () => Promise<boolean>;
  onOpenPaywall: (reason?: PaywallReason) => void;
  vibrantTheme: AppVibrantTheme;
  setVibrantTheme: (theme: AppVibrantTheme) => void;
  paperTheme: BookPaperTheme;
  setPaperTheme: (theme: BookPaperTheme) => void;
  fontSize: number;
  setFontSize: React.Dispatch<React.SetStateAction<number>>;
}

const FAQ_ITEMS = [
  {
    q: "¿Cómo activo el micrófono en mi celular o computadora?",
    a: "Pulsa 'Dictar Voz' y acepta el permiso de micrófono en tu navegador (Chrome, Safari o Edge). Funciona directamente desde la web en cualquier dispositivo sin descargar nada.",
  },
  {
    q: "¿Cómo exporto mi libro para Amazon KDP o Word?",
    a: "Pulsa el botón Exportar arriba a la derecha y elige 'eBook (.EPUB)' para subir directo a Amazon KDP/Apple Books, 'Microsoft Word (.DOCX)' para edición final, o PDF limpio listo para imprimir.",
  },
  {
    q: "¿Cambian mis palabras al acomodar el dictado?",
    a: "No. Garantizamos transcripción fiel a tus palabras (solo puntuación, ortografía y formato editorial), respetando tu voz exacta sin reescribirla.",
  },
  {
    q: "¿Cómo respaldo mis libros en la nube?",
    a: "Todos tus libros, capítulos, personajes y línea temporal se respaldan automáticamente en la nube vinculados a tu cuenta de Google.",
  },
  {
    q: "¿Es una suscripción o un pago único?",
    a: "Es un pago único de por vida ($19.99 USD en Promoción de Lanzamiento). No hay suscripciones ni cobros recurrentes.",
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  onClose,
  user,
  authLoading,
  isPro,
  onGoogleSignIn,
  onSignOut,
  onVerifyAccess,
  onOpenPaywall,
  vibrantTheme,
  setVibrantTheme,
  paperTheme,
  setPaperTheme,
  fontSize,
  setFontSize,
}) => {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [verifying, setVerifying] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleSignInClick = async () => {
    setAuthError(null);
    try {
      await onGoogleSignIn();
    } catch (err: unknown) {
      setAuthError(formatAuthError(err));
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    setVerifyMsg(null);
    try {
      const unlocked = await onVerifyAccess();
      if (unlocked) {
        setVerifyMsg("¡Licencia Vitalicia verificada y activada!");
      } else {
        setVerifyMsg(
          "Aún no detectamos el pago registrado para tu correo. Si acabas de pagar, espera unos segundos y vuelve a verificar."
        );
      }
    } catch (err: any) {
      setVerifyMsg(err?.message || "No se pudo verificar el acceso.");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-stone-900 border border-white/15 rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-5 shadow-2xl text-stone-100 my-6 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/1796196204734_f9bd39b3.jpg"
              alt="Logo Voz a Libro"
              className="w-11 h-11 rounded-2xl object-cover border border-amber-400/40 shadow-lg shrink-0"
            />
            <div>
              <h2 className="text-lg font-bold text-white">Ajustes del Estudio</h2>
              <p className="text-xs text-stone-400">
                Cuenta de Google, licencia vitalicia, apariencia y ayuda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl text-stone-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition"
            aria-label="Cerrar ajustes"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1. Cuenta & Respaldo en la Nube */}
        <section className="bg-stone-950/80 border border-white/10 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Cloud className="w-4 h-4 text-amber-400" />
              Cuenta y Respaldo en la Nube
            </span>
            {user && (
              <span className="text-[11px] text-emerald-300 flex items-center gap-1 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Conectado
              </span>
            )}
          </div>

          {user ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || "Usuario"}
                    className="w-10 h-10 rounded-full border border-white/20 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-300 font-bold flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || "U")[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    {user.displayName || "Autor conectado"}
                  </p>
                  <p className="text-xs text-stone-400 truncate">{user.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="px-3 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-xs font-semibold text-stone-200 flex items-center gap-1.5 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Salir</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-stone-300 leading-relaxed">
                Inicia sesión con Google para verificar tu Licencia Vitalicia y
                respaldar tus libros automáticamente en la nube.
              </p>
              <button
                type="button"
                onClick={handleSignInClick}
                disabled={authLoading}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-stone-100 text-stone-950 font-bold text-xs flex items-center justify-center gap-2 transition shadow-md disabled:opacity-50"
              >
                {authLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>Iniciar sesión con Google</span>
              </button>
              {authError && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 leading-relaxed select-text">
                  {authError}
                </p>
              )}
            </div>
          )}
        </section>

        {/* 2. Licencia Vitalicia */}
        <section className="bg-stone-950/80 border border-white/10 rounded-2xl p-4 space-y-3">
          {isPro && user ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Estado: Licencia Vitalicia Activa</span>
              </div>
              <p className="text-xs text-stone-300 pl-6 truncate">
                {user.email}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-400" />
                  Licencia de Acceso Total
                </span>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-amber-400/15 text-amber-300 border border-amber-400/30">
                  $19.99 USD · Pago único
                </span>
              </div>

              <p className="text-xs text-stone-300 leading-relaxed">
                Promoción de Lanzamiento: $19.99 USD — Pago único de por vida
                (sin suscripciones ni cobros recurrentes). Incluye transcripción
                fiel a tus palabras (solo puntuación, ortografía y formato
                editorial).
              </p>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPaywall("general");
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 hover:from-amber-300 hover:to-rose-400 text-stone-950 font-extrabold text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Crown className="w-4 h-4" />
                  <span>Obtener Acceso de por Vida — $19.99 USD</span>
                </button>

                {user && (
                  <button
                    type="button"
                    onClick={handleVerify}
                    disabled={verifying}
                    className="w-full py-2 px-4 rounded-xl bg-transparent hover:bg-white/5 text-stone-400 hover:text-stone-200 border border-white/10 text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                  >
                    {verifying ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Ya realicé mi pago, verificar acceso</span>
                  </button>
                )}
              </div>

              {verifyMsg && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                  {verifyMsg}
                </p>
              )}
            </>
          )}
        </section>

        {/* 3. Temas de Color, Papel y Tamaño de Letra */}
        <section className="bg-stone-950/80 border border-white/10 rounded-2xl p-4 space-y-4">
          <span className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
            <Palette className="w-4 h-4 text-cyan-400" />
            Apariencia del Estudio y Papel
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <span className="text-xs text-stone-300 font-medium block">
                Ambiente de la aplicación
              </span>
              <div className="flex items-center gap-2">
                {(
                  [
                    {
                      id: "sunset",
                      label: "Atardecer",
                      bg: "linear-gradient(135deg, #ff5e62, #ff9966)",
                    },
                    {
                      id: "fiesta",
                      label: "Fiesta",
                      bg: "linear-gradient(135deg, #f43f5e, #fbbf24)",
                    },
                    {
                      id: "ocean",
                      label: "Océano",
                      bg: "linear-gradient(135deg, #06b6d4, #10b981)",
                    },
                    {
                      id: "violet",
                      label: "Aurora",
                      bg: "linear-gradient(135deg, #8b5cf6, #ec4899)",
                    },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setVibrantTheme(t.id)}
                    title={t.label}
                    className={`w-9 h-9 rounded-full transition-transform ${
                      vibrantTheme === t.id
                        ? "ring-2 ring-white scale-110"
                        : "opacity-65 hover:opacity-100"
                    }`}
                    style={{ background: t.bg }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs text-stone-300 font-medium block">
                Papel de lectura
              </span>
              <div className="flex items-center gap-2">
                {(
                  [
                    { id: "classic", label: "Crema Dorada", color: "#fffdf2" },
                    { id: "peach", label: "Melocotón", color: "#fff5eb" },
                    { id: "mint", label: "Menta Fresca", color: "#f0fdf4" },
                    { id: "lavender", label: "Lavanda", color: "#faf5ff" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaperTheme(p.id)}
                    title={p.label}
                    className={`w-9 h-9 rounded-full border transition-transform ${
                      paperTheme === p.id
                        ? "ring-2 ring-amber-400 scale-110 border-amber-400"
                        : "border-white/25 opacity-75 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: p.color }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <span className="text-xs text-stone-300 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-amber-400" />
              Tamaño de letra al leer
            </span>
            <div className="flex items-center bg-stone-900 rounded-xl border border-white/10 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.max(14, s - 1))}
                className="px-3 py-1.5 text-stone-300 hover:text-white font-bold"
              >
                A-
              </button>
              <span className="text-amber-300 font-mono tabular-nums px-2">
                {fontSize}px
              </span>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.min(26, s + 1))}
                className="px-3 py-1.5 text-stone-300 hover:text-white font-bold"
              >
                A+
              </button>
            </div>
          </div>
        </section>

        {/* 4. Mini FAQ de Autoservicio */}
        <section className="space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-stone-300 flex items-center gap-1.5">
            <HelpCircle className="w-4 h-4 text-amber-400" />
            Ayuda Rápida (Preguntas Frecuentes)
          </span>

          <div className="space-y-1.5">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={idx}
                  className="bg-stone-950/70 border border-white/10 rounded-xl overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-stone-200 flex items-center justify-between gap-2 hover:bg-white/5 transition"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-stone-400 shrink-0 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-3.5 pb-3 text-xs text-stone-400 leading-relaxed border-t border-white/5 pt-2">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
