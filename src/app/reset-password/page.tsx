import type { Metadata } from "next";
import Link from "next/link";
import BrandMark from "@/components/ui/BrandMark";
import SkipLink from "@/components/ui/SkipLink";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Reset password",
  description: "Choose a new password for your SkillGRID account.",
};

export default function ResetPasswordPage() {
  return (
    <div className="auth-bg relative flex min-h-dvh flex-col overflow-x-clip">
      <SkipLink />
      <div
        aria-hidden
        className="grid-motif pointer-events-none absolute inset-x-0 top-0 h-[420px]"
      />

      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-center px-6 py-6">
        <Link href="/" aria-label="SkillGRID home" className="inline-flex">
          <span className="display flex items-center gap-2 text-xl text-ink">
            <BrandMark />
            <span>
              Skill<span className="text-teal-700">GRID</span>
            </span>
          </span>
        </Link>
      </header>

      <main
        id="main"
        className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-12 pt-2 sm:px-6"
      >
        <div className="rounded-xl border border-line bg-surface p-6 shadow-[var(--shadow-panel)] sm:p-8">
          <ResetPasswordForm />
        </div>
        <p className="mt-6 text-center text-xs text-ink3">
          Direct 1:1 skill exchange. No credits, no crowds.
        </p>
      </main>
    </div>
  );
}
