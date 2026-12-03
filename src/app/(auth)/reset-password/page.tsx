import { AuthPageLayout } from "@/shared/components/AuthPageLayout";
import { ResetPasswordForm } from "@/shared/components/PasswordRecoveryForms";

export default function ResetPasswordPage() {
  return (
    <AuthPageLayout
      title="Set a new password"
      description="Choose a strong new password (at least 8 characters) for your account."
      backgroundImage="/images/auth/reset-password.jpg"
    >
      <ResetPasswordForm />
    </AuthPageLayout>
  );
}
