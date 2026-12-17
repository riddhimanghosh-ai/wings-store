"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Button, inputClass } from "@/components/admin/ui";

const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_ADMIN_PASSWORD;

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState(DEMO_PASSWORD ?? "");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });

    if (!res.ok) {
      setLoading(false);
      setError("Incorrect password");
      return;
    }

    // Only follow paths on this site.
    const next = searchParams.get("next") ?? "";
    router.push(/^\/(?![/\\])/.test(next) ? next : "/admin");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-brand-navy px-5 py-10">
      <form onSubmit={handleSubmit} className="w-full max-w-sm rounded-lg bg-brand-surface p-7 shadow-2xl">
        <span className="flex h-10 w-10 items-center justify-center rounded bg-brand-red text-lg font-bold text-white">W</span>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">Wings Admin</h1>
        <p className="mt-1 text-sm text-brand-muted">Sign in to manage orders, customers and products.</p>

        <label htmlFor="password" className="mb-1.5 mt-6 block text-sm font-medium">Password</label>
        <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus aria-invalid={!!error} className={`${inputClass} h-11`} />
        {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
        {DEMO_PASSWORD && !error && <p className="mt-2 text-sm text-brand-muted">Demo: the password is already filled in.</p>}

        <Button type="submit" kind="primary" disabled={loading} className="mt-5 h-11 w-full">{loading ? "Signing in…" : "Sign in"}</Button>
      </form>
    </main>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
