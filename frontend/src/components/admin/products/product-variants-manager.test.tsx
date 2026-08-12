import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProductVariantsManager } from "./product-variants-manager";
import { useAdminProductOptions } from "@/lib/hooks/use-admin-product-options";
import { useCreateAdminProductOption } from "@/lib/hooks/use-create-admin-product-option";
import { useAddAdminOptionValue } from "@/lib/hooks/use-add-admin-option-value";
import { useAdminProductVariants } from "@/lib/hooks/use-admin-product-variants";
import { useCreateAdminProductVariant } from "@/lib/hooks/use-create-admin-product-variant";
import { useUpdateAdminProductVariant } from "@/lib/hooks/use-update-admin-product-variant";
import { useAdminVariantAuditLogs } from "@/lib/hooks/use-admin-variant-audit-logs";
import { IntlTestProvider, type TestLocale } from "@/test/intl-test-provider";
import type { AdminOption, AdminVariant } from "@/lib/api/admin-product-variants";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/hooks/use-admin-product-options", () => ({ useAdminProductOptions: vi.fn() }));
vi.mock("@/lib/hooks/use-create-admin-product-option", () => ({ useCreateAdminProductOption: vi.fn() }));
vi.mock("@/lib/hooks/use-add-admin-option-value", () => ({ useAddAdminOptionValue: vi.fn() }));
vi.mock("@/lib/hooks/use-admin-product-variants", () => ({ useAdminProductVariants: vi.fn() }));
vi.mock("@/lib/hooks/use-create-admin-product-variant", () => ({ useCreateAdminProductVariant: vi.fn() }));
vi.mock("@/lib/hooks/use-update-admin-product-variant", () => ({ useUpdateAdminProductVariant: vi.fn() }));
vi.mock("@/lib/hooks/use-admin-variant-audit-logs", () => ({ useAdminVariantAuditLogs: vi.fn() }));

const OPTION_COLOR: AdminOption = {
  id: "o1",
  name: "Màu sắc",
  displayOrder: 0,
  resolvedLocale: "vi",
  values: [
    { id: "val1", value: "Đỏ", displayOrder: 0, resolvedLocale: "vi" },
    { id: "val2", value: "Xanh", displayOrder: 1, resolvedLocale: "vi" },
  ],
};

const OPTION_SIZE: AdminOption = {
  id: "o2",
  name: "Kích thước",
  displayOrder: 1,
  resolvedLocale: "vi",
  values: [
    { id: "val3", value: "M", displayOrder: 0, resolvedLocale: "vi" },
    { id: "val4", value: "L", displayOrder: 1, resolvedLocale: "vi" },
  ],
};

