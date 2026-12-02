import { auth } from "../firebase";
import { BillingStatus, Book, OrganizeResult } from "../types";

export class PaywallError extends Error {
  billingStatus?: BillingStatus;
  constructor(message: string, billingStatus?: BillingStatus) {
    super(message);
    this.name = "PaywallError";
    this.billingStatus = billingStatus;
  }
}

export async function buildAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  try {
    const user = auth?.currentUser;
    if (user) {
      const token = await user.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    // Unauthenticated visitor
  }
  return headers;
}

export function getApiBaseUrl(): string {
  return "";
}

export async function organizeDictationRequest(
  rawDictation: string,
  book: Book,
  mode: string,
  currentChapterId?: string
): Promise<OrganizeResult> {
  const base = getApiBaseUrl();
  const headers = await buildAuthHeaders();
  const response = await fetch(`${base}/api/organize-dictation`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      dictation: rawDictation,
      book,
      mode,
      currentChapterId,
    }),
  });

  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : null;

  if (
    response.status === 401 ||
    response.status === 402 ||
    payload?.code === "PAYWALL_REQUIRED" ||
    payload?.code === "AUTH_REQUIRED"
  ) {
    throw new PaywallError(
      payload?.error ||
        "Inicia sesión con Google y activa tu Licencia Vitalicia para continuar.",
      payload?.billingStatus
    );
  }

  if (!response.ok || !payload) {
    throw new Error(payload?.error || "Error al acomodar el dictado");
  }

  return payload as OrganizeResult;
}

export async function refineChapterRequest(
  content: string,
  bookGenre: string,
  instruction: string
): Promise<{ refinedText: string; billingStatus?: BillingStatus }> {
  const base = getApiBaseUrl();
  const headers = await buildAuthHeaders();
  const res = await fetch(`${base}/api/refine-chapter`, {
    method: "POST",
    headers,
    body: JSON.stringify({ content, bookGenre, instruction }),
  });

  const ct = res.headers.get("content-type") || "";
  const data = ct.includes("application/json") ? await res.json() : null;

  if (
    res.status === 401 ||
    res.status === 402 ||
    data?.code === "PAYWALL_REQUIRED" ||
    data?.code === "AUTH_REQUIRED"
  ) {
    throw new PaywallError(
      data?.error ||
        "Inicia sesión con Google y activa tu Licencia Vitalicia para continuar.",
      data?.billingStatus
    );
  }

  if (!res.ok || !data) {
    throw new Error(
      data?.error || "No se pudo conectar con el servidor en este momento."
    );
  }

  return data;
}

export async function fetchBillingStatus(): Promise<BillingStatus> {
  const base = getApiBaseUrl();
  const headers = await buildAuthHeaders();
  const res = await fetch(`${base}/api/billing/status`, {
    method: "GET",
    headers,
  });
  if (!res.ok) {
    throw new Error("No se pudo consultar el estado de tu licencia");
  }
  return res.json();
}
