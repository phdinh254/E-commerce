"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { ChevronDown, LayoutDashboard, LogOut, Menu, PackageSearch, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { SenLogo } from "@/components/layout/sen-logo";
import { useAuth } from "@/lib/auth/auth-provider";

function initialsOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

function useAdminNavItems() {
  const t = useTranslations("Admin");
  return [
    { href: "/admin", label: t("nav.dashboard"), icon: LayoutDashboard },
    { href: "/admin/products", label: t("nav.products"), icon: ShoppingBag },
  ];
}

function AdminNavigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const t = useTranslations("Admin");
  const navItems = useAdminNavItems();
  return (
    <nav className="grid gap-1" aria-label={t("navLabel")}>
      {navItems.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground/65 hover:bg-sidebar-accent/65 hover:text-sidebar-foreground",
              mobile && "min-h-11",
            )}
          >
            <Icon className="size-[18px]" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("Admin");
  const tNav = useTranslations("Navigation");
  const { user, logout } = useAuth();
  const router = useRouter();

  async function handleLogout() {
    const { serverRevoked } = await logout();
    if (!serverRevoked) {
      toast.error(tNav("signOutConnectionError"));
    } else {
      toast.success(tNav("signedOut"));
    }
    router.push("/");
  }

  const fullName = user?.fullName ?? "";
  const email = user?.email ?? "";

  return (
    <div className="min-h-[100dvh] bg-muted/35 lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 hidden h-[100dvh] border-r bg-sidebar p-4 lg:flex lg:flex-col">
        <Link href="/admin" className="flex items-center gap-2 rounded-xl px-2 py-3">
          <SenLogo size={36} className="bg-sidebar-primary-foreground/10 rounded-xl p-1" />
          <div>
            <p className="font-semibold">{t("brandTitle")}</p>
            <p className="text-xs text-muted-foreground">{t("brandSubtitle")}</p>
          </div>
        </Link>
        <div className="mt-5 flex-1 overflow-y-auto">
          <AdminNavigation />
        </div>
        <Link
          href="/"
          className="mt-4 flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
        >
          <PackageSearch className="size-[18px]" aria-hidden="true" />
          {t("backToStore")}
        </Link>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <Sheet>
            <SheetTrigger
              aria-label={t("openMobileNav")}
              className={cn(buttonVariants({ variant: "ghost", size: "icon-lg" }), "lg:hidden")}
            >
              <Menu aria-hidden="true" />
            </SheetTrigger>
            <SheetContent side="left" className="w-[min(88vw,340px)]">
              <SheetHeader>
                <SheetTitle>{t("mobileNavTitle")}</SheetTitle>
                <SheetDescription>{t("mobileNavDescription")}</SheetDescription>
              </SheetHeader>
              <div className="px-4">
                <AdminNavigation mobile />
              </div>
            </SheetContent>
          </Sheet>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{t("headerTitle")}</p>
            <p className="hidden text-xs text-muted-foreground sm:block">{t("headerSubtitle")}</p>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitcher className="hidden sm:flex" />
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={t("userMenu.label", { name: fullName })}
                className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "gap-2")}
              >
                <span className="grid size-7 place-items-center rounded-lg bg-accent text-xs font-bold">
                  {initialsOf(fullName)}
                </span>
                <span className="hidden sm:block">{fullName}</span>
                <ChevronDown className="size-3.5" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{email}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem render={<Link href="/" />}>{t("backToStore")}</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={handleLogout}>
                    <LogOut aria-hidden="true" />
                    {t("userMenu.logout")}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
