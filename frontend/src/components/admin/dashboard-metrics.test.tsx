import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DashboardMetrics } from "./dashboard-metrics";
import { adminApi } from "@/lib/api/admin";
import { IntlTestProvider, type TestLocale } from "@/test/intl-test-provider";

vi.mock("@/lib/api/admin", () => ({ adminApi: { getDashboardMetrics: vi.fn() } }));

function renderComponent(locale: TestLocale = "vi") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <IntlTestProvider locale={locale}>
      <QueryClientProvider client={client}>
        <DashboardMetrics />
      </QueryClientProvider>
    </IntlTestProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

const metrics = {
  totalProducts: 12345,
  activeProducts: 9000,
  inactiveProducts: 0,
  featuredProducts: 42,
};

describe("DashboardMetrics", () => {
  it("renders skeleton cards while loading, not blank or mock content", () => {
    vi.mocked(adminApi.getDashboardMetrics).mockReturnValue(new Promise(() => {}));
    renderComponent();
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByText("12.345")).not.toBeInTheDocument();
  });

  it("renders all 4 real metric numbers, including a genuine 0 rendered as '0'", async () => {
    vi.mocked(adminApi.getDashboardMetrics).mockResolvedValue(metrics);
    renderComponent();

    const expected = new Intl.NumberFormat("vi").format(12345);
    await waitFor(() => expect(screen.getByText(expected)).toBeInTheDocument());
    expect(screen.getByText(new Intl.NumberFormat("vi").format(9000))).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
    expect(screen.getByText(new Intl.NumberFormat("vi").format(42))).toBeInTheDocument();
  });

  it("formats large numbers via Intl.NumberFormat rather than a raw concatenated string", async () => {
    vi.mocked(adminApi.getDashboardMetrics).mockResolvedValue(metrics);
    renderComponent();

    const expected = new Intl.NumberFormat("vi").format(12345);
    await waitFor(() => expect(screen.getByText(expected)).toBeInTheDocument());
    expect(screen.queryByText("12345")).not.toBeInTheDocument();
  });

  it("renders an error state with a retry button that refetches on click", async () => {
    vi.mocked(adminApi.getDashboardMetrics).mockRejectedValueOnce(new Error("network down"));
    renderComponent();

    const retryButton = await screen.findByRole("button", { name: /thử lại/i });
    vi.mocked(adminApi.getDashboardMetrics).mockResolvedValue(metrics);

    await userEvent.click(retryButton);

    await waitFor(() => expect(adminApi.getDashboardMetrics).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByText(new Intl.NumberFormat("vi").format(12345))).toBeInTheDocument(),
    );
  });

  it("renders quick links to the product list and product creation routes", async () => {
    vi.mocked(adminApi.getDashboardMetrics).mockResolvedValue(metrics);
    renderComponent();

    await waitFor(() => expect(screen.getAllByRole("link").length).toBeGreaterThan(0));
    expect(screen.getByRole("link", { name: "Xem danh sách sản phẩm" })).toHaveAttribute(
      "href",
      "/admin/products",
    );
    expect(screen.getByRole("link", { name: "Tạo sản phẩm" })).toHaveAttribute(
      "href",
      "/admin/products/new",
    );
  });

  it("renders correctly in English (no raw translation keys or undefined)", async () => {
    vi.mocked(adminApi.getDashboardMetrics).mockResolvedValue(metrics);
    renderComponent("en");

    await waitFor(() => expect(screen.getByText("Total products")).toBeInTheDocument());
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Inactive")).toBeInTheDocument();
    expect(screen.getByText("Featured products")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View product list" })).toHaveAttribute(
      "href",
      "/admin/products",
    );
    expect(screen.getByRole("link", { name: "Create product" })).toHaveAttribute(
      "href",
      "/admin/products/new",
    );
    expect(document.body.textContent).not.toMatch(/undefined/i);
    expect(document.body.textContent).not.toMatch(/Admin\.dashboard/);
  });

  it("does not render a raw translation key or undefined anywhere while loaded", async () => {
    vi.mocked(adminApi.getDashboardMetrics).mockResolvedValue(metrics);
    renderComponent();

    await waitFor(() => expect(screen.getByText("Tổng số sản phẩm")).toBeInTheDocument());
    expect(document.body.textContent).not.toMatch(/undefined/i);
    expect(document.body.textContent).not.toMatch(/Admin\.dashboard/);
  });
});
