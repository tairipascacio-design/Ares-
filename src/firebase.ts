import { FirebaseApp, initializeApp } from "firebase/app";
import { Auth, getAuth, GoogleAuthProvider } from "firebase/auth";
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
} from "firebase/firestore";
import {
  formatFirebaseAuthError,
  resolveFirebaseWebConfig,
} from "./utils/firebaseEnv";
import appletConfig from "../firebase-applet-config.json";

const resolvedEnv = resolveFirebaseWebConfig(
  import.meta.env as Record<string, string | boolean | undefined>,
  appletConfig
);

export const isFirebaseConfigured = resolvedEnv.isConfigured;
export const missingFirebaseEnvKeys = resolvedEnv.missingKeys;
export const firebaseProjectId = resolvedEnv.config.projectId;

let app: FirebaseApp | null = null;
let firestoreDb: Firestore | null = null;
let firebaseAuth: Auth | null = null;

if (resolvedEnv.isConfigured) {
  app = initializeApp(resolvedEnv.config);
  firestoreDb =
    resolvedEnv.databaseId && resolvedEnv.databaseId !== "(default)"
      ? getFirestore(app, resolvedEnv.databaseId)
      : getFirestore(app);
  firebaseAuth = getAuth(app);
}

export const db: Firestore | null = firestoreDb;
export const auth: Auth | null = firebaseAuth;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export function formatAuthError(err: unknown): string {
  const currentHost =
    typeof window !== "undefined" ? window.location.hostname : "";
  return formatFirebaseAuthError(err, {
    projectId: firebaseProjectId,
    hostname: currentHost,
    missingKeys: missingFirebaseEnvKeys,
  });
}

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

if (db) {
  void testConnection();
}