const VARIANT_1: AdminVariant = {
  id: "v1",
  sku: "TSHIRT-RED-M",
  price: 199000,
  stock: 10,
  isActive: true,
  optionValues: [
    { optionId: "o1", optionName: "Màu sắc", valueId: "val1", value: "Đỏ" },
    { optionId: "o2", optionName: "Kích thước", valueId: "val3", value: "M" },
  ],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const VARIANT_2_INACTIVE: AdminVariant = {
  id: "v2",
  sku: "TSHIRT-BLUE-L",
  price: 199000,
  stock: 0,
  isActive: false,
  optionValues: [
    { optionId: "o1", optionName: "Màu sắc", valueId: "val2", value: "Xanh" },
    { optionId: "o2", optionName: "Kích thước", valueId: "val4", value: "L" },
  ],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function renderManager(locale: TestLocale = "vi") {
  return render(
    <IntlTestProvider locale={locale}>
      <ProductVariantsManager productId="p1" />
    </IntlTestProvider>,
  );
}

let createOptionMutateAsync: ReturnType<typeof vi.fn>;
let addValueMutateAsync: ReturnType<typeof vi.fn>;
let createVariantMutateAsync: ReturnType<typeof vi.fn>;
let updateVariantMutateAsync: ReturnType<typeof vi.fn>;

function mockOptions(data: AdminOption[], overrides: Partial<ReturnType<typeof useAdminProductOptions>> = {}) {
  vi.mocked(useAdminProductOptions).mockReturnValue({
    isPending: false,
    isError: false,
    isFetching: false,
    data,
    refetch: vi.fn(),
    ...overrides,
  } as never);
}

function mockVariants(data: AdminVariant[], overrides: Partial<ReturnType<typeof useAdminProductVariants>> = {}) {
  vi.mocked(useAdminProductVariants).mockReturnValue({
    isPending: false,
    isError: false,
    isFetching: false,
    data,
    refetch: vi.fn(),
    ...overrides,
  } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  createOptionMutateAsync = vi.fn().mockResolvedValue(OPTION_COLOR);
  addValueMutateAsync = vi.fn().mockResolvedValue(OPTION_COLOR.values[0]);
  createVariantMutateAsync = vi.fn().mockResolvedValue(VARIANT_1);
  updateVariantMutateAsync = vi.fn().mockResolvedValue(VARIANT_1);

  vi.mocked(useCreateAdminProductOption).mockReturnValue({ mutateAsync: createOptionMutateAsync, isPending: false } as never);
  vi.mocked(useAddAdminOptionValue).mockReturnValue({ mutateAsync: addValueMutateAsync, isPending: false } as never);
  vi.mocked(useCreateAdminProductVariant).mockReturnValue({ mutateAsync: createVariantMutateAsync, isPending: false } as never);
  vi.mocked(useUpdateAdminProductVariant).mockReturnValue({ mutateAsync: updateVariantMutateAsync, isPending: false } as never);
  vi.mocked(useAdminVariantAuditLogs).mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      items: [
        {
          id: "log1",
          changeType: "PRICE",
          oldValue: 150000,
          newValue: 199000,
          delta: 49000,
          reason: "Điều chỉnh theo giá thị trường",
          actorUserId: "admin1",
          mutationId: "mut1",
          createdAt: "2026-02-01T00:00:00.000Z",
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    },
  } as never);
});

describe("ProductVariantsManager — loading/error/empty", () => {
  it("shows a loading state while options/variants are pending", () => {
    mockOptions([], { isPending: true, data: undefined });
    mockVariants([], { isPending: true, data: undefined });
    renderManager();
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
  });

  it("shows an error state with retry when variants fail to load", async () => {
    const refetch = vi.fn();
    mockOptions([]);
    mockVariants([], { isError: true, data: undefined, refetch });
    renderManager();

    expect(screen.getByText("Không thể tải biến thể")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("shows empty states for both options and variants when there are none", () => {
    mockOptions([]);
    mockVariants([]);
    renderManager();
    expect(screen.getByText("Chưa có option nào")).toBeInTheDocument();
    expect(screen.getByText("Chưa có biến thể nào")).toBeInTheDocument();
    expect(screen.getByText("Sản phẩm chưa có option nào. Hãy tạo ít nhất một option trước khi tạo biến thể.")).toBeInTheDocument();
  });
});

describe("ProductVariantsManager — options list and lifecycle gating", () => {
  it("renders real localized options with their values, no edit/delete UI", () => {
    mockOptions([OPTION_COLOR, OPTION_SIZE]);
    mockVariants([]);
    renderManager();

    expect(screen.getAllByText("Màu sắc").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Đỏ").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Xanh").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Kích thước").length).toBeGreaterThan(0);
    expect(screen.getAllByText("M").length).toBeGreaterThan(0);

    expect(screen.queryByRole("button", { name: /Xóa option/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sửa option/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Xóa giá trị/i })).not.toBeInTheDocument();
  });

  it("shows the add-option form when the product has zero variants", () => {
    mockOptions([OPTION_COLOR]);
    mockVariants([]);
    renderManager();
    expect(screen.getByText("Thêm option mới")).toBeInTheDocument();
    expect(screen.queryByText("Không thể thêm option mới")).not.toBeInTheDocument();
  });

  it("hides the add-option form and explains why once the product has >=1 variant", () => {
    mockOptions([OPTION_COLOR, OPTION_SIZE]);
    mockVariants([VARIANT_1]);
    renderManager();
    expect(screen.queryByText("Thêm option mới")).not.toBeInTheDocument();
    expect(screen.getByText("Không thể thêm option mới")).toBeInTheDocument();
    expect(screen.getByText(/đã có ít nhất một biến thể/)).toBeInTheDocument();
  });

  it("adds a value to an existing option and shows a distinct duplicate error on 409", async () => {
    mockOptions([OPTION_COLOR]);
    mockVariants([]);
    renderManager();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Thêm giá trị" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Giá trị mới"), "Tím");
    await user.click(within(dialog).getByRole("button", { name: "Thêm" }));

    await waitFor(() =>
      expect(addValueMutateAsync).toHaveBeenCalledWith({ productId: "p1", optionId: "o1", payload: { value: "Tím" } }),
    );
  });

  it("shows a duplicate-value error distinctly on a 409 conflict", async () => {
    addValueMutateAsync.mockRejectedValue(
      Object.assign(new Error("dup"), {
        isAxiosError: true,
        response: { status: 409, data: { code: "PRODUCT_OPTION_OR_VALUE_ALREADY_EXISTS" } },
        toJSON: () => ({}),
      }),
    );
    mockOptions([OPTION_COLOR]);
    mockVariants([]);
    renderManager();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Thêm giá trị" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Giá trị mới"), "Đỏ");
    await user.click(within(dialog).getByRole("button", { name: "Thêm" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Giá trị này đã tồn tại trong option.");
  });

  it("creates an option with initial values and shows a distinct locked-conflict error when the product already has variants (edge: race with another admin)", async () => {
    createOptionMutateAsync.mockRejectedValue(
      Object.assign(new Error("locked"), {
        isAxiosError: true,
        response: { status: 409, data: { code: "PRODUCT_OPTION_LOCKED_BY_EXISTING_VARIANTS" } },
        toJSON: () => ({}),
      }),
    );
    mockOptions([]);
    mockVariants([]);
    renderManager();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Tên option"), "Chất liệu");
    await user.type(screen.getByLabelText("Giá trị 1"), "Cotton");
    await user.click(screen.getByRole("button", { name: "Tạo option" }));

    await waitFor(() =>
      expect(createOptionMutateAsync).toHaveBeenCalledWith({
        productId: "p1",
        payload: { name: "Chất liệu", values: [{ value: "Cotton" }] },
      }),
    );
    expect(await screen.findByText("Không thể thêm option mới vì sản phẩm đã có biến thể.")).toBeInTheDocument();
  });
});

describe("ProductVariantsManager — variants list", () => {
  it("renders real variants including inactive ones, with human-readable option-value labels built from the response, never raw ids", () => {
    mockOptions([OPTION_COLOR, OPTION_SIZE]);
    mockVariants([VARIANT_1, VARIANT_2_INACTIVE]);
    renderManager();

    expect(screen.getByText("TSHIRT-RED-M")).toBeInTheDocument();
    expect(screen.getByText("Đỏ / M")).toBeInTheDocument();
    expect(screen.getByText("TSHIRT-BLUE-L")).toBeInTheDocument();
    expect(screen.getByText("Xanh / L")).toBeInTheDocument();
    expect(screen.getByText("Đang bán")).toBeInTheDocument();
    expect(screen.getByText("Ngừng bán")).toBeInTheDocument();
  });
});

describe("ProductVariantsManager — create variant", () => {
  it("keeps submit disabled until exactly one value is selected per option, then enables it", async () => {
    mockOptions([OPTION_COLOR, OPTION_SIZE]);
    mockVariants([]);
    renderManager();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("SKU"), "TSHIRT-RED-M");
    const submit = screen.getByRole("button", { name: "Tạo biến thể" });
    expect(submit).toBeDisabled();

    await user.click(screen.getByRole("radio", { name: "Đỏ" }));
    expect(submit).toBeDisabled();

    await user.click(screen.getByRole("radio", { name: "M" }));
    expect(submit).toBeEnabled();
  });

  it("sends the exact payload — optionValueIds array, price/stock omitted when left blank", async () => {
    mockOptions([OPTION_COLOR, OPTION_SIZE]);
    mockVariants([]);
    renderManager();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("SKU"), "TSHIRT-RED-M");
    await user.click(screen.getByRole("radio", { name: "Đỏ" }));
    await user.click(screen.getByRole("radio", { name: "M" }));
    await user.click(screen.getByRole("button", { name: "Tạo biến thể" }));

    await waitFor(() =>
      expect(createVariantMutateAsync).toHaveBeenCalledWith({
        productId: "p1",
        payload: { sku: "TSHIRT-RED-M", optionValueIds: ["val1", "val3"], isActive: true },
      }),
    );
  });

  it("includes price/stock in the payload when provided", async () => {
    mockOptions([OPTION_COLOR, OPTION_SIZE]);
    mockVariants([]);
    renderManager();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("SKU"), "TSHIRT-RED-M");
    await user.type(screen.getByLabelText("Giá (VND, tùy chọn)"), "250000");
    await user.type(screen.getByLabelText("Tồn kho (tùy chọn, mặc định 0)"), "20");
    await user.click(screen.getByRole("radio", { name: "Đỏ" }));
    await user.click(screen.getByRole("radio", { name: "M" }));
    await user.click(screen.getByRole("button", { name: "Tạo biến thể" }));

    await waitFor(() =>
      expect(createVariantMutateAsync).toHaveBeenCalledWith({
        productId: "p1",
        payload: { sku: "TSHIRT-RED-M", price: 250000, stock: 20, optionValueIds: ["val1", "val3"], isActive: true },
      }),
    );
  });

  it("shows a distinct message for a duplicate-SKU 409", async () => {
    createVariantMutateAsync.mockRejectedValue(
      Object.assign(new Error("dup sku"), {
        isAxiosError: true,
        response: { status: 409, data: { code: "PRODUCT_VARIANT_SKU_ALREADY_EXISTS" } },
        toJSON: () => ({}),
      }),
    );
    mockOptions([OPTION_COLOR, OPTION_SIZE]);
    mockVariants([]);
    renderManager();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("SKU"), "TSHIRT-RED-M");
    await user.click(screen.getByRole("radio", { name: "Đỏ" }));
    await user.click(screen.getByRole("radio", { name: "M" }));
    await user.click(screen.getByRole("button", { name: "Tạo biến thể" }));

    expect(await screen.findByText("SKU đã tồn tại.")).toBeInTheDocument();
  });

  it("shows a distinct message for a duplicate-combination 409", async () => {
    createVariantMutateAsync.mockRejectedValue(
      Object.assign(new Error("dup combo"), {
        isAxiosError: true,
        response: { status: 409, data: { code: "PRODUCT_VARIANT_COMBINATION_ALREADY_EXISTS" } },
        toJSON: () => ({}),
      }),
    );
    mockOptions([OPTION_COLOR, OPTION_SIZE]);
    mockVariants([]);
    renderManager();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("SKU"), "TSHIRT-RED-M2");
    await user.click(screen.getByRole("radio", { name: "Đỏ" }));
    await user.click(screen.getByRole("radio", { name: "M" }));
    await user.click(screen.getByRole("button", { name: "Tạo biến thể" }));

    expect(await screen.findByText("Tổ hợp này đã có biến thể.")).toBeInTheDocument();
  });
});

