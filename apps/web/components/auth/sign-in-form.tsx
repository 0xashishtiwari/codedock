"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import {
  AuthLink,
  AuthShell,
  Field,
  FormError,
  isEmail,
  parseAuthError,
  PasswordInput,
  SubmitButton,
  TextInput,
  type AuthFieldErrors,
} from "./auth-shell";

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: AuthFieldErrors = {
      email: isEmail(email) ? undefined : "Enter the email you signed up with.",
      password: password ? undefined : "Enter your password.",
    };

    setErrors(nextErrors);
    setFormError(null);

    if (nextErrors.email || nextErrors.password) return;

    setBusy(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const parsed = parseAuthError(payload);
        setErrors(parsed.fields);
        setFormError(parsed.message);
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch {
      setFormError(
        "We could not reach the server. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      description={
        <>
          Sign in to reach{" "}
          <span className="highlight">your workspaces</span>.
        </>
      }
      below={
        <>
          New here? <AuthLink href="/register">Create an account</AuthLink>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Field label="Email" error={errors.email}>
          <TextInput
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </Field>

        <Field label="Password" error={errors.password}>
          <PasswordInput
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>

        <FormError message={formError} />

        <SubmitButton busy={busy} busyLabel="Signing in">
          Sign in
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
