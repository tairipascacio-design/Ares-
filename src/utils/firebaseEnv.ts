export interface FirebaseWebEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface ResolvedFirebaseEnv {
  config: FirebaseWebEnvConfig;
  databaseId: string;
  isConfigured: boolean;
  missingKeys: string[];
}

const REQUIRED_FIREBASE_ENV_KEYS = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_APP_ID",
] as const;

function readTrimmed(
  env: Record<string, string | boolean | undefined>,
  key: string
): string {
  const val = env[key];
  return typeof val === "string" ? val.trim() : "";
}

export function resolveFirebaseWebConfig(
  env: Record<string, string | boolean | undefined>,
  fallbackConfig?: Partial<FirebaseWebEnvConfig & { firestoreDatabaseId?: string }>
): ResolvedFirebaseEnv {
  const config: FirebaseWebEnvConfig = {
    apiKey:
      readTrimmed(env, "VITE_FIREBASE_API_KEY") ||
      String(fallbackConfig?.apiKey || "").trim(),
    authDomain:
      readTrimmed(env, "VITE_FIREBASE_AUTH_DOMAIN") ||
      String(fallbackConfig?.authDomain || "").trim(),
    projectId:
      readTrimmed(env, "VITE_FIREBASE_PROJECT_ID") ||
      String(fallbackConfig?.projectId || "").trim(),
    storageBucket:
      readTrimmed(env, "VITE_FIREBASE_STORAGE_BUCKET") ||
      String(fallbackConfig?.storageBucket || "").trim(),
    messagingSenderId:
      readTrimmed(env, "VITE_FIREBASE_MESSAGING_SENDER_ID") ||
      String(fallbackConfig?.messagingSenderId || "").trim(),
    appId:
      readTrimmed(env, "VITE_FIREBASE_APP_ID") ||
      String(fallbackConfig?.appId || "").trim(),
  };

  const missingKeys = REQUIRED_FIREBASE_ENV_KEYS.filter((key) => {
    if (readTrimmed(env, key)) return false;
    if (key === "VITE_FIREBASE_API_KEY" && fallbackConfig?.apiKey) return false;
    if (key === "VITE_FIREBASE_AUTH_DOMAIN" && fallbackConfig?.authDomain)
      return false;
    if (key === "VITE_FIREBASE_PROJECT_ID" && fallbackConfig?.projectId)
      return false;
    if (key === "VITE_FIREBASE_APP_ID" && fallbackConfig?.appId) return false;
    return true;
  });

  const databaseId =
    readTrimmed(env, "VITE_FIREBASE_DATABASE_ID") ||
    String(fallbackConfig?.firestoreDatabaseId || "").trim() ||
    "(default)";

  return {
    config,
    databaseId,
    isConfigured: missingKeys.length === 0,
    missingKeys,
  };
}

export function formatFirebaseAuthError(
  err: unknown,
  options: {
    projectId: string;
    hostname?: string;
    missingKeys?: string[];
  }
): string {
  const code = (err as { code?: string })?.code || "";
  const message = err instanceof Error ? err.message : String(err || "");

  if (
    code === "auth/not-configured" ||
    message.includes("auth/not-configured")
  ) {
    const missingList =
      options.missingKeys && options.missingKeys.length > 0
        ? options.missingKeys.join(", ")
        : "VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID";
    return `Firebase Auth aún no está configurado en las variables de entorno. Agrega ${missingList} en tu archivo .env (o en las variables de entorno de tu despliegue) y reinicia la app.`;
  }

  if (
    code === "auth/unauthorized-domain" ||
    message.includes("auth/unauthorized-domain")
  ) {
    const currentHost = options.hostname || "desconocido";
    const projectLabel = options.projectId || "tu proyecto de Firebase";
    return `Dominio no autorizado en Firebase (${currentHost}). Agrega exactamente "${currentHost}" en Firebase Console → Authentication → Settings → Authorized domains del proyecto "${projectLabel}".`;
  }

  if (
    code === "auth/operation-not-allowed" ||
    message.includes("auth/operation-not-allowed")
  ) {
    return "El inicio de sesión con Google no está habilitado en Firebase Console → Authentication → Sign-in method.";
  }

  if (
    code === "auth/popup-blocked" ||
    message.includes("auth/popup-blocked")
  ) {
    return "Tu navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes para este sitio e intenta de nuevo.";
  }

  if (
    code === "auth/popup-closed-by-user" ||
    code === "auth/cancelled-popup-request"
  ) {
    return "Cerraste la ventana de Google antes de iniciar sesión. Intenta de nuevo.";
  }

  return message || "No se pudo completar el inicio de sesión con Google.";
}
