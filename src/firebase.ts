import { getApp, getApps, initializeApp } from "@firebase/app";
import { getAuth } from "@firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Authentication via D1 remains usable if Firebase has not been configured.
const configured = Object.values(firebaseConfig).every(value => {
  if (typeof value !== "string" || !value.trim()) return false;
  // Template values are never a valid Firebase project configuration.
  return !/^(replace[-_]|your[-_]|changeme|example)/i.test(value.trim());
});
const app = configured
  ? (getApps().length ? getApp() : initializeApp(firebaseConfig))
  : null;

export const auth = app ? getAuth(app) : null;
