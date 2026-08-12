import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminLayout from "./layout";
import { useAuth } from "@/lib/auth/auth-provider";
import { IntlTestProvider } from "@/test/intl-test-provider";

const replaceMock = vi.fn();
const pushMock = vi.fn();
let pathnameMock = "/admin";

vi.mock("@/lib/auth/auth-provider", () => ({
  useAuth: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: pushMock }),
  usePathname: () => pathnameMock,
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  pathnameMock = "/admin";
});

const adminUser = {
  id: "u1",
  email: "admin@example.com",
  fullName: "Ngọc Anh",
  role: "ADMIN" as const,
  status: "ACTIVE" as const,
};

const customerUser = {
  id: "u2",
  email: "khach@example.com",
  fullName: "Khách Hàng",
  role: "CUSTOMER" as const,
  status: "ACTIVE" as const,
};

function renderLayout(children: React.ReactNode = <div>Admin content</div>) {
  return render(
    <IntlTestProvider>
      <AdminLayout>{children}</AdminLayout>
    </IntlTestProvider>,
  );
}

describe("AdminLayout guard", () => {
  it("shows a loading state and renders no admin content while the session is being restored", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      status: "loading",
      setUser: vi.fn(),
      logout: vi.fn(),
    });
    renderLayout();
    expect(screen.queryByText("Admin content")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("redirects a guest to /login with a safe internal redirect target and renders no admin content", () => {
    pathnameMock = "/admin/products";
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      status: "unauthenticated",
      setUser: vi.fn(),
      logout: vi.fn(),
    });
    renderLayout();
    expect(replaceMock).toHaveBeenCalledWith(
      `/login?redirect=${encodeURIComponent("/admin/products")}`,
    );
    expect(screen.queryByText("Admin content")).not.toBeInTheDocument();
  });

  it("does not allow an open redirect when the pathname is manipulated to an off-site target", () => {
    pathnameMock = "//evil.com";
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      status: "unauthenticated",
      setUser: vi.fn(),
      logout: vi.fn(),
    });
    renderLayout();
    expect(replaceMock).toHaveBeenCalledWith(
      `/login?redirect=${encodeURIComponent("/account")}`,
    );
    const [[calledWith]] = replaceMock.mock.calls;
    expect(calledWith).not.toContain("evil.com");
  });

  it("shows an unauthorized message for an authenticated non-admin user, with no redirect and no admin nav", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: customerUser,
      status: "authenticated",
      setUser: vi.fn(),
      logout: vi.fn(),
    });
    renderLayout();
    expect(screen.getByText("Bạn không có quyền truy cập")).toBeInTheDocument();
    expect(screen.queryByText("Admin content")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Quay lại cửa hàng" })).toHaveAttribute("href", "/");
  });

  it("renders the AdminShell with real user info and trimmed nav for an authenticated admin", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: adminUser,
      status: "authenticated",
      setUser: vi.fn(),
      logout: vi.fn(),
    });
    renderLayout();
    expect(screen.getByText("Admin content")).toBeInTheDocument();
    expect(screen.getAllByText(adminUser.fullName).length).toBeGreaterThan(0);

    const nav = screen.getAllByRole("navigation")[0];
    expect(nav).toHaveTextContent("Tổng quan");
    expect(nav).toHaveTextContent("Sản phẩm");
    expect(nav).not.toHaveTextContent("Danh mục");
    expect(nav).not.toHaveTextContent("Thương hiệu");
    expect(nav).not.toHaveTextContent("Đơn hàng");
  });

  it("marks Dashboard active on exact /admin", () => {
    pathnameMock = "/admin";
    vi.mocked(useAuth).mockReturnValue({
      user: adminUser,
      status: "authenticated",
      setUser: vi.fn(),
      logout: vi.fn(),
    });
    renderLayout();
    expect(screen.getByRole("link", { name: /Tổng quan/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /Sản phẩm/ })).not.toHaveAttribute("aria-current");
  });

  it("marks Products active on a nested /admin/products path", () => {
    pathnameMock = "/admin/products/new";
    vi.mocked(useAuth).mockReturnValue({
      user: adminUser,
      status: "authenticated",
      setUser: vi.fn(),
      logout: vi.fn(),
    });
    renderLayout();
    expect(screen.getByRole("link", { name: /Sản phẩm/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /Tổng quan/ })).not.toHaveAttribute("aria-current");
  });

  it("calls logout() from useAuth when the logout menu item is activated", async () => {
    const logoutMock = vi.fn().mockResolvedValue({ serverRevoked: true });
    vi.mocked(useAuth).mockReturnValue({
      user: adminUser,
      status: "authenticated",
      setUser: vi.fn(),
      logout: logoutMock,
    });
    renderLayout();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Menu tài khoản của Ngọc Anh/ }));
    const logoutItem = await screen.findByText("Đăng xuất", {}, { timeout: 3000 });
    await user.click(logoutItem);
    expect(logoutMock).toHaveBeenCalled();
  });

  it("renders the language switcher in the admin header", () => {
    vi.mocked(useAuth).mockReturnValue({
      user: adminUser,
      status: "authenticated",
      setUser: vi.fn(),
      logout: vi.fn(),
    });
    renderLayout();
    expect(screen.getByLabelText("Ngôn ngữ")).toBeInTheDocument();
  });
});
