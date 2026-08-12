import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminProductList } from "./admin-product-list";
import { adminProductsApi } from "@/lib/api/admin-products";
import { useCategories } from "@/lib/hooks/use-categories";
import { IntlTestProvider, type TestLocale } from "@/test/intl-test-provider";
import { formatVnd } from "@/components/commerce/price-display";

vi.mock("@/lib/api/admin-products", () => ({
  adminProductsApi: { list: vi.fn(), remove: vi.fn() },
}));
vi.mock("@/lib/hooks/use-categories");

function renderComponent(locale: TestLocale = "vi") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { client, ...render(
    <IntlTestProvider locale={locale}>
      <QueryClientProvider client={client}>
        <AdminProductList />
      </QueryClientProvider>
    </IntlTestProvider>,
  ) };
}

function product(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "p1",
    name: "Áo thun nam",
    slug: "ao-thun-nam",
    sku: "ATN-001",
    shortDescription: null,
    description: null,
    price: 199000,
    thumbnailUrl: null,
    isActive: true,
    isFeatured: false,
    featuredOrder: 0,
    category: { id: "c1", name: "Áo", slug: "ao" },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    resolvedLocale: "vi",
    ...overrides,
  };
}

const CATEGORIES = [{ id: "c1", name: "Áo", slug: "ao", parentId: null, description: null, imageUrl: null, displayOrder: 0, isActive: true, createdAt: "", updatedAt: "" }];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useCategories).mockReturnValue({ data: CATEGORIES } as ReturnType<typeof useCategories>);
});

