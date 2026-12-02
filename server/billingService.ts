import crypto from "crypto";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import type { Request } from "express";

dotenv.config();

export interface BillingStatusResponse {
  authenticated: boolean;
  userKey: string | null;
  email: string | null;
  isPro: boolean;
  licenseStatus: "lifetime_active" | "locked";
}

interface LocalLicenseRecord {
  isPro: boolean;
  email?: string;
  stripeCustomerId?: string;
  stripeSessionId?: string;
  updatedAt: string;
}

export interface FirebaseServerConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

interface CachedToken {
  uid: string;
  email: string | null;
  expiresAt: number;
}

const STORE_DIR = path.resolve(process.cwd(), "data");
const STORE_PATH = path.resolve(STORE_DIR, "billing-store.json");
const tokenCache = new Map<string, CachedToken>();

export function resolveServerFirebaseConfig(
  env: Record<string, string | undefined> = process.env
): FirebaseServerConfig | null {
  const envProjectId = String(
    env.VITE_FIREBASE_PROJECT_ID || env.FIREBASE_PROJECT_ID || ""
  ).trim();
  const envApiKey = String(
    env.VITE_FIREBASE_API_KEY || env.FIREBASE_API_KEY || ""
  ).trim();
  const envDatabaseId = String(
    env.VITE_FIREBASE_DATABASE_ID || env.FIREBASE_DATABASE_ID || ""
  ).trim();

  let fallbackConfig: any = null;
  try {
    const cfgPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(cfgPath)) {
      fallbackConfig = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    }
  } catch {}

  const projectId =
    envProjectId || String(fallbackConfig?.projectId || "").trim();
  const apiKey = envApiKey || String(fallbackConfig?.apiKey || "").trim();
  const firestoreDatabaseId =
    envDatabaseId ||
    (envProjectId
      ? "(default)"
      : String(fallbackConfig?.firestoreDatabaseId || "").trim()) ||
    "(default)";

  if (!projectId || !apiKey) return null;

  return {
    projectId,
    apiKey,
    firestoreDatabaseId,
  };
}

function getFirebaseConfig(): FirebaseServerConfig | null {
  return resolveServerFirebaseConfig(process.env);
}

function readLocalStore(): Record<string, LocalLicenseRecord> {
  try {
    if (!fs.existsSync(STORE_PATH)) return {};
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalStore(store: Record<string, LocalLicenseRecord>): void {
  try {
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf8");
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error("Failed to write billing store:", err);
  }
}

export async function resolveRequesterIdentity(req: Request): Promise<{
  uid: string | null;
  authenticated: boolean;
  email: string | null;
  idToken: string | null;
}> {
  const authHeader = String(req.headers.authorization || "");
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim() || null;

  if (!idToken || idToken.length <= 20) {
    return { uid: null, authenticated: false, email: null, idToken: null };
  }

  const cached = tokenCache.get(idToken);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      uid: cached.uid,
      authenticated: true,
      email: cached.email,
      idToken,
    };
  }

  const fbConfig = getFirebaseConfig();
  if (!fbConfig) {
    return { uid: null, authenticated: false, email: null, idToken: null };
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        fbConfig.apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
    );
    if (res.ok) {
      const data: any = await res.json();
      const user = data?.users?.[0];
      if (user?.localId) {
        const entry: CachedToken = {
          uid: String(user.localId),
          email: user.email ? String(user.email) : null,
          expiresAt: Date.now() + 5 * 60 * 1000,
        };
        tokenCache.set(idToken, entry);
        return {
          uid: entry.uid,
          authenticated: true,
          email: entry.email,
          idToken,
        };
      }
    }
  } catch (err) {
    console.warn("Firebase token verification warning:", err);
  }

  return { uid: null, authenticated: false, email: null, idToken: null };
}

function docFieldsIndicatePro(fields: any): boolean {
  if (!fields || typeof fields !== "object") return false;
  if (fields.isPro?.booleanValue === true) return true;
  if (fields.plan?.stringValue === "pro") return true;
  return false;
}

