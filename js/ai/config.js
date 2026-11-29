// Cấu hình công khai của Firebase Web App; không đặt khóa máy chủ tại đây.
export const CONFIG = Object.freeze({
  firebase: Object.freeze({
  apiKey: "AIzaSyBw7EC9WDxPYuGfKbQUKI9fvt0l2ydqNoo",
  authDomain: "labbook-13235.firebaseapp.com",
  projectId: "labbook-13235",
  storageBucket: "labbook-13235.firebasestorage.app",
  messagingSenderId: "136920502060",
  appId: "1:136920502060:web:b12793c23753b317fda689",
  measurementId: "G-31XXM4LWBE"
}),
  ownerEmailSha256: "27dd52da2e526f30e29184dfe6afd18fbd8550209387ab55cc730d2ecb792e59",
  recaptchaSiteKey: "6LessjguAAAAAGFxHMW373O_Gnb9ymNuhy7gEyGw"
});

export function isFirebaseConfigured() {
  const firebase = CONFIG.firebase;
  const hasFirebaseValues = [
    "apiKey",
    "authDomain",
    "projectId",
    "storageBucket",
    "messagingSenderId",
    "appId"
  ].every((key) => {
    const value = firebase[key];
    return typeof value === "string" && value.length > 0 &&
      !/^(YOUR_|REPLACE_WITH|<)/i.test(value);
  });
  return hasFirebaseValues &&
    /^[a-f0-9]{64}$/i.test(CONFIG.ownerEmailSha256) &&
    typeof CONFIG.recaptchaSiteKey === "string" &&
    CONFIG.recaptchaSiteKey.length > 0 &&
    !/^(YOUR_|REPLACE_WITH|<)/i.test(CONFIG.recaptchaSiteKey);
}
