"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type RegisterFormProps = {
  onSwitchToLogin?: () => void;
  onSuccess?: () => void;
};

export default function RegisterForm({ onSwitchToLogin }: RegisterFormProps) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const email = String(formData.get("email"));
    const password = String(formData.get("password"));

    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    const json = await res.json();
    setLoading(false);

    if (!res.ok) {
      setError(json.error ?? "Something went wrong. Please try again.");
      return;
    }

    setDone(true);
  }

  if (done) {
    return (
      <div className="space-y-3 px-6 pb-6">
        <div className="rounded-md border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Check your inbox — we sent you a confirmation link. Click it to activate your account, then log in.
        </div>
        <div className="text-center">
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            Back to log in
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 px-6 pb-6">
      {error ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      ) : null}

      {/* Email */}
      <div className="space-y-2">
        <label className="text-xs font-medium">Email</label>
        <Input
          name="email"
          type="email"
          placeholder="you@company.com"
          autoComplete="email"
          required
        />
      </div>

      {/* Password */}
      <div className="space-y-2">
        <label className="text-xs font-medium">Password</label>
        <Input
          name="password"
          type="password"
          placeholder="••••••••"
          autoComplete="new-password"
          minLength={8}
          required
        />
        <div className="text-[11px] text-muted-foreground">Min 8 characters.</div>
      </div>

      <Button type="submit" disabled={loading} className="w-full">
        {loading ? "Creating account…" : "Create account"}
      </Button>

      {/* Switch */}
      <div className="flex justify-center gap-2 pt-1 text-xs">
        <span className="text-muted-foreground">Already have an account?</span>
        <button
          type="button"
          onClick={onSwitchToLogin}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Log in
        </button>
      </div>
    </form>
  );
}




