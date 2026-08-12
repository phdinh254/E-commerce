import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { AdminProductEditView } from "./admin-product-edit-view";
import { useAdminProductDetail } from "@/lib/hooks/use-admin-product-detail";
import { useCategories } from "@/lib/hooks/use-categories";
import { useCreateAdminProduct } from "@/lib/hooks/use-create-admin-product";
import { useUpdateAdminProduct } from "@/lib/hooks/use-update-admin-product";
import { useAdminProductImages } from "@/lib/hooks/use-admin-product-images";
import { useUploadAdminProductImages } from "@/lib/hooks/use-upload-admin-product-images";
import { useUpdateAdminProductImage } from "@/lib/hooks/use-update-admin-product-image";
import { useDeleteAdminProductImage } from "@/lib/hooks/use-delete-admin-product-image";
import { useAdminProductOptions } from "@/lib/hooks/use-admin-product-options";
import { useCreateAdminProductOption } from "@/lib/hooks/use-create-admin-product-option";
import { useAddAdminOptionValue } from "@/lib/hooks/use-add-admin-option-value";
import { useAdminProductVariants } from "@/lib/hooks/use-admin-product-variants";
import { useCreateAdminProductVariant } from "@/lib/hooks/use-create-admin-product-variant";
import { useUpdateAdminProductVariant } from "@/lib/hooks/use-update-admin-product-variant";
import { useAdminVariantAuditLogs } from "@/lib/hooks/use-admin-variant-audit-logs";
import { useAdminProductAttributes } from "@/lib/hooks/use-admin-product-attributes";
import { useCreateAdminProductAttribute } from "@/lib/hooks/use-create-admin-product-attribute";
import { useUpdateAdminProductAttribute } from "@/lib/hooks/use-update-admin-product-attribute";
import { useDeleteAdminProductAttribute } from "@/lib/hooks/use-delete-admin-product-attribute";
import { IntlTestProvider } from "@/test/intl-test-provider";
import type { AdminProduct } from "@/lib/api/admin-products";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/hooks/use-admin-product-detail", () => ({ useAdminProductDetail: vi.fn() }));
vi.mock("@/lib/hooks/use-categories");
vi.mock("@/lib/hooks/use-create-admin-product", () => ({ useCreateAdminProduct: vi.fn() }));
vi.mock("@/lib/hooks/use-update-admin-product", () => ({ useUpdateAdminProduct: vi.fn() }));
// ProductImagesManager (rendered once a product has loaded) owns its own
// image-list/upload/edit/delete hooks and tests — here we only need them
// stubbed so this view test isn't exercising a real network call.
vi.mock("@/lib/hooks/use-admin-product-images", () => ({ useAdminProductImages: vi.fn() }));
vi.mock("@/lib/hooks/use-upload-admin-product-images", () => ({ useUploadAdminProductImages: vi.fn() }));
vi.mock("@/lib/hooks/use-update-admin-product-image", () => ({ useUpdateAdminProductImage: vi.fn() }));
vi.mock("@/lib/hooks/use-delete-admin-product-image", () => ({ useDeleteAdminProductImage: vi.fn() }));
// ProductVariantsManager (rendered once a product has loaded) owns its own
// option/variant hooks and tests — stubbed here for the same reason as the
// image hooks above.
vi.mock("@/lib/hooks/use-admin-product-options", () => ({ useAdminProductOptions: vi.fn() }));
vi.mock("@/lib/hooks/use-create-admin-product-option", () => ({ useCreateAdminProductOption: vi.fn() }));
vi.mock("@/lib/hooks/use-add-admin-option-value", () => ({ useAddAdminOptionValue: vi.fn() }));
vi.mock("@/lib/hooks/use-admin-product-variants", () => ({ useAdminProductVariants: vi.fn() }));
vi.mock("@/lib/hooks/use-create-admin-product-variant", () => ({ useCreateAdminProductVariant: vi.fn() }));
vi.mock("@/lib/hooks/use-update-admin-product-variant", () => ({ useUpdateAdminProductVariant: vi.fn() }));
vi.mock("@/lib/hooks/use-admin-variant-audit-logs", () => ({ useAdminVariantAuditLogs: vi.fn() }));
// ProductAttributesManager (rendered once a product has loaded) owns its own
// attribute-list/create/edit/delete hooks and tests — stubbed here for the
// same reason as the image/variant hooks above.
vi.mock("@/lib/hooks/use-admin-product-attributes", () => ({ useAdminProductAttributes: vi.fn() }));
vi.mock("@/lib/hooks/use-create-admin-product-attribute", () => ({ useCreateAdminProductAttribute: vi.fn() }));
vi.mock("@/lib/hooks/use-update-admin-product-attribute", () => ({ useUpdateAdminProductAttribute: vi.fn() }));
vi.mock("@/lib/hooks/use-delete-admin-product-attribute", () => ({ useDeleteAdminProductAttribute: vi.fn() }));

