// Firebase web config — these values are public identifiers, not secrets.
// Copy them from Firebase console → Project settings → Your apps → SDK setup → Config.
// While apiKey is empty the app runs in local-only mode (data stays in this browser).
export const firebaseConfig = {
  apiKey: "AIzaSyA7cNOw1-lCLf2yJlW_HUeSdJSl84kGgss",
  authDomain: "sister-wallet.firebaseapp.com",
  projectId: "sister-wallet",
  storageBucket: "sister-wallet.firebasestorage.app",
  messagingSenderId: "196322120868",
  appId: "1:196322120868:web:8a3c911ec212b340f7c231",
};

// Family members who may use this app: Firebase user IDs (UID, not personal data).
// firestore.rules must list the same UIDs.
// A new member signs in once, the app shows their UID, then add it here.
export const ALLOWED_UIDS = [
  "F1kZJBipvcSvcWCEX2MoOhjp1JA2", // 姐姐
  "PloCaUM7cRb13U4nPTdwRiTH3MF2", // 妹妹
];

// All family data lives under families/{FAMILY_ID}
export const FAMILY_ID = "main";

export const isFirebaseConfigured = () => Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
