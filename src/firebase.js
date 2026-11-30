// Firebase initialisation: Auth (Google sign-in) and Firestore with offline cache
import { initializeApp } from "firebase/app";
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged,
  signInWithPopup, signOut,
} from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
import { firebaseConfig, ALLOWED_UIDS } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
auth.languageCode = "zh-TW";

// Offline cache so phones still show data on a bad connection
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
});

export const isAllowed = (user) => !!user && ALLOWED_UIDS.includes(user.uid);

// Popup only. Redirect sign-in breaks on iPhone Safari because the site (github.io) and the
// auth handler (firebaseapp.com) are different sites and Safari partitions their storage
// ("missing initial state"). Errors are turned into messages the user can act on.
export async function signIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    const code = err?.code || "";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
    if (code === "auth/popup-blocked")
      throw new Error("登入視窗被擋住了：請允許這個網站開啟彈出式視窗，或改用 Safari／Chrome 開啟後再按一次登入");
    if (code === "auth/operation-not-supported-in-this-environment" || code === "auth/web-storage-unsupported")
      throw new Error("這個瀏覽器不支援 Google 登入，請改用 Safari／Chrome 開啟這個網址");
    if (code === "auth/unauthorized-domain")
      throw new Error("這個網址還沒加入 Firebase 授權網域");
    if (code === "auth/network-request-failed") throw new Error("網路連線失敗，請稍後再試");
    throw new Error("登入失敗，請再試一次");
  }
}

export const logOut = () => signOut(auth);
export const watchAuth = (fn) => onAuthStateChanged(auth, fn);
