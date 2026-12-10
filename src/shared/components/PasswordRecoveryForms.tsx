"use client";

import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import axios from "axios";
import { Eye, EyeOff } from "lucide-react";
import { forgotPassword, resetPassword } from "@/features/admin-auth/api";

function extractError(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: string } | undefined)?.message;
    return message ?? (error.response ? fallback : "Cannot reach the server. Make sure the backend is running.");
  }
  return error instanceof Error ? error.message : fallback;
}

const inputClassName =
  "mt-2 h-13 w-full rounded-[10px] border border-white/35 bg-white/65 px-4 text-base font-normal text-[#171715] outline-none transition backdrop-blur-sm focus:border-[#2e6b46] focus:ring-2 focus:ring-[#2e6b46]/20 placeholder:text-[#70706b]";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setMessage("");
    setSubmitting(true);
    try {
      const response = await forgotPassword({ email: email.trim() });
      setMessage(
        response.message || "If an account exists for this email, a password reset link will be sent.",
      );
    } catch (err) {
      setError(extractError(err, "Unable to send password reset link. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <label htmlFor="forgot-email" className="block text-sm font-semibold text-[#3b3b38]">
        Email
        <input
          id="forgot-email"
          type="email"
          autoComplete="email"
          required
          maxLength={255}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Enter your account email"
          className={inputClassName}
        />
      </label>
      {message && (
        <p role="status" className="rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={submitting}
        className="h-13 w-full rounded-[10px] bg-[#111110]/85 px-5 text-base font-semibold text-white transition-colors hover:bg-[#33332f]/90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Sending link..." : "Send reset link"}
      </button>
    </form>
  );
}

function ResetPasswordFormInner() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") ?? "";
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setMessage("");

    const trimmedToken = token.trim();
    if (!trimmedToken) {
      setError("Missing password reset token. Open the link from your email or paste the token below.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await resetPassword({ token: trimmedToken, newPassword });
      setMessage(
        response.message || "Password reset successful. You can now sign in with your new password.",
      );
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(extractError(err, "The reset link is invalid, expired, or has already been used."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      {!initialToken && (
        <label htmlFor="reset-token" className="block text-sm font-semibold text-[#3b3b38]">
          Reset token
          <input
            id="reset-token"
            type="text"
            required
            maxLength={4096}
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="Paste reset token from your email"
            className={inputClassName}
          />
        </label>
      )}
      <div>
        <label htmlFor="reset-new-password" className="block text-sm font-semibold text-[#3b3b38]">
          New password
        </label>
        <div className="relative mt-2">
          <input
            id="reset-new-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            placeholder="At least 8 characters"
            className="h-13 w-full rounded-[10px] border border-white/35 bg-white/65 px-4 pr-12 text-base font-normal text-[#171715] outline-none transition backdrop-blur-sm focus:border-[#2e6b46] focus:ring-2 focus:ring-[#2e6b46]/20 placeholder:text-[#70706b]"
          />
          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((visible) => !visible)}
            className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-[#696965] hover:bg-black/5"
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>
      <label htmlFor="reset-confirm-password" className="block text-sm font-semibold text-[#3b3b38]">
        Confirm new password
        <input
          id="reset-confirm-password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          placeholder="Re-enter your new password"
          className={inputClassName}
        />
      </label>
      {message && (
        <div role="status" className="space-y-2 rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <p>{message}</p>
          <Link href="/login" className="inline-block font-semibold underline decoration-[#9dbba5] underline-offset-4">
            Go to sign in
          </Link>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={submitting}
        className="h-13 w-full rounded-[10px] bg-[#111110]/85 px-5 text-base font-semibold text-white transition-colors hover:bg-[#33332f]/90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Updating password..." : "Reset password"}
      </button>
      <p className="text-center text-sm text-[#696965]">
        <Link href="/login" className="font-semibold text-[#171715] underline decoration-[#9dbba5] underline-offset-4 hover:text-[#245738]">
          Return to sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  return (
    <Suspense fallback={<p className="text-center text-sm text-[#555550]">Loading…</p>}>
      <ResetPasswordFormInner />
    </Suspense>
  );
}
