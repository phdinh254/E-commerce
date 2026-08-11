"use client";

import Link from "next/link";
import { Menu, ShoppingBag } from "lucide-react";
import { useTranslations } from "next-intl";
import { Container } from "@/components/layout/container";
import { SearchBox } from "@/components/commerce/search-box";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/lib/auth/auth-provider";
import { useCart } from "@/lib/hooks/use-cart";
import { cn } from "@/lib/utils";
import { SenLogo } from "@/components/layout/sen-logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";

type NavigationItem =
  | { href: string; message: "products" | "orders" }
  | { href: string; label: string };

const navigation: NavigationItem[] = [
  { href: "/products", message: "products" },
  { href: "/products?category=am-thanh", label: "Âm thanh" },
  { href: "/products?category=khong-gian-lam-viec", label: "Góc làm việc" },
  { href: "/account/orders", message: "orders" },
];

function BrandMark() {
  const accessibility = useTranslations("Accessibility");
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2 rounded-lg" aria-label={accessibility("home")}>
      <SenLogo size={36} />
      <span className="hidden text-base font-semibold tracking-[-0.02em] sm:block">SEN</span>
    </Link>
  );
}

function MobileAccountLinks() {
  const t = useTranslations("Navigation");
  const { user, status, logout } = useAuth();

  if (status !== "authenticated" || !user) {
    return (
      <>
        <Link href="/login" className="rounded-lg px-3 py-3 text-base font-medium hover:bg-muted">{t("signIn")}</Link>
        <Link href="/register" className="rounded-lg px-3 py-3 text-base font-medium hover:bg-muted">{t("signUp")}</Link>
      </>
    );
  }

  return (
    <>
      <Link href="/account" className="rounded-lg px-3 py-3 text-base font-medium hover:bg-muted">{t("account")}</Link>
      {user.role === "ADMIN" ? (
        <Link href="/admin" className="rounded-lg px-3 py-3 text-base font-medium hover:bg-muted">{t("admin")}</Link>
      ) : null}
      <button
        type="button"
        onClick={() => void logout()}
        className="rounded-lg px-3 py-3 text-left text-base font-medium text-destructive hover:bg-muted"
      >
        {t("signOut")}
      </button>
    </>
  );
}

export function CartLink() {
  const accessibility = useTranslations("Accessibility");
  const { status } = useAuth();
  // Shares the exact same query key as the Cart page's useCart() — TanStack
  // Query dedupes this into a single in-flight request, no duplicate fetch
  // between header and page.
  const cartQuery = useCart();
  const totalQuantity = status === "authenticated" ? (cartQuery.data?.totalQuantity ?? 0) : 0;
  const showBadge = status === "authenticated" && totalQuantity > 0;
  const badgeLabel = totalQuantity > 99 ? "99+" : String(totalQuantity);
  const ariaLabel = showBadge ? accessibility("cartItems", { count: totalQuantity }) : accessibility("cart");

  return (
    <Link href="/cart" aria-label={ariaLabel} className={cn(buttonVariants({ variant: "ghost", size: "icon-lg" }), "relative")}>
      <ShoppingBag aria-hidden="true" />
      {showBadge ? (
        <span className="absolute right-0.5 top-0.5 grid size-4 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground" aria-hidden="true">
          {badgeLabel}
        </span>
      ) : null}
    </Link>
  );
}

export function SiteHeader() {
  const t = useTranslations("Navigation");
  const accessibility = useTranslations("Accessibility");
  const labelFor = (item: NavigationItem) => "message" in item ? t(item.message) : item.label;
  return (
    <>
      <div className="bg-primary px-4 py-2 text-center text-xs font-medium text-primary-foreground sm:text-sm">
        {t("shippingBanner")}
      </div>
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
        <Container className="flex h-16 items-center gap-3 lg:h-[72px]">
          <BrandMark />
          <nav className="ml-4 hidden items-center gap-1 lg:flex" aria-label={accessibility("mainNavigation")}>
            {navigation.map((item) => (
              <Link key={item.href} href={item.href} className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">{labelFor(item)}</Link>
            ))}
          </nav>
          <SearchBox compact className="mx-auto hidden max-w-md xl:flex" />
          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitcher className="hidden lg:flex" />
            <ThemeToggle />
            <UserMenu />
            <CartLink />
            <Sheet>
              <SheetTrigger aria-label={accessibility("openMenu")} className={cn(buttonVariants({ variant: "ghost", size: "icon-lg" }), "lg:hidden")}><Menu aria-hidden="true" /></SheetTrigger>
              <SheetContent side="right" className="w-[min(88vw,380px)]">
                <SheetHeader>
                  <SheetTitle>{t("menuTitle")}</SheetTitle>
                  <SheetDescription>{t("menuDescription")}</SheetDescription>
                </SheetHeader>
                <div className="px-4"><SearchBox /></div>
                <div className="px-4 lg:hidden"><LanguageSwitcher /></div>
                <nav className="grid gap-1 px-4" aria-label={accessibility("mobileNavigation")}>
                  {navigation.map((item) => <Link key={item.href} href={item.href} className="rounded-lg px-3 py-3 text-base font-medium hover:bg-muted">{labelFor(item)}</Link>)}
                  <MobileAccountLinks />
                </nav>
              </SheetContent>
            </Sheet>
          </div>
        </Container>
        <Container className="pb-3 xl:hidden"><SearchBox compact /></Container>
      </header>
    </>
  );
}
