"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import axios from "axios";
import { CheckCircle2 } from "lucide-react";
import { AuthPageLayout } from "@/shared/components/AuthPageLayout";
import { registerProvider } from "@/features/admin-auth";
import {
  addError,
  emailError,
  passwordError,
  phoneError,
  requiredText,
  usernameError,
} from "@/shared/utils/validation";

type FieldKey =
  | "fullName"
  | "username"
  | "email"
  | "password"
  | "confirmPassword"
  | "businessName"
  | "phone"
  | "address"
  | "description";

export default function RegisterProviderPage() {
  const [formData, setFormData] = useState({
    fullName: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
    businessName: "",
    phone: "",
    address: "",
    description: "",
  });

  const [currentStep, setCurrentStep] = useState<1 | 2>(1);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState("");
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  function handleFieldChange(field: FieldKey, value: string) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (generalError) {
      setGeneralError("");
    }
  }

  function getFieldClassName(field: FieldKey, isTextarea = false) {
    const hasError = !!fieldErrors[field];
    const base = isTextarea
      ? "mt-2 w-full resize-none rounded-xl px-4 py-3 text-sm font-normal outline-none transition backdrop-blur-sm placeholder:text-[#70706b]"
      : "mt-2 h-12 w-full rounded-xl px-4 text-sm font-normal outline-none transition backdrop-blur-sm placeholder:text-[#70706b]";

    if (hasError) {
      return `${base} border-2 border-red-500 bg-red-50/50 text-[#171715] focus:border-red-600 focus:ring-2 focus:ring-red-200/50`;
    }

    return `${base} border border-white/50 bg-white/70 text-[#171715] focus:border-[#b58a2b] focus:ring-2 focus:ring-[#d6a83f]/20`;
  }

  function validateStep1(): boolean {
    const stepErrors: Partial<Record<FieldKey, string>> = {};

    addError(stepErrors, "fullName", requiredText(formData.fullName, "Full name", { min: 1, max: 150 }));
    addError(stepErrors, "username", usernameError(formData.username));
    addError(stepErrors, "email", emailError(formData.email));
    addError(stepErrors, "password", passwordError(formData.password));
    addError(
      stepErrors,
      "confirmPassword",
      !formData.confirmPassword
        ? "Please confirm your password."
        : formData.password !== formData.confirmPassword
          ? "Passwords do not match."
          : "",
    );

    if (Object.keys(stepErrors).length > 0) {
      setFieldErrors(stepErrors);
      setGeneralError("Please complete all account fields before continuing.");
      return false;
    }

    setFieldErrors({});
    setGeneralError("");
    return true;
  }

  function handleNextStep() {
    if (validateStep1()) {
      setCurrentStep(2);
    }
  }

  function handlePrevStep() {
    setGeneralError("");
    setCurrentStep(1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setGeneralError("");

    // Validate step 1 in case of unexpected state
    if (!validateStep1()) {
      setCurrentStep(1);
      return;
    }

    const clientErrors: Partial<Record<FieldKey, string>> = {};

    addError(clientErrors, "businessName", requiredText(formData.businessName, "Business name", { min: 1, max: 200 }));
    addError(clientErrors, "phone", phoneError(formData.phone, { required: true }));
    addError(clientErrors, "address", requiredText(formData.address, "Business address", { min: 1, max: 500 }));
    addError(clientErrors, "description", requiredText(formData.description, "Business description", { min: 1 }));

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setGeneralError("Please complete the highlighted business fields below.");
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const result = await registerProvider({
        fullName: formData.fullName.trim(),
        username: formData.username.trim(),
        email: formData.email.trim(),
        password: formData.password,
        businessName: formData.businessName.trim(),
        description: formData.description.trim(),
        address: formData.address.trim(),
        phone: formData.phone.trim(),
      });

      // Successful registration returns user object with userId or role: PROVIDER
      if (result?.userId) {
        setShowSuccessModal(true);
        return;
      }

      setGeneralError(result?.message || "Registration failed. Please check your information.");
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data;
        const serverErrors: Partial<Record<FieldKey, string>> = {};

        if (data && typeof data === "object") {
          const errorsObj = (data as { errors?: Record<string, string[]> }).errors;
          if (errorsObj && typeof errorsObj === "object") {
            for (const [key, msgs] of Object.entries(errorsObj)) {
              const msg = Array.isArray(msgs) ? msgs[0] : String(msgs);
              const lowerKey = key.toLowerCase();
              if (lowerKey.includes("username")) serverErrors.username = msg;
              else if (lowerKey.includes("email")) serverErrors.email = msg;
              else if (lowerKey.includes("business")) serverErrors.businessName = msg;
              else if (lowerKey.includes("phone")) serverErrors.phone = msg;
              else if (lowerKey.includes("password")) serverErrors.password = msg;
              else if (lowerKey.includes("location") || lowerKey.includes("address")) serverErrors.address = msg;
              else if (lowerKey.includes("description")) serverErrors.description = msg;
              else if (lowerKey.includes("name")) serverErrors.fullName = msg;
            }
          }

          const apiMessage =
            (data as { message?: string; detail?: string }).message ||
            (data as { detail?: string }).detail ||
            (data as { title?: string }).title;

          if (apiMessage) {
            const lowerMsg = apiMessage.toLowerCase();
            if (lowerMsg.includes("username")) serverErrors.username = apiMessage;
            else if (lowerMsg.includes("email")) serverErrors.email = apiMessage;
            else if (lowerMsg.includes("phone")) serverErrors.phone = apiMessage;
            else if (lowerMsg.includes("password")) serverErrors.password = apiMessage;
            else if (lowerMsg.includes("address")) serverErrors.address = apiMessage;
          }

          if (Object.keys(serverErrors).length > 0) {
            setFieldErrors(serverErrors);
            if (serverErrors.username || serverErrors.email || serverErrors.password || serverErrors.fullName) {
              setCurrentStep(1);
            }
          }

          setGeneralError(
            apiMessage ||
              (Object.values(serverErrors)[0] ??
                (err.response
                  ? "Registration failed. Please check the highlighted fields."
                  : "Cannot reach the server. Make sure the backend is running."))
          );
        } else if (typeof data === "string" && data.trim()) {
          const lower = data.toLowerCase();
          if (lower.includes("email")) {
            serverErrors.email = data;
            setCurrentStep(1);
          }
          if (Object.keys(serverErrors).length > 0) setFieldErrors(serverErrors);
          setGeneralError(data);
        } else {
          setGeneralError(
            err.response
              ? "Registration failed. Please check your information."
              : "Cannot reach the server. Make sure the backend is running."
          );
        }
      } else {
        setGeneralError("Registration failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <AuthPageLayout
        title="Register as Provider"
        description="Set up your workspace to list creative spaces, equipment, and packages."
        backgroundImage="/images/auth/register-background.jpg"
        maxWidthClass="max-w-3xl"
        footer={
          <div className="space-y-2 text-center">
            <p>
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-[#171715] underline decoration-[#d6a83f] underline-offset-4 hover:text-[#8c6a20]"
              >
                Sign in
              </Link>
            </p>
          </div>
        }
      >
        {/* Step Wizard Indicator */}
        <div className="mb-8">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className={`flex items-center gap-3 rounded-xl border p-3 sm:p-4 text-left transition-all ${
                currentStep === 1
                  ? "border-[#171715] bg-white/90 shadow-sm"
                  : "border-white/40 bg-white/40 hover:bg-white/60"
              }`}
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                  currentStep === 1
                    ? "bg-[#171715] text-white"
                    : "bg-[#e8e2d4] text-[#171715]"
                }`}
              >
                1
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8a6a21]">Step 1</p>
                <p className="truncate text-xs sm:text-sm font-semibold text-[#171715]">Account Credentials</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (validateStep1()) setCurrentStep(2);
              }}
              className={`flex items-center gap-3 rounded-xl border p-3 sm:p-4 text-left transition-all ${
                currentStep === 2
                  ? "border-[#171715] bg-white/90 shadow-sm"
                  : "border-white/40 bg-white/40 hover:bg-white/60"
              }`}
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                  currentStep === 2
                    ? "bg-[#171715] text-white"
                    : "bg-[#e8e2d4] text-[#70706b]"
                }`}
              >
                2
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8a6a21]">Step 2</p>
                <p className="truncate text-xs sm:text-sm font-semibold text-[#171715]">Business Profile</p>
              </div>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {/* STEP 1: Account Credentials */}
          {currentStep === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label htmlFor="name" className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#3b3b38]">
                  Full name
                  <input
                    id="name"
                    type="text"
                    autoComplete="name"
                    required
                    maxLength={150}
                    value={formData.fullName}
                    onChange={(e) => handleFieldChange("fullName", e.target.value)}
                    placeholder="Enter your full name"
                    className={getFieldClassName("fullName")}
                  />
                  {fieldErrors.fullName ? (
                    <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                      {fieldErrors.fullName}
                    </p>
                  ) : null}
                </label>

                <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#3b3b38]">
                  Email Address
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={255}
                    value={formData.email}
                    onChange={(e) => handleFieldChange("email", e.target.value)}
                    placeholder="Enter your business email"
                    className={getFieldClassName("email")}
                  />
                  {fieldErrors.email ? (
                    <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                      {fieldErrors.email}
                    </p>
                  ) : null}
                </label>
              </div>

              <label htmlFor="username" className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#3b3b38]">
                Username
                <input id="username" type="text" autoComplete="username" required maxLength={50}
                  value={formData.username} onChange={(e) => handleFieldChange("username", e.target.value)}
                  placeholder="Enter your username" className={getFieldClassName("username")} />
                {fieldErrors.username && <p role="alert" className="mt-1 text-xs font-medium text-red-600">{fieldErrors.username}</p>}
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#3b3b38]">
                  Password
                  <input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    required
                    value={formData.password}
                    onChange={(e) => handleFieldChange("password", e.target.value)}
                    placeholder="Min 8 characters"
                    className={getFieldClassName("password")}
                  />
                  {fieldErrors.password ? (
                    <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                      {fieldErrors.password}
                    </p>
                  ) : null}
                </label>

                <label htmlFor="confirm-password" className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#3b3b38]">
                  Confirm password
                  <input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    required
                    value={formData.confirmPassword}
                    onChange={(e) => handleFieldChange("confirmPassword", e.target.value)}
                    placeholder="Re-enter password"
                    className={getFieldClassName("confirmPassword")}
                  />
                  {fieldErrors.confirmPassword ? (
                    <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                      {fieldErrors.confirmPassword}
                    </p>
                  ) : null}
                </label>
              </div>

              {generalError ? (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
                >
                  {generalError}
                </p>
              ) : null}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="flex h-12 w-full items-center justify-center rounded-xl bg-[#171715] px-6 text-sm font-semibold tracking-[0.02em] text-white transition-all hover:bg-[#33332f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171715]"
                >
                  Continue to Business Profile →
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Studio & Business Profile */}
          {currentStep === 2 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label htmlFor="business-name" className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#3b3b38]">
                  Business Name
                  <input
                    id="business-name"
                    type="text"
                    required
                    maxLength={200}
                    value={formData.businessName}
                    onChange={(e) => handleFieldChange("businessName", e.target.value)}
                    placeholder="Your brand or studio name"
                    className={getFieldClassName("businessName")}
                  />
                  {fieldErrors.businessName ? (
                    <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                      {fieldErrors.businessName}
                    </p>
                  ) : null}
                </label>

                <label htmlFor="phone" className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#3b3b38]">
                  Phone number
                  <input
                    id="phone"
                    type="tel"
                    autoComplete="tel"
                    required
                    maxLength={30}
                    value={formData.phone}
                    onChange={(e) => handleFieldChange("phone", e.target.value)}
                    placeholder="e.g. 0901234567"
                    className={getFieldClassName("phone")}
                  />
                  {fieldErrors.phone ? (
                    <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                      {fieldErrors.phone}
                    </p>
                  ) : null}
                </label>
              </div>

              <label htmlFor="location" className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#3b3b38]">
                Studio Location / Address
                <input
                  id="location"
                  type="text"
                  required
                  maxLength={500}
                  value={formData.address}
                  onChange={(e) => handleFieldChange("address", e.target.value)}
                  placeholder="Studio / Business address"
                  className={getFieldClassName("address")}
                />
                {fieldErrors.address ? (
                  <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                    {fieldErrors.address}
                  </p>
                ) : null}
              </label>

              <label htmlFor="description" className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#3b3b38]">
                Description of your business
                <textarea
                  id="description"
                  rows={3}
                  required
                  value={formData.description}
                  onChange={(e) => handleFieldChange("description", e.target.value)}
                  placeholder="Briefly describe your services, spaces, or equipment..."
                  className={getFieldClassName("description", true)}
                />
                {fieldErrors.description ? (
                  <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                    {fieldErrors.description}
                  </p>
                ) : null}
              </label>

              {generalError ? (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
                >
                  {generalError}
                </p>
              ) : null}

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row">
                <button
                  type="button"
                  onClick={handlePrevStep}
                  className="flex h-12 items-center justify-center rounded-xl border border-[#d8d2c8] bg-white/80 px-6 text-sm font-semibold text-[#555] transition hover:bg-white hover:text-[#171715] sm:w-1/3"
                >
                  ← Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex h-12 flex-1 items-center justify-center rounded-xl bg-[#171715] px-6 text-sm font-semibold tracking-[0.02em] text-white transition-all hover:bg-[#33332f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171715] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? "Submitting registration..." : "Complete & Register as Provider"}
                </button>
              </div>
            </div>
          )}
        </form>
      </AuthPageLayout>

      {/* Success Approval Modal */}
      {showSuccessModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="success-modal-title"
        >
          <div
            className="relative w-full max-w-md rounded-2xl border border-[#e8e3d7] bg-white p-7 text-center shadow-[0_25px_60px_rgba(0,0,0,0.25)]"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#ecfdf5] text-[#059669] shadow-inner">
              <CheckCircle2 size={36} strokeWidth={2.2} />
            </div>

            <h2 id="success-modal-title" className="text-xl font-bold tracking-tight text-[#171715] sm:text-2xl">
              Registration Submitted!
            </h2>

            <p className="mt-3 text-base leading-6 text-[#4a4a46]">
              Your registration request has been sent successfully. Please wait for approval.
            </p>

            <div className="mt-4 rounded-xl border border-[#e8e3d7] bg-[#fbfaf7] p-3 text-xs text-[#70706b]">
              Your account status is currently <strong>PENDING</strong>. We will review your application and activate your workspace soon.
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <Link
                href="/"
                className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-[#171715] text-sm font-semibold text-white transition-colors hover:bg-[#33332f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171715]"
              >
                Back to Home Page
              </Link>
              <Link
                href="/login"
                className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-[#d8d2c8] bg-transparent text-xs font-semibold text-[#666560] transition-colors hover:bg-[#f8f6f2] hover:text-[#171715]"
              >
                Go to Sign in
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
