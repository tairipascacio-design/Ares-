import React, { useState } from "react";
import { User } from "firebase/auth";
import {
  X,
  Crown,
  Check,
  Sparkles,
  Loader2,
  LogIn,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import { PaywallReason } from "../types";
import { formatAuthError } from "../firebase";

interface PaywallModalProps {
  reason: PaywallReason;
  onClose: () => void;
  user: User | null;
  authLoading: boolean;
  onGoogleSignIn: () => Promise<void>;
  onVerifyAccess: () => Promise<boolean>;
}

const REASON_COPY: Record<PaywallReason, { title: string; subtitle: string }> = {
  books: {
    title: "Crea tus propios libros ilimitados",
    subtitle:
      "El libro de demostración es de solo lectura. Activa tu Licencia Vitalicia para crear, dictar y publicar todos tus libros sin límites.",
  },
  chapters: {
    title: "Capítulos y palabras sin límites",
    subtitle:
      "Activa tu Licencia Vitalicia para escribir libros completos con transcripción fiel a tus palabras (solo puntuación, ortografía y formato editorial).",
  },
  ai: {
    title: "Dictado por voz y transcripción fiel ilimitada",
    subtitle:
      "Activa tu Licencia Vitalicia para dictar tus capítulos con transcripción fiel a tus palabras (solo puntuación, ortografía y formato editorial).",
  },
  characters: {
    title: "Gestión completa de personajes y línea temporal",
    subtitle:
      "Activa tu Licencia Vitalicia para organizar tu reparto, cronología y capítulos en la nube.",
  },
  audiobook: {
    title: "Escucha tu libro completo en audiolibro",
    subtitle:
      "Activa tu Licencia Vitalicia para reproducir todos los capítulos de tus libros con el audiolibro integrado.",
  },
  export: {
    title: "Exportación profesional para Amazon KDP y Word",
    subtitle:
      "Descarga tu manuscrito en .EPUB (Amazon KDP / Kindle), Microsoft Word (.DOCX) y PDF limpio listo para publicar.",
  },
  general: {
    title: "Desbloquea Voz a Libro de por Vida",
    subtitle:
      "Transcripción fiel a tus palabras (solo puntuación, ortografía y formato editorial) lista para Amazon KDP y Word.",
  },
};

const LIFETIME_BENEFITS = [
  "Acceso web inmediato desde cualquier celular o computadora",
  "Libros, capítulos y dictado por voz ilimitados",
  "Transcripción fiel a tus palabras (respeta tu voz exacta sin reescribirla)",
  "Exportación profesional lista para Amazon KDP y Word (.EPUB, .DOCX y PDF limpio)",
  "Gestión de personajes, línea temporal y audiolibro integrado",
  "Respaldo automático en la nube vinculado a tu cuenta de Google",
];

function buildStripePaymentLink(user: User): string | null {
  const rawBase = String(import.meta.env.VITE_STRIPE_PAYMENT_LINK || "").trim();
  if (!rawBase) return null;
  try {
    const parsed = new URL(rawBase);
    if (parsed.protocol !== "https:") return null;
    if (user.email) {
      parsed.searchParams.set("prefilled_email", user.email);
    }
    parsed.searchParams.set("client_reference_id", user.uid);
    return parsed.toString();
  } catch {
    return null;
  }
}

export const PaywallModal: React.FC<PaywallModalProps> = ({
  reason,
  onClose,
  user,
  authLoading,
  onGoogleSignIn,
  onVerifyAccess,
}) => {
  const [verifying, setVerifying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const copy = REASON_COPY[reason] || REASON_COPY.general;

  const handleSignIn = async () => {
    setNotice(null);
    try {
      await onGoogleSignIn();
    } catch (err: unknown) {
      setNotice(formatAuthError(err));
    }
  };

  const handleBuyLifetime = () => {
    setNotice(null);
    if (!user) return;
    const checkoutUrl = buildStripePaymentLink(user);
    if (!checkoutUrl) {
      setNotice(
        "El enlace de pago aún no está configurado en VITE_STRIPE_PAYMENT_LINK."
      );
      return;
    }
    window.location.assign(checkoutUrl);
  };

  const handleVerifyPayment = async () => {
    setNotice(null);
    setVerifying(true);
    try {
      const unlocked = await onVerifyAccess();
      if (unlocked) {
        onClose();
      } else {
        setNotice(
          `Aún no detectamos una licencia activa para ${
            user?.email || "tu cuenta"
          }. Si acabas de realizar el pago, espera unos segundos y vuelve a verificar.`
        );
      }
    } catch (err: any) {
      setNotice(
        err?.message || "No se pudo verificar el acceso en este momento."
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-stone-900 border border-amber-400/30 rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-5 shadow-2xl text-stone-100 my-6 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative w-12 h-12 rounded-2xl overflow-hidden border border-amber-400/50 shadow-lg shrink-0">
              <img
                src="/assets/aistudio/1796196204734_f9bd39b3.jpg"
                alt="Logo Voz a Libro"
                className="w-full h-full object-cover"
              />
              <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-gradient-to-tr from-amber-400 to-rose-500 flex items-center justify-center text-stone-950 shadow">
                <Crown className="w-3 h-3" />
              </div>
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Voz a Libro · Licencia Vitalicia
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-white leading-tight">
                {!user ? "Inicia sesión con Google para continuar" : copy.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl text-stone-400 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!user ? (
          /* Step 1: Mandatory Google Sign-In Gate */
          <div className="space-y-4">
            <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
              Para crear libros propios, dictar por voz o exportar archivos,
              primero inicia sesión con tu cuenta de Google. Verificaremos
              automáticamente si tu cuenta ya tiene acceso vitalicio activo.
            </p>

            <div className="bg-stone-950/90 border border-amber-400/25 rounded-2xl p-4 space-y-1.5">
              <p className="text-xs font-extrabold text-amber-300">
                Promoción de Lanzamiento: $19.99 USD — Pago único de por vida
              </p>
              <p className="text-xs text-stone-400">
                Sin suscripciones ni cobros recurrentes. El libro de
                demostración permanece disponible en modo solo lectura sin
                cuenta.
              </p>
            </div>

            <button
              type="button"
              onClick={handleSignIn}
              disabled={authLoading}
              className="w-full py-3.5 px-5 rounded-2xl bg-white hover:bg-stone-100 text-stone-950 font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-xl transition disabled:opacity-50"
            >
              {authLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <LogIn className="w-5 h-5" />
              )}
              <span>Iniciar sesión con Google</span>
            </button>
          </div>
        ) : (
          /* Step 2: Authenticated & isPro !== true -> One-Time $19.99 Launch Offer */
          <>
            <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
              {copy.subtitle}
            </p>

            {/* Single Launch Price Banner */}
            <div className="bg-gradient-to-br from-amber-500/15 via-rose-500/15 to-violet-500/15 border border-amber-400/50 rounded-2xl p-4 sm:p-5 space-y-1.5">
              <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider bg-amber-400 text-stone-950 px-2.5 py-0.5 rounded-md">
                Promoción de Lanzamiento
              </span>
              <div className="flex flex-wrap items-baseline gap-2 pt-1">
                <span className="text-3xl sm:text-4xl font-black text-white tabular-nums">
                  $19.99 USD
                </span>
                <span className="text-xs sm:text-sm font-bold text-amber-300">
                  Pago único de por vida
                </span>
              </div>
              <p className="text-xs text-stone-300">
                Sin suscripciones ni cobros recurrentes. Acceso total y
                permanente vinculado a{" "}
                <strong className="text-white">{user.email}</strong>.
              </p>
            </div>

            {/* Exact Benefits List */}
            <div className="bg-stone-950/90 border border-white/10 rounded-2xl p-4 space-y-2.5 text-xs">
              {LIFETIME_BENEFITS.map((feat, i) => (
                <div key={i} className="flex items-start gap-2.5 text-stone-200">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>

            {/* Primary Purchase CTA + Discreet Verify Button */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleBuyLifetime}
                disabled={verifying}
                className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-amber-400 via-rose-500 to-violet-500 hover:from-amber-300 hover:via-rose-400 hover:to-violet-400 text-stone-950 font-black text-sm flex items-center justify-center gap-2 shadow-xl shadow-rose-500/25 transition disabled:opacity-50"
              >
                <Sparkles className="w-5 h-5" />
                <span>Obtener Acceso de por Vida — $19.99 USD</span>
              </button>

              <button
                type="button"
                onClick={handleVerifyPayment}
                disabled={verifying}
                className="w-full py-2.5 px-4 rounded-xl bg-transparent hover:bg-white/5 text-stone-400 hover:text-stone-200 border border-white/10 text-xs font-semibold flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {verifying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Ya realicé mi pago, verificar acceso</span>
              </button>
            </div>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-stone-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                Pago único seguro con Stripe · Sin renovaciones automáticas
              </span>
            </div>
          </>
        )}

        {notice && (
          <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3.5 py-2.5 leading-relaxed">
            {notice}
          </div>
        )}
      </div>
    </div>
  );
};
