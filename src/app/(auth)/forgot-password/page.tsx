import Link from "next/link";
import { AuthPageLayout } from "@/shared/components/AuthPageLayout";
import { ForgotPasswordForm } from "@/shared/components/PasswordRecoveryForms";

export default function ForgotPasswordPage() {
  return (
    <AuthPageLayout
      title="Forgot your password?"
      description="Enter your account email and we will send a 6-digit verification code."
      backgroundImage="/images/auth/forgot-password.jpg"
      footer={
        <p>
          Remember your password?{" "}
          <Link href="/login" className="font-semibold text-[#171715] underline decoration-[#9dbba5] underline-offset-4 hover:text-[#245738]">
            Sign in
          </Link>
        </p>
      }
    >
      <ForgotPasswordForm />
    </AuthPageLayout>
  );
}
