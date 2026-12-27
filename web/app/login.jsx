"use client";
import { useState, useEffect } from "react";
import { initializeApp, getApps } from "firebase/app";
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  connectAuthEmulator,
  signOut,
  setPersistence,
  browserSessionPersistence,
} from "firebase/auth";
import { ShieldCheck, LogIn } from "lucide-react";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
let auth;
function get() {
  if (!auth) {
    auth = getAuth(getApps()[0] || initializeApp(config));
    if (
      config.projectId.startsWith("demo-") &&
      process.env.NEXT_PUBLIC_USE_AUTH_EMULATOR === "true" &&
      ["localhost", "127.0.0.1"].includes(location.hostname)
    ) {
      connectAuthEmulator(auth, "http://127.0.0.1:9099", {
        disableWarnings: true,
      });
      auth.settings.appVerificationDisabledForTesting = true;
    }
  }
  return auth;
}
export const logout = () => signOut(get());
export default function Login({ children, Logo, Art }) {
  const [user, setUser] = useState(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  useEffect(() => {
    if (!Object.values(config).every(Boolean)) {
      fail("Set all four Firebase web settings and rebuild the website.");
      return;
    }
    try {
      return onAuthStateChanged(get(), setUser);
    } catch {
      fail("Check your Firebase web configuration.");
    }
  }, []);
  async function signInGoogle() {
    fail("");
    wait(true);
    try {
      await setPersistence(get(), browserSessionPersistence);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(get(), provider);
    } catch (err) {
      const messages = {
        "auth/popup-closed-by-user": "Sign-in popup was closed. Try again.",
        "auth/popup-blocked":
          "Popup was blocked by the browser. Allow popups and try again.",
        "auth/unauthorized-domain":
          "Add this domain in Firebase Authentication settings.",
        "auth/operation-not-allowed":
          "Enable Google sign-in in Firebase Authentication.",
      };
      fail(messages[err.code] || err.code || err.message);
    } finally {
      wait(false);
    }
  }
  if (user) return children(user);
  return (
    <main className="min-h-screen grid place-items-center">
      <div className="grid md:grid-cols-2 w-full max-w-4xl rounded-3xl overflow-hidden shadow-xl shadow-emerald-900/5 bg-white my-6">
        <section className="hero !rounded-none !p-9 min-h-72">
          <Art />
          <Logo />
          <h1 className="mt-12 max-w-64">
            Your time.
            <br />
            Your next goal.
          </h1>
          <p className="max-w-56 mt-5">
            Connect your phone, understand your habits and plan the next exam.
          </p>
        </section>
        <div className="p-8 space-y-5 flex flex-col justify-center">
          <span className="pill">
            <ShieldCheck size={16} />
            Student sign-in
          </span>
          <h2 className="text-2xl">Welcome to FocusIQ</h2>
          <p>Sign in with your Google account to open your workspace.</p>
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          <button
            type="button"
            className="w-full"
            disabled={busy || user === undefined}
            onClick={signInGoogle}
          >
            <LogIn size={16} />
            {busy
              ? "Please wait…"
              : user === undefined
                ? "Checking session…"
                : "Sign in with Google"}
          </button>
          <small className="block">
            Never share your pairing QR code.
          </small>
        </div>
      </div>
    </main>
  );
}
