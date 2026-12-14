"use client";

import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import axios from "axios";
import { Eye, EyeOff } from "lucide-react";
import { forgotPassword, resetPassword } from "@/features/admin-auth/api";

function extractError(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string; errors?: Record<string, string[]> }
      | undefined;
    if (data?.message) return data.message;
    if (data?.errors) {
      const firstError = Object.values(data.errors).flat()[0];
      if (firstError) return firstError;
    }
    return error.response
      ? fallback
      : "Cannot reach the server. Make sure the backend is running.";
  }
  return error instanceof Error ? error.message : fallback;
}

const inputClassName =
  "mt-2 h-13 w-full rounded-[10px] border border-white/35 bg-white/65 px-4 text-base font-normal text-[#171715] outline-none transition backdrop-blur-sm focus:border-[#2e6b46] focus:ring-2 focus:ring-[#2e6b46]/20 placeholder:text-[#70706b]";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_PATTERN = /^\d{6}$/;

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setMessage("");

    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await forgotPassword({ email: trimmedEmail });
      setSubmittedEmail(trimmedEmail);
      setMessage(
        response.message ||
          "If an account exists for this email, a password reset code will be sent.",
      );
    } catch (err) {
      setError(
        extractError(
          err,
          "Unable to send password reset code. Please try again.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  const resetHref = submittedEmail
    ? `/reset-password?email=${encodeURIComponent(submittedEmail)}`
    : "/reset-password";

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <label
        htmlFor="forgot-email"
        className="block text-sm font-semibold text-[#3b3b38]"
      >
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
        <div
          role="status"
          className="space-y-2.5 rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <p>{message}</p>
          <Link
            href={resetHref}
            className="inline-flex items-center justify-center rounded-lg bg-[#2e6b46] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#245738]"
          >
            Enter 6-digit OTP to reset password
          </Link>
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={submitting}
        className="h-13 w-full rounded-[10px] bg-[#111110]/85 px-5 text-base font-semibold text-white transition-colors hover:bg-[#33332f]/90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Sending code..." : "Send reset code"}
      </button>
      <p className="text-center text-sm text-[#696965]">
        Already have a 6-digit code?{" "}
        <Link
          href={resetHref}
          className="font-semibold text-[#171715] underline decoration-[#9dbba5] underline-offset-4 hover:text-[#245738]"
        >
          Reset password
        </Link>
      </p>
    </form>
  );
}

function ResetPasswordFormInner() {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") ?? "";
  const initialOtp = (searchParams.get("otp") ?? "").replace(/\D/g, "").slice(0, 6);

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState(initialOtp);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleResendCode() {
    if (resending || submitting) return;
    setError("");
    setResendMessage("");
    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError("Enter your account email first to request a new OTP code.");
      return;
    }

    setResending(true);
    try {
      const response = await forgotPassword({ email: trimmedEmail });
      setResendMessage(
        response.message ||
          "If an account exists for this email, a new password reset code will be sent.",
      );
    } catch (err) {
      setError(
        extractError(err, "Unable to resend the OTP code. Please try again."),
      );
    } finally {
      setResending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setMessage("");
    setResendMessage("");

    const trimmedEmail = email.trim();
    const cleanedOtp = otp.replace(/\D/g, "").trim();

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError("Please enter a valid account email.");
      return;
    }
    if (!OTP_PATTERN.test(cleanedOtp)) {
      setError("Please enter the 6-digit OTP code sent to your email.");
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      setError("New password must be between 8 and 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await resetPassword({
        email: trimmedEmail,
        otp: cleanedOtp,
        newPassword,
      });
      setMessage(
        response.message ||
          "Password reset successful. You can now sign in with your new password.",
      );
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(
        extractError(
          err,
          "The OTP is invalid, expired, or has already been used.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <label
        htmlFor="reset-email"
        className="block text-sm font-semibold text-[#3b3b38]"
      >
        Email
        <input
          id="reset-email"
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

      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="reset-otp"
            className="block text-sm font-semibold text-[#3b3b38]"
          >
            6-digit OTP code
          </label>
          <button
            type="button"
            disabled={resending || submitting}
            onClick={() => void handleResendCode()}
            className="text-xs font-semibold text-[#2e6b46] underline decoration-[#9dbba5] underline-offset-4 hover:text-[#245738] disabled:opacity-50"
          >
            {resending ? "Sending..." : "Resend code"}
          </button>
        </div>
        <input
          id="reset-otp"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          required
          maxLength={6}
          value={otp}
          onChange={(event) =>
            setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
          }
          placeholder="Enter 6-digit code"
          className={`${inputClassName} font-mono tracking-[0.25em]`}
        />
        <p className="mt-1.5 text-xs text-[#696965]">
          The code is valid for 10 minutes and can only be used once.
        </p>
      </div>

      <div>
        <label
          htmlFor="reset-new-password"
          className="block text-sm font-semibold text-[#3b3b38]"
        >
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

      <label
        htmlFor="reset-confirm-password"
        className="block text-sm font-semibold text-[#3b3b38]"
      >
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

      {resendMessage && !message && (
        <p
          role="status"
          className="rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          {resendMessage}
        </p>
      )}
      {message && (
        <div
          role="status"
          className="space-y-2 rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <p>{message}</p>
          <Link
            href="/login"
            className="inline-block font-semibold underline decoration-[#9dbba5] underline-offset-4"
          >
            Go to sign in
          </Link>
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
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
        <Link
          href="/login"
          className="font-semibold text-[#171715] underline decoration-[#9dbba5] underline-offset-4 hover:text-[#245738]"
        >
          Return to sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  return (
    <Suspense
      fallback={<p className="text-center text-sm text-[#555550]">Loading…</p>}
    >
      <ResetPasswordFormInner />
    </Suspense>
  );
}