const PRODUCT: AdminProduct = {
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
  category: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  resolvedLocale: "vi",
};

function renderView() {
  return render(
    <IntlTestProvider locale="vi">
      <AdminProductEditView id="p1" />
    </IntlTestProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useCategories).mockReturnValue({ data: [] } as never);
  vi.mocked(useCreateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useUpdateAdminProduct).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useAdminProductImages).mockReturnValue({
    isPending: false,
    isError: false,
    isFetching: false,
    data: [],
    refetch: vi.fn(),
  } as never);
  vi.mocked(useUploadAdminProductImages).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useUpdateAdminProductImage).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useDeleteAdminProductImage).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useAdminProductOptions).mockReturnValue({
    isPending: false,
    isError: false,
    isFetching: false,
    data: [],
    refetch: vi.fn(),
  } as never);
  vi.mocked(useAdminProductVariants).mockReturnValue({
    isPending: false,
    isError: false,
    isFetching: false,
    data: [],
    refetch: vi.fn(),
  } as never);
  vi.mocked(useCreateAdminProductOption).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useAddAdminOptionValue).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useCreateAdminProductVariant).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useUpdateAdminProductVariant).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useAdminVariantAuditLogs).mockReturnValue({
    isPending: false,
    isError: false,
    data: { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } },
  } as never);
  vi.mocked(useAdminProductAttributes).mockReturnValue({
    isPending: false,
    isError: false,
    isFetching: false,
    data: [],
    refetch: vi.fn(),
  } as never);
  vi.mocked(useCreateAdminProductAttribute).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useUpdateAdminProductAttribute).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useDeleteAdminProductAttribute).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
});

describe("AdminProductEditView", () => {
  it("shows a loading skeleton while the product is being fetched", () => {
    vi.mocked(useAdminProductDetail).mockReturnValue({
      isPending: true,
      isError: false,
      isFetching: true,
      data: undefined,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderView();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("shows a clear not-found state (with a link back to the list) on a real 404, not a crash", () => {
    const notFound = Object.assign(new Error("not found"), {
      isAxiosError: true,
      response: { status: 404, data: {} },
      toJSON: () => ({}),
    });
    vi.mocked(useAdminProductDetail).mockReturnValue({
      isPending: false,
      isError: true,
      isFetching: false,
      data: undefined,
      error: notFound,
      refetch: vi.fn(),
    } as never);

    renderView();
    expect(screen.getByText("Không tìm thấy sản phẩm")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Về danh sách sản phẩm" })).toHaveAttribute("href", "/admin/products");
  });

  it("renders the ProductForm pre-filled once the product loads", async () => {
    vi.mocked(useAdminProductDetail).mockReturnValue({
      isPending: false,
      isError: false,
      isFetching: false,
      data: PRODUCT,
      error: null,
      refetch: vi.fn(),
    } as never);

    renderView();
    await waitFor(() => expect(screen.getByLabelText("Tên sản phẩm")).toHaveValue("Áo thun nam"));
  });
});
