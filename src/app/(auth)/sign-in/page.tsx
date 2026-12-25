"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function SignInPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const { error: authErr } = await authClient.signIn.username({
        username: username.trim().toLowerCase(),
        password,
      });

      if (authErr) {
        setError(authErr.message ?? "Invalid username or password.");
        setLoading(false);
        return;
      }

      window.location.replace("/dashboard");
    } catch(err) {
      setError("Network error while signing in. Check your connection and try again.");
      console.log(err);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <form
        onSubmit={handleSignIn}
        className="w-full max-w-sm bg-surface border border-border rounded-[var(--radius-card)] p-6 space-y-4"
      >
        <div className="space-y-1">
          <span className="inline-block text-[11px] font-semibold uppercase tracking-wide text-accent bg-accent/10 px-2 py-0.5 rounded">
            Sanganer, Bhilwara
          </span>
          <h1 className="text-lg font-semibold text-primary leading-snug">
            Maharana Pratap Gau Upchar Kendra
          </h1>
          <p className="text-xs text-text-secondary">
            Staff sign-in · Contact administrator for credentials
          </p>
        </div>

        {error && (
          <p className="text-xs text-error bg-error/10 border border-error/30 rounded p-2.5">
            {error}
          </p>
        )}

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Username</label>
            <Input
              autoComplete="username"
              placeholder="e.g. admin"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Password</label>
            <Input
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
        </div>

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Signing in…" : "Sign In"}
        </Button>
      </form>
    </div>
  );
}