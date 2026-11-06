import type { Metadata } from "next";
import { safeNextPath } from "@/lib/auth/redirect";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";
import { getCurrentUser } from "@/lib/auth/guards";

export async function generateMetadata({ params }: PageProps<"/[locale]/register">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth.register" });
  return { title: t("title"), robots: { index: false } };
}

export default async function RegisterPage({ params, searchParams }: PageProps<"/[locale]/register">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const nextParam = (await searchParams).next;
  const next = typeof nextParam === "string" ? safeNextPath(nextParam, "") : "";
  if (await getCurrentUser()) redirect(next || `/${locale}/account`);

  const t = await getTranslations("auth.register");
  return (
    <AuthCard
      title={t("title")}
      subtitle={t("subtitle")}
      footer={
        <>
          {t("hasAccount")}{" "}
          <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-medium text-brand-strong hover:underline">
            {t("toLogin")}
          </Link>
        </>
      }
    >
      <RegisterForm next={next || undefined} />
    </AuthCard>
  );
}
