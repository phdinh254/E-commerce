"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { AdminShell } from "@/components/admin/admin-shell";
import { useAuth } from "@/lib/auth/auth-provider";
import { getSafeRedirectPath } from "@/lib/auth/safe-redirect";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Auth guard for the whole `/admin` tree. This is UX-only: every real
 * admin endpoint (`ProductsController`'s `create`/`update`/`remove`/
 * `admin` routes) already enforces `@AdminOnly()` server-side via the
 * global `RolesGuard`, so a customer who bypasses this guard (e.g. by
 * calling the API directly) still gets a real 401/403 from the backend.
 * This component only prevents a flash of admin chrome/content in the
 * browser and gives non-admins a clear explanation instead of a dead end.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("Admin");

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace(`/login?redirect=${encodeURIComponent(getSafeRedirectPath(pathname))}`);
    }
  }, [status, router, pathname]);

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-muted/35 p-8">
        <div className="h-40 w-full max-w-md animate-pulse rounded-2xl bg-muted" aria-hidden="true" />
        <span className="sr-only" role="status">
          {t("loading")}
        </span>
      </div>
    );
  }

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-muted/35 p-8">
        <div className="max-w-md text-center">
          <h1 className="text-xl font-semibold">{t("unauthorized.title")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("unauthorized.description")}</p>
          <Link href="/" className={cn(buttonVariants({ variant: "default" }), "mt-6 inline-flex")}>
            {t("unauthorized.backToStore")}
          </Link>
        </div>
      </div>
    );
  }

  return <AdminShell>{children}</AdminShell>;
}