async function checkFirestoreProWithUserToken(
  uid: string,
  email: string | null,
  idToken: string
): Promise<boolean> {
  const fbConfig = getFirebaseConfig();
  if (!fbConfig) return false;

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents`;

  // 1. Direct lookup on users/{uid}
  try {
    const docRes = await fetch(`${baseUrl}/users/${encodeURIComponent(uid)}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (docRes.ok) {
      const docJson: any = await docRes.json();
      if (docFieldsIndicatePro(docJson?.fields)) {
        return true;
      }
    }
  } catch (err) {
    console.warn("Firestore direct license lookup notice:", err);
  }

  // 2. Email lookup on users collection (strictly allowed for owner's verified email)
  if (email) {
    try {
      const queryRes = await fetch(`${baseUrl}:runQuery`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "users" }],
            where: {
              fieldFilter: {
                field: { fieldPath: "email" },
                op: "EQUAL",
                value: { stringValue: email },
              },
            },
            limit: 5,
          },
        }),
      });
      if (queryRes.ok) {
        const rows: any[] = await queryRes.json();
        if (
          Array.isArray(rows) &&
          rows.some((row) => docFieldsIndicatePro(row?.document?.fields))
        ) {
          return true;
        }
      }
    } catch (err) {
      console.warn("Firestore email license lookup notice:", err);
    }
  }

  return false;
}

function checkLocalStoreIsPro(uid: string, email: string | null): boolean {
  const store = readLocalStore();
  if (store[uid]?.isPro === true) return true;
  if (email) {
    const normalized = email.trim().toLowerCase();
    for (const rec of Object.values(store)) {
      if (rec?.isPro && rec.email?.trim().toLowerCase() === normalized) {
        return true;
      }
    }
  }
  return false;
}

export async function getBillingStatusForRequest(
  req: Request
): Promise<BillingStatusResponse> {
  const identity = await resolveRequesterIdentity(req);
  if (!identity.authenticated || !identity.uid || !identity.idToken) {
    return {
      authenticated: false,
      userKey: null,
      email: null,
      isPro: false,
      licenseStatus: "locked",
    };
  }

  const isProFirestore = await checkFirestoreProWithUserToken(
    identity.uid,
    identity.email,
    identity.idToken
  );
  const isPro =
    isProFirestore || checkLocalStoreIsPro(identity.uid, identity.email);

  return {
    authenticated: true,
    userKey: identity.uid,
    email: identity.email,
    isPro,
    licenseStatus: isPro ? "lifetime_active" : "locked",
  };
}

export async function verifyLifetimeAccessForRequest(req: Request): Promise<{
  allowed: boolean;
  statusCode: number;
  code?: "AUTH_REQUIRED" | "PAYWALL_REQUIRED";
  error?: string;
  status: BillingStatusResponse;
}> {
  const status = await getBillingStatusForRequest(req);
  if (!status.authenticated) {
    return {
      allowed: false,
      statusCode: 401,
      code: "AUTH_REQUIRED",
      error: "Inicia sesión con Google para continuar.",
      status,
    };
  }
  if (!status.isPro) {
    return {
      allowed: false,
      statusCode: 402,
      code: "PAYWALL_REQUIRED",
      error:
        "Se requiere tu Licencia Vitalicia ($19.99 USD pago único) para dictar, organizar y exportar tu libro.",
      status,
    };
  }
  return {
    allowed: true,
    statusCode: 200,
    status,
  };
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyStripeSignature(
  rawBody: string,
  sigHeader: string,
  secret: string
): boolean {
  const elements = sigHeader.split(",").map((part) => part.trim());
  let timestamp = "";
  const signatures: string[] = [];

  for (const el of elements) {
    const idx = el.indexOf("=");
    if (idx === -1) continue;
    const key = el.slice(0, idx).trim();
    const val = el.slice(idx + 1).trim();
    if (key === "t") timestamp = val;
    if (key === "v1" && val) signatures.push(val);
  }

  if (!timestamp || signatures.length === 0) return false;

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) return false;
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - tsNum);
  if (ageSeconds > 300) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");

  return signatures.some((sig) => timingSafeHexEqual(expected, sig));
}

async function getCloudRunAccessToken(): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(
      "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
      {
        headers: { "Metadata-Flavor": "Google" },
        signal: controller.signal,
      }
    );
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data: any = await res.json();
    return typeof data?.access_token === "string" ? data.access_token : null;
  } catch {
    return null;
  }
}

