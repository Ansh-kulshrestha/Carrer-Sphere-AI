import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signInWithPopup } from "firebase/auth";
import { FiArrowLeft, FiLock } from "react-icons/fi";
import { auth, provider } from "../utils/firebase";
import adminApi from "../api/admin.api";

export default function AdminLogin() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const signIn = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await signInWithPopup(auth, provider);
      const token = await result.user.getIdToken(true);
      await adminApi.login(token);
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Admin sign-in failed. Check that your account has admin access.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f6fb] px-4 text-slate-900">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/70">
        <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900">
          <FiArrowLeft /> Back to Carrer Sphere AI
        </Link>
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white">
          <FiLock size={21} />
        </div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">Secure access</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Admin sign in</h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          Sign in with the Google account provisioned by your platform administrator.
        </p>
        {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        <button
          type="button"
          disabled={busy}
          onClick={signIn}
          className="mt-7 flex w-full items-center justify-center gap-3 rounded-xl bg-slate-950 px-4 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? "Verifying access..." : "Continue with Google"}
        </button>
        <p className="mt-5 text-center text-xs text-slate-400">
          Admin access is verified by the server. New registrations are never admins.
        </p>
      </section>
    </main>
  );
}