describe("ProductVariantsManager — update variant", () => {
  it("requires a non-empty reason before the update can succeed, and never sends sku/optionValueIds", async () => {
    mockOptions([OPTION_COLOR, OPTION_SIZE]);
    mockVariants([VARIANT_1]);
    renderManager();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Sửa biến thể TSHIRT-RED-M" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Vui lòng nhập lý do thay đổi.");
    expect(updateVariantMutateAsync).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText("Lý do thay đổi (bắt buộc)"), "Cập nhật giá sau kiểm kê");
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(updateVariantMutateAsync).toHaveBeenCalledWith({
        productId: "p1",
        variantId: "v1",
        payload: { price: 199000, stock: 10, isActive: true, reason: "Cập nhật giá sau kiểm kê" },
      }),
    );
    const [[callArgs]] = updateVariantMutateAsync.mock.calls;
    expect(callArgs.payload).not.toHaveProperty("sku");
    expect(callArgs.payload).not.toHaveProperty("optionValueIds");
  });
});

describe("ProductVariantsManager — audit log", () => {
  it("renders a mocked paginated response read-only (no edit/delete controls inside)", async () => {
    mockOptions([OPTION_COLOR, OPTION_SIZE]);
    mockVariants([VARIANT_1]);
    renderManager();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Xem lịch sử thay đổi biến thể TSHIRT-RED-M" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByText("Giá")).toBeInTheDocument();
    expect(within(dialog).getByText("150000 → 199000")).toBeInTheDocument();
    expect(within(dialog).getByText("Lý do: Điều chỉnh theo giá thị trường")).toBeInTheDocument();
    expect(within(dialog).getByText("Người thực hiện: admin1")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /Xóa/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /Sửa/ })).not.toBeInTheDocument();
  });
});

describe("ProductVariantsManager — i18n", () => {
  it("renders the create-variant submit button and a validation message in English", async () => {
    mockOptions([OPTION_COLOR, OPTION_SIZE]);
    mockVariants([VARIANT_1]);
    renderManager("en");
    const user = userEvent.setup();

    expect(screen.getByRole("button", { name: "Create variant" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit variant TSHIRT-RED-M" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Please enter a reason for this change.");
  });
});