async function writeProLicenseToFirestore(params: {
  uid?: string;
  email?: string | null;
  stripeCustomerId?: string;
  stripeSessionId?: string;
}): Promise<boolean> {
  const fbConfig = getFirebaseConfig();
  if (!fbConfig) return false;

  const accessToken = await getCloudRunAccessToken();
  if (!accessToken) {
    console.warn(
      "Webhook notice: Cloud Run metadata token unavailable in this environment; saved in local store."
    );
    return false;
  }

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents`;

  let targetUid = params.uid?.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128) || "";

  // If Stripe did not pass client_reference_id, locate existing user doc by email
  if (!targetUid && params.email) {
    try {
      const qRes = await fetch(`${baseUrl}:runQuery`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "users" }],
            where: {
              fieldFilter: {
                field: { fieldPath: "email" },
                op: "EQUAL",
                value: { stringValue: params.email },
              },
            },
            limit: 1,
          },
        }),
      });
      if (qRes.ok) {
        const rows: any[] = await qRes.json();
        const docName: string | undefined = rows?.[0]?.document?.name;
        if (docName) {
          targetUid = docName.split("/").pop() || "";
        }
      }
    } catch (err) {
      console.warn("Webhook email query error:", err);
    }
  }

  // Deterministic safe doc ID fallback by email hash so client email query still matches
  if (!targetUid && params.email) {
    const hash = crypto
      .createHash("sha256")
      .update(params.email.trim().toLowerCase())
      .digest("hex")
      .slice(0, 32);
    targetUid = `email_${hash}`;
  }

  if (!targetUid) return false;

  const nowIso = new Date().toISOString();
  const fields: Record<string, any> = {
    uid: { stringValue: targetUid },
    isPro: { booleanValue: true },
    plan: { stringValue: "pro" },
    updatedAt: { timestampValue: nowIso },
  };
  const maskPaths = ["uid", "isPro", "plan", "updatedAt"];

  if (params.email) {
    fields.email = { stringValue: params.email.slice(0, 320) };
    maskPaths.push("email");
  }
  if (params.stripeCustomerId) {
    fields.stripeCustomerId = {
      stringValue: params.stripeCustomerId.slice(0, 128),
    };
    maskPaths.push("stripeCustomerId");
  }
  if (params.stripeSessionId) {
    fields.stripeSessionId = {
      stringValue: params.stripeSessionId.slice(0, 128),
    };
    maskPaths.push("stripeSessionId");
  }

  const maskQuery = maskPaths
    .map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`)
    .join("&");

  try {
    const patchRes = await fetch(
      `${baseUrl}/users/${encodeURIComponent(targetUid)}?${maskQuery}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ fields }),
      }
    );
    if (!patchRes.ok) {
      const errText = await patchRes.text();
      console.error("Firestore webhook write failed:", patchRes.status, errText);
      return false;
    }
    return true;
  } catch (err) {
    console.error("Firestore webhook network error:", err);
    return false;
  }
}

export async function processVerifiedStripeWebhook(
  rawBody: string,
  headers: Record<string, string | string[] | undefined>
): Promise<{ ok: boolean; userKey?: string; isPro?: boolean; firestoreSynced?: boolean }> {
  const stripeSig = String(headers["stripe-signature"] || "");
  if (!stripeSig) {
    throw Object.assign(new Error("Encabezado Stripe-Signature faltante"), {
      statusCode: 401,
    });
  }

  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    throw Object.assign(new Error("STRIPE_WEBHOOK_SECRET no configurado"), {
      statusCode: 500,
    });
  }

  if (!verifyStripeSignature(rawBody, stripeSig, secret)) {
    throw Object.assign(new Error("Firma Stripe-Signature inválida"), {
      statusCode: 401,
    });
  }

  const event = JSON.parse(rawBody);
  if (event?.type !== "checkout.session.completed") {
    return { ok: true };
  }

  const obj = event?.data?.object || {};
  const paymentPaid =
    obj?.payment_status === "paid" ||
    obj?.payment_status === "no_payment_required" ||
    obj?.status === "complete";

  if (!paymentPaid) {
    return { ok: true };
  }

  const uid: string | undefined =
    typeof obj?.client_reference_id === "string" && obj.client_reference_id.trim()
      ? obj.client_reference_id.trim()
      : typeof obj?.metadata?.user_id === "string" && obj.metadata.user_id.trim()
      ? obj.metadata.user_id.trim()
      : undefined;

  const email: string | null =
    obj?.customer_details?.email || obj?.customer_email || null;

  const customerId: string | undefined =
    typeof obj?.customer === "string" ? obj.customer : undefined;
  const sessionId: string | undefined =
    typeof obj?.id === "string" ? obj.id : undefined;

  const storeKey = uid || (email ? `email_${email.trim().toLowerCase()}` : "");
  if (storeKey) {
    const store = readLocalStore();
    store[storeKey] = {
      isPro: true,
      email: email || undefined,
      stripeCustomerId: customerId,
      stripeSessionId: sessionId,
      updatedAt: new Date().toISOString(),
    };
    writeLocalStore(store);
  }

  const firestoreSynced = await writeProLicenseToFirestore({
    uid,
    email,
    stripeCustomerId: customerId,
    stripeSessionId: sessionId,
  });

  return {
    ok: true,
    userKey: uid || email || undefined,
    isPro: true,
    firestoreSynced,
  };
}
