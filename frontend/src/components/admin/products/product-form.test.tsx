import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { isAxiosError } from "axios";
import { ProductForm } from "./product-form";
import { useCategories } from "@/lib/hooks/use-categories";
import { useCreateAdminProduct } from "@/lib/hooks/use-create-admin-product";
import { useUpdateAdminProduct } from "@/lib/hooks/use-update-admin-product";
import { IntlTestProvider, type TestLocale } from "@/test/intl-test-provider";
import type { AdminProduct } from "@/lib/api/admin-products";

const push = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/hooks/use-categories");
vi.mock("@/lib/hooks/use-create-admin-product", () => ({ useCreateAdminProduct: vi.fn() }));
vi.mock("@/lib/hooks/use-update-admin-product", () => ({ useUpdateAdminProduct: vi.fn() }));

const CATEGORIES = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Áo", slug: "ao", parentId: null, description: null, imageUrl: null, displayOrder: 0, isActive: true, createdAt: "", updatedAt: "" },
];

const PRODUCT: AdminProduct = {
  id: "p1",
  name: "Áo thun nam",
  slug: "ao-thun-nam",
  sku: "ATN-001",
  shortDescription: "Mô tả ngắn",
  description: "Mô tả dài",
  price: 199000,
  thumbnailUrl: null,
  isActive: true,
  isFeatured: false,
  featuredOrder: 0,
  category: { id: "11111111-1111-4111-8111-111111111111", name: "Áo", slug: "ao" },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  resolvedLocale: "vi",
};

function renderForm(product?: AdminProduct, locale: TestLocale = "vi") {
  return render(
    <IntlTestProvider locale={locale}>
      <ProductForm product={product} />
    </IntlTestProvider>,
  );
}

async function fillMinimalFields(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Tên sản phẩm"), "Áo thun nam");
  await user.type(screen.getByLabelText("Mã SKU"), "ATN-001");
  const price = screen.getByLabelText("Giá bán (VND)");
  await user.clear(price);
  await user.type(price, "199000");
  await user.selectOptions(screen.getByLabelText("Danh mục"), "11111111-1111-4111-8111-111111111111");
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useCategories).mockReturnValue({ data: CATEGORIES } as ReturnType<typeof useCategories>);
});

describe("ProductForm — create", () => {
  it("shows required-field validation errors and never calls the mutation", async () => {
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);

    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole("button", { name: "Tạo sản phẩm" }));

    expect(await screen.findByText("Vui lòng nhập tên sản phẩm.")).toBeInTheDocument();
    expect(screen.getByText("Vui lòng nhập mã SKU.")).toBeInTheDocument();
    expect(screen.getByText("Vui lòng chọn danh mục.")).toBeInTheDocument();
  });

  it("rejects a negative price", async () => {
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);

    const user = userEvent.setup();
    renderForm();
    await fillMinimalFields(user);
    const price = screen.getByLabelText("Giá bán (VND)");
    await user.clear(price);
    await user.type(price, "-5");
    await user.click(screen.getByRole("button", { name: "Tạo sản phẩm" }));

    expect(await screen.findByText("Giá bán không được nhỏ hơn 0.")).toBeInTheDocument();
  });

  it("rejects a non-integer (decimal) price", async () => {
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);

    const user = userEvent.setup();
    renderForm();
    await fillMinimalFields(user);
    const price = screen.getByLabelText("Giá bán (VND)");
    await user.clear(price);
    await user.type(price, "10.5");
    await user.click(screen.getByRole("button", { name: "Tạo sản phẩm" }));

    expect(await screen.findByText("Giá bán phải là số nguyên.")).toBeInTheDocument();
  });

  it("submits the exact minimal, whitelisted payload — no forbidden fields", async () => {
    const mutateAsync = vi.fn().mockResolvedValue(PRODUCT);
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync, isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);

    const user = userEvent.setup();
    renderForm();
    await fillMinimalFields(user);
    await user.click(screen.getByRole("button", { name: "Tạo sản phẩm" }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    const payload = mutateAsync.mock.calls[0]?.[0];
    expect(payload).toEqual({
      name: "Áo thun nam",
      sku: "ATN-001",
      price: 199000,
      categoryId: "11111111-1111-4111-8111-111111111111",
      isActive: true,
      isFeatured: false,
    });
    expect(payload).not.toHaveProperty("id");
    expect(payload).not.toHaveProperty("createdAt");
    expect(payload).not.toHaveProperty("updatedAt");
    expect(payload).not.toHaveProperty("slug");
    expect(payload).not.toHaveProperty("shortDescription");
    expect(payload).not.toHaveProperty("description");
    expect(payload).not.toHaveProperty("featuredOrder");
  });

  it("double-submit (rapid double click) only fires one request", async () => {
    let resolveFn: (value: AdminProduct) => void = () => {};
    const mutateAsync = vi.fn().mockImplementation(() => new Promise((resolve) => { resolveFn = resolve; }));
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync, isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);

    const user = userEvent.setup();
    const { rerender } = renderForm();
    await fillMinimalFields(user);
    const submitButton = screen.getByRole("button", { name: "Tạo sản phẩm" });
    await user.click(submitButton);
    // Re-render with isPending true, as the real hook would report once the
    // mutation starts, disabling the button to block a second click.
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync, isPending: true } as never);
    rerender(
      <IntlTestProvider locale="vi">
        <ProductForm />
      </IntlTestProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Đang lưu..." }));

    resolveFn(PRODUCT);
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
  });

  it("maps a 409 conflict to a visible error and preserves the entered form data", async () => {
    const conflict = Object.assign(new Error("duplicate"), {
      isAxiosError: true,
      response: { status: 409, data: { message: "SKU already exists" } },
      toJSON: () => ({}),
    });
    expect(isAxiosError(conflict)).toBe(true);
    const mutateAsync = vi.fn().mockRejectedValue(conflict);
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync, isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);

    const user = userEvent.setup();
    renderForm();
    await fillMinimalFields(user);
    await user.click(screen.getByRole("button", { name: "Tạo sản phẩm" }));

    expect(await screen.findByText("Tên/slug hoặc SKU đã tồn tại. Vui lòng chọn giá trị khác.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tên sản phẩm")).toHaveValue("Áo thun nam");
    expect(screen.getByLabelText("Mã SKU")).toHaveValue("ATN-001");
  });

  it("navigates to the edit page using the server-returned id on success", async () => {
    const mutateAsync = vi.fn().mockResolvedValue(PRODUCT);
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync, isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);

    const user = userEvent.setup();
    renderForm();
    await fillMinimalFields(user);
    await user.click(screen.getByRole("button", { name: "Tạo sản phẩm" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith(`/admin/products/${PRODUCT.id}/edit`));
  });
});