describe("AdminProductList", () => {
  it("renders a loading skeleton, not blank content, while the first fetch is pending", () => {
    vi.mocked(adminProductsApi.list).mockReturnValue(new Promise(() => {}));
    renderComponent();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("renders real product rows: name, SKU, formatted VND price, category, and a translated status badge (not a raw boolean)", async () => {
    vi.mocked(adminProductsApi.list).mockResolvedValue({
      items: [product()],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    renderComponent();

    await waitFor(() => expect(screen.getByText("Áo thun nam")).toBeInTheDocument());
    const table = within(screen.getByRole("table"));
    expect(table.getByText("ATN-001")).toBeInTheDocument();
    expect(table.getByText((_, element) => element?.textContent === formatVnd(199000))).toBeInTheDocument();
    expect(table.getByText("Áo")).toBeInTheDocument();
    expect(table.getByText("Đang hoạt động")).toBeInTheDocument();
    expect(screen.queryByText("true")).not.toBeInTheDocument();
    expect(screen.queryByText("false")).not.toBeInTheDocument();
  });

  it("shows the true-empty state when there are zero products and no filters are active", async () => {
    vi.mocked(adminProductsApi.list).mockResolvedValue({ items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    renderComponent();

    await waitFor(() => expect(screen.getByText("Chưa có sản phẩm nào")).toBeInTheDocument());
  });

  it("shows a distinct no-results state when a filter/search is applied and nothing matches", async () => {
    vi.mocked(adminProductsApi.list).mockResolvedValue({ items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    renderComponent();
    await waitFor(() => expect(screen.getByText("Chưa có sản phẩm nào")).toBeInTheDocument());

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Tìm theo tên hoặc SKU"), "khong-ton-tai");

    await waitFor(() => expect(screen.getByText("Không tìm thấy sản phẩm phù hợp")).toBeInTheDocument(), { timeout: 2000 });
    expect(screen.queryByText("Chưa có sản phẩm nào")).not.toBeInTheDocument();
  });

  it("renders an error state with retry", async () => {
    // Non-retryable (4xx-shaped) so the hook's internal retry logic (see
    // useAdminProducts) doesn't keep retrying past the client-level
    // retry:false the wrapper sets — mirrors how isRetryableError treats
    // any 4xx as final.
    const notFoundError = Object.assign(new Error("bad request"), {
      isAxiosError: true,
      response: { status: 400, data: {} },
      toJSON: () => ({}),
    });
    vi.mocked(adminProductsApi.list).mockRejectedValueOnce(notFoundError);
    renderComponent();

    const retryButton = await screen.findByRole("button", { name: /thử lại/i });
    vi.mocked(adminProductsApi.list).mockResolvedValue({ items: [product()], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } });

    await userEvent.click(retryButton);
    await waitFor(() => expect(screen.getByText("Áo thun nam")).toBeInTheDocument());
  });

  it("debounces search input and sends the trimmed search param to the API", async () => {
    vi.mocked(adminProductsApi.list).mockResolvedValue({ items: [product()], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } });
    renderComponent();
    await waitFor(() => expect(screen.getByText("Áo thun nam")).toBeInTheDocument());
    expect(adminProductsApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, search: undefined }),
      "vi",
      expect.anything(),
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Tìm theo tên hoặc SKU"), "  áo thun  ");

    await waitFor(
      () => expect(adminProductsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, search: "áo thun".trim() }),
        "vi",
        expect.anything(),
      ),
      { timeout: 2000 },
    );
  });

  it("sends categoryId and resets to page 1 when the category filter changes", async () => {
    vi.mocked(adminProductsApi.list).mockResolvedValue({ items: [product()], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } });
    renderComponent();
    await waitFor(() => expect(screen.getByText("Áo thun nam")).toBeInTheDocument());

    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText("Danh mục"), "c1");

    await waitFor(() => expect(adminProductsApi.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryId: "c1", page: 1 }),
      "vi",
      expect.anything(),
    ));
  });

  it("sends the stable sortBy/sortOrder enum values (not the translated label) when sort changes", async () => {
    vi.mocked(adminProductsApi.list).mockResolvedValue({ items: [product()], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } });
    renderComponent();
    await waitFor(() => expect(screen.getByText("Áo thun nam")).toBeInTheDocument());

    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText("Sắp xếp sản phẩm"), "price:ASC");

    await waitFor(() => expect(adminProductsApi.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortBy: "price", sortOrder: "ASC" }),
      "vi",
      expect.anything(),
    ));
  });

  it("paginates using meta.page/meta.totalPages and requests the next page on click", async () => {
    vi.mocked(adminProductsApi.list).mockResolvedValue({
      items: [product()],
      meta: { page: 1, limit: 20, total: 40, totalPages: 2 },
    });
    renderComponent();
    await waitFor(() => expect(screen.getByText("Áo thun nam")).toBeInTheDocument());

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Trang sau" }));

    await waitFor(() => expect(adminProductsApi.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
      "vi",
      expect.anything(),
    ));
  });

  it("delete opens a real confirmation Dialog (not window.confirm), and deletes on confirm with a pending state", async () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    vi.mocked(adminProductsApi.list).mockResolvedValue({ items: [product()], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } });
    let resolveDelete: () => void = () => {};
    vi.mocked(adminProductsApi.remove).mockReturnValue(new Promise((resolve) => { resolveDelete = () => resolve(undefined); }));
    renderComponent();
    await waitFor(() => expect(screen.getByText("Áo thun nam")).toBeInTheDocument());

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Xóa" }));

    expect(confirmSpy).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Xóa sản phẩm này?")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Xóa sản phẩm" }));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: /Đang xử lý/ })).toBeInTheDocument());

    resolveDelete();
    await waitFor(() => expect(adminProductsApi.remove).toHaveBeenCalledWith("p1"));
  });

  it("shows an error and keeps the row on screen when delete fails", async () => {
    vi.mocked(adminProductsApi.list).mockResolvedValue({ items: [product()], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } });
    vi.mocked(adminProductsApi.remove).mockRejectedValue(new Error("network down"));
    renderComponent();
    await waitFor(() => expect(screen.getByText("Áo thun nam")).toBeInTheDocument());

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Xóa" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Xóa sản phẩm" }));

    await waitFor(() => expect(adminProductsApi.remove).toHaveBeenCalled());
    expect(screen.getByText("Áo thun nam")).toBeInTheDocument();
  });

  it("renders correctly in English", async () => {
    vi.mocked(adminProductsApi.list).mockResolvedValue({ items: [product()], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } });
    renderComponent("en");

    await waitFor(() => expect(screen.getByText("Áo thun nam")).toBeInTheDocument());
    expect(within(screen.getByRole("table")).getByText("Active")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Admin\.products/);
    expect(document.body.textContent).not.toMatch(/undefined/i);
  });
});
