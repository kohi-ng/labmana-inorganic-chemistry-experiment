import { CONFIG, isFirebaseConfigured } from "./config.js";

export const SDK_VERSION = "13.3.0";
const SDK_BASE = "https://www.gstatic.com/firebasejs/" + SDK_VERSION;
let servicesPromise = null;

async function initializeServices() {
  if (!isFirebaseConfigured()) {
    throw new Error("ai/config-incomplete");
  }

  const [appSdk, authSdk, appCheckSdk] = await Promise.all([
    import(SDK_BASE + "/firebase-app.js"),
    import(SDK_BASE + "/firebase-auth.js"),
    import(SDK_BASE + "/firebase-app-check.js")
  ]);
  const app = appSdk.initializeApp(CONFIG.firebase);

  if (["localhost", "127.0.0.1"].includes(window.location.hostname)) {
    globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  }

  appCheckSdk.initializeAppCheck(app, {
    provider: new appCheckSdk.ReCaptchaEnterpriseProvider(CONFIG.recaptchaSiteKey),
    isTokenAutoRefreshEnabled: true
  });
  const authInstance = authSdk.getAuth(app);

  return { app, authSdk, authInstance };
}

export function getServices() {
  if (!servicesPromise) {
    servicesPromise = initializeServices().catch((error) => {
      servicesPromise = null;
      throw error;
    });
  }
  return servicesPromise;
}

async function isOwner(user) {
  if (!user || !user.email || !user.emailVerified || !window.crypto ||
      !window.crypto.subtle || typeof window.TextEncoder !== "function") {
    return false;
  }

  const email = user.email.trim().toLowerCase();
  const digest = await window.crypto.subtle.digest(
    "SHA-256",
    new window.TextEncoder().encode(email)
  );
  const hash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  return hash === CONFIG.ownerEmailSha256.toLowerCase();
}

function notAllowedError() {
  const error = new Error("This Google account is not permitted.");
  error.code = "owner/not-authorized";
  return error;
}

async function verifyAndSignOutIfNeeded(user, services) {
  if (await isOwner(user)) return user;
  await services.authSdk.signOut(services.authInstance);
  throw notAllowedError();
}

export async function signInAsOwner() {
  const services = await getServices();
  const provider = new services.authSdk.GoogleAuthProvider();
  const result = await services.authSdk.signInWithPopup(services.authInstance, provider);
  return verifyAndSignOutIfNeeded(result.user, services);
}

export async function signOutOwner() {
  const services = await getServices();
  await services.authSdk.signOut(services.authInstance);
}

export async function watchOwner(onChange) {
  const services = await getServices();
  return services.authSdk.onAuthStateChanged(
    services.authInstance,
    (user) => {
      if (!user) {
        onChange(null, null);
        return;
      }

      verifyAndSignOutIfNeeded(user, services)
        .then((owner) => onChange(owner, null))
        .catch((error) => onChange(null, error));
    },
    (error) => onChange(null, error)
  );
}