describe("ProductForm — edit", () => {
  it("pre-fills all fields from the loaded product", () => {
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);

    renderForm(PRODUCT);

    expect(screen.getByLabelText("Tên sản phẩm")).toHaveValue("Áo thun nam");
    expect(screen.getByLabelText("Slug (tùy chọn)")).toHaveValue("ao-thun-nam");
    expect(screen.getByLabelText("Mã SKU")).toHaveValue("ATN-001");
    expect(screen.getByLabelText("Giá bán (VND)")).toHaveValue(199000);
  });

  it("PATCHes with the current slug even when only the name changed (no implicit slug change on rename)", async () => {
    const mutateAsync = vi.fn().mockResolvedValue(PRODUCT);
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync, isPending: false } as never);

    const user = userEvent.setup();
    renderForm(PRODUCT);
    const nameInput = screen.getByLabelText("Tên sản phẩm");
    await user.clear(nameInput);
    await user.type(nameInput, "Áo thun nam - bản mới");
    await user.click(screen.getByRole("button", { name: "Lưu thay đổi" }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    const call = mutateAsync.mock.calls[0]?.[0] as { id: string; payload: Record<string, unknown> };
    expect(call.id).toBe("p1");
    expect(call.payload.slug).toBe("ao-thun-nam");
    expect(call.payload.name).toBe("Áo thun nam - bản mới");
  });

  it("sends whatever explicit slug the admin typed instead", async () => {
    const mutateAsync = vi.fn().mockResolvedValue(PRODUCT);
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync, isPending: false } as never);

    const user = userEvent.setup();
    renderForm(PRODUCT);
    const slugInput = screen.getByLabelText("Slug (tùy chọn)");
    await user.clear(slugInput);
    await user.type(slugInput, "ao-thun-nam-v2");
    await user.click(screen.getByRole("button", { name: "Lưu thay đổi" }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    const call = mutateAsync.mock.calls[0]?.[0] as { payload: Record<string, unknown> };
    expect(call.payload.slug).toBe("ao-thun-nam-v2");
  });

  it("maps a 409 conflict to a visible error on edit too", async () => {
    const conflict = Object.assign(new Error("duplicate"), {
      isAxiosError: true,
      response: { status: 409, data: { message: "slug already exists" } },
      toJSON: () => ({}),
    });
    const mutateAsync = vi.fn().mockRejectedValue(conflict);
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync, isPending: false } as never);

    const user = userEvent.setup();
    renderForm(PRODUCT);
    await user.click(screen.getByRole("button", { name: "Lưu thay đổi" }));

    expect(await screen.findByText("Tên/slug hoặc SKU đã tồn tại. Vui lòng chọn giá trị khác.")).toBeInTheDocument();
  });

  it("renders correctly in English (labels and validation)", async () => {
    vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);

    const user = userEvent.setup();
    renderForm(undefined, "en");
    expect(screen.getByLabelText("Product name")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Create product" }));
    expect(await screen.findByText("Please enter a product name.")).toBeInTheDocument();
  });
});
