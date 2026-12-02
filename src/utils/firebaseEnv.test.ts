import test from "node:test";
import assert from "node:assert/strict";
import {
  formatFirebaseAuthError,
  resolveFirebaseWebConfig,
} from "./firebaseEnv";
import { resolveServerFirebaseConfig } from "../../server/billingService";

test("resolveFirebaseWebConfig reports missing required keys when env is empty", () => {
  const result = resolveFirebaseWebConfig({});
  assert.equal(result.isConfigured, false);
  assert.deepEqual(result.missingKeys, [
    "VITE_FIREBASE_API_KEY",
    "VITE_FIREBASE_AUTH_DOMAIN",
    "VITE_FIREBASE_PROJECT_ID",
    "VITE_FIREBASE_APP_ID",
  ]);
  assert.equal(result.databaseId, "(default)");
});

test("resolveFirebaseWebConfig parses clean env vars and trims values", () => {
  const result = resolveFirebaseWebConfig({
    VITE_FIREBASE_API_KEY: " test-api-key ",
    VITE_FIREBASE_AUTH_DOMAIN: " my-open-app.firebaseapp.com ",
    VITE_FIREBASE_PROJECT_ID: " my-open-app ",
    VITE_FIREBASE_STORAGE_BUCKET: " my-open-app.firebasestorage.app ",
    VITE_FIREBASE_MESSAGING_SENDER_ID: " 123456789 ",
    VITE_FIREBASE_APP_ID: " 1:123456789:web:abcdef ",
    VITE_FIREBASE_DATABASE_ID: " custom-db ",
  });

  assert.equal(result.isConfigured, true);
  assert.deepEqual(result.missingKeys, []);
  assert.equal(result.config.projectId, "my-open-app");
  assert.equal(result.config.authDomain, "my-open-app.firebaseapp.com");
  assert.equal(result.databaseId, "custom-db");
});

test("formatFirebaseAuthError handles unconfigured env and unauthorized domain", () => {
  const unconfiguredMsg = formatFirebaseAuthError(
    { code: "auth/not-configured" },
    {
      projectId: "",
      missingKeys: ["VITE_FIREBASE_API_KEY", "VITE_FIREBASE_PROJECT_ID"],
    }
  );
  assert.match(unconfiguredMsg, /VITE_FIREBASE_API_KEY/);
  assert.match(unconfiguredMsg, /VITE_FIREBASE_PROJECT_ID/);

  const domainMsg = formatFirebaseAuthError(
    { code: "auth/unauthorized-domain" },
    {
      projectId: "my-open-app",
      hostname: "libro-ia.ai.studio",
    }
  );
  assert.match(domainMsg, /libro-ia\.ai\.studio/);
  assert.match(domainMsg, /my-open-app/);
});

test("resolveServerFirebaseConfig reads VITE_FIREBASE_* and FIREBASE_* overrides", () => {
  const fromVite = resolveServerFirebaseConfig({
    VITE_FIREBASE_PROJECT_ID: "open-book-prod",
    VITE_FIREBASE_API_KEY: "key-123",
  });
  assert.deepEqual(fromVite, {
    projectId: "open-book-prod",
    apiKey: "key-123",
    firestoreDatabaseId: "(default)",
  });

  const fromFallback = resolveServerFirebaseConfig({
    FIREBASE_PROJECT_ID: "open-book-alt",
    FIREBASE_API_KEY: "key-456",
    FIREBASE_DATABASE_ID: "books-db",
  });
  assert.deepEqual(fromFallback, {
    projectId: "open-book-alt",
    apiKey: "key-456",
    firestoreDatabaseId: "books-db",
  });
});
