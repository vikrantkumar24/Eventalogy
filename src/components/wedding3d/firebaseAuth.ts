"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyDYW_IA2z9kx_bjZY-4VZ_H5dyD0SGUsQ0",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "eventalogy-p1.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "eventalogy-p1",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "eventalogy-p1.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "605358096794",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:605358096794:web:2ab2ebff2f30920db17a23",
};

function getFirebaseApp(): FirebaseApp {
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

let authInstance: Auth | null = null;

export function getStudioAuth(): Auth {
  if (!authInstance) {
    authInstance = getAuth(getFirebaseApp());
  }
  return authInstance;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const auth = getStudioAuth();
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // Default persistence still works if the browser blocks IndexedDB.
  }
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function signInWithHandoffCode(code: string): Promise<User> {
  const res = await fetch("/api/auth/studio-handoff", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ code }),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data?.customToken !== "string") {
    throw new Error(data?.error || "Could not sign in from the app. Try again.");
  }
  const auth = getStudioAuth();
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // ignore persistence restriction
  }
  const credential = await signInWithCustomToken(auth, data.customToken);
  return credential.user;
}

export async function signInWithGoogle(): Promise<User> {
  const auth = getStudioAuth();
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // ignore
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const credential = await signInWithPopup(auth, provider);
  return credential.user;
}

export async function signOutFromStudio(): Promise<void> {
  await signOut(getStudioAuth());
}

export function subscribeStudioAuth(callback: (user: User | null) => void): () => void {
  const auth = getStudioAuth();
  setPersistence(auth, browserLocalPersistence).catch(() => {});
  return onAuthStateChanged(auth, callback);
}

export async function readUserRole(user: User): Promise<string> {
  try {
    const token = await user.getIdTokenResult();
    const role = token.claims.role;
    return typeof role === "string" ? role.toLowerCase() : "";
  } catch {
    return "";
  }
}

export async function getIdTokenSafe(user: User): Promise<string> {
  return user.getIdToken();
}

export function friendlyAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Email or password is incorrect. If you normally sign in with Google, use that button below.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a minute and try again.";
    case "auth/popup-blocked":
      return "Your browser blocked the Google sign-in popup. Allow popups for this site and try again.";
    case "auth/popup-closed-by-user":
      return "Google sign-in was closed before finishing.";
    case "auth/network-request-failed":
      return "Network problem while signing in. Check your connection and try again.";
    case "auth/operation-not-allowed":
      return "This sign-in method is not enabled for the project. Use email/password or the 2D Studio sign-in.";
    default:
      return (error as { message?: string })?.message || "Could not sign in. Try again.";
  }
}
