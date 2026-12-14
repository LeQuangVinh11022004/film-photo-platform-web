import { AuthPageLayout } from "@/shared/components/AuthPageLayout";
import { ResetPasswordForm } from "@/shared/components/PasswordRecoveryForms";

export default function ResetPasswordPage() {
  return (
    <AuthPageLayout
      title="Reset your password"
      description="Enter your email, the 6-digit OTP sent to your inbox, and your new password."
      backgroundImage="/images/auth/reset-password.jpg"
    >
      <ResetPasswordForm />
    </AuthPageLayout>
  );
}
