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

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 72;

export function SignUpForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = name.trim();
    const nextErrors: AuthFieldErrors = {
      name:
        trimmedName.length >= 2 ? undefined : "Use at least 2 characters.",
      email: isEmail(email) ? undefined : "Enter an email you can open.",
      password:
        password.length >= MIN_PASSWORD && password.length <= MAX_PASSWORD
          ? undefined
          : `Use between ${MIN_PASSWORD} and ${MAX_PASSWORD} characters.`,
    };

    setErrors(nextErrors);
    setFormError(null);

    if (nextErrors.name || nextErrors.email || nextErrors.password) return;

    setBusy(true);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          email: email.trim(),
          password,
        }),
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
      title="Create your account"
      description={
        <>
          Every project gets{" "}
          <span className="highlight">its own space</span>.
        </>
      }
      below={
        <>
          Already have an account? <AuthLink href="/login">Sign in</AuthLink>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Field label="Name" error={errors.name}>
          <TextInput
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Your name"
          />
        </Field>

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

        <Field
          label="Password"
          error={errors.password}
          hint={`At least ${MIN_PASSWORD} characters.`}
        >
          <PasswordInput
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>

        <FormError message={formError} />

        <SubmitButton busy={busy} busyLabel="Creating your account">
          Create account
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
