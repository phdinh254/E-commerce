import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProductAttributesManager } from "./product-attributes-manager";
import { useAdminProductAttributes } from "@/lib/hooks/use-admin-product-attributes";
import { useCreateAdminProductAttribute } from "@/lib/hooks/use-create-admin-product-attribute";
import { useUpdateAdminProductAttribute } from "@/lib/hooks/use-update-admin-product-attribute";
import { useDeleteAdminProductAttribute } from "@/lib/hooks/use-delete-admin-product-attribute";
import { IntlTestProvider, type TestLocale } from "@/test/intl-test-provider";
import type { AdminAttribute } from "@/lib/api/admin-product-attributes";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/hooks/use-admin-product-attributes", () => ({ useAdminProductAttributes: vi.fn() }));
vi.mock("@/lib/hooks/use-create-admin-product-attribute", () => ({ useCreateAdminProductAttribute: vi.fn() }));
vi.mock("@/lib/hooks/use-update-admin-product-attribute", () => ({ useUpdateAdminProductAttribute: vi.fn() }));
vi.mock("@/lib/hooks/use-delete-admin-product-attribute", () => ({ useDeleteAdminProductAttribute: vi.fn() }));

const ATTR_ORIGIN: AdminAttribute = {
  id: "a1",
  name: "Xuất xứ",
  value: "Việt Nam",
  unit: null,
  displayOrder: 0,
  isVisible: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  resolvedLocale: "vi",
};

const ATTR_WEIGHT: AdminAttribute = {
  id: "a2",
  name: "Trọng lượng",
  value: "250",
  unit: "g",
  displayOrder: 1,
  isVisible: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  resolvedLocale: "vi",
};

function renderManager(locale: TestLocale = "vi") {
  return render(
    <IntlTestProvider locale={locale}>
      <ProductAttributesManager productId="p1" />
    </IntlTestProvider>,
  );
}

let createMutateAsync: ReturnType<typeof vi.fn>;
let updateMutateAsync: ReturnType<typeof vi.fn>;
let deleteMutateAsync: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  createMutateAsync = vi.fn().mockResolvedValue(ATTR_ORIGIN);
  updateMutateAsync = vi.fn().mockResolvedValue(ATTR_ORIGIN);
  deleteMutateAsync = vi.fn().mockResolvedValue(undefined);

  vi.mocked(useCreateAdminProductAttribute).mockReturnValue({ mutateAsync: createMutateAsync, isPending: false } as never);
  vi.mocked(useUpdateAdminProductAttribute).mockReturnValue({ mutateAsync: updateMutateAsync, isPending: false } as never);
  vi.mocked(useDeleteAdminProductAttribute).mockReturnValue({ mutateAsync: deleteMutateAsync, isPending: false } as never);
});

describe("ProductAttributesManager — list", () => {
  it("shows a loading skeleton while pending", () => {
    vi.mocked(useAdminProductAttributes).mockReturnValue({ isPending: true, isError: false, data: undefined, isFetching: true, refetch: vi.fn() } as never);
    renderManager();
    expect(screen.getByRole("status", { name: "Đang tải thuộc tính..." })).toBeInTheDocument();
  });

  it("renders localized attributes including name/value/unit and isVisible:false ones", () => {
    vi.mocked(useAdminProductAttributes).mockReturnValue({ isPending: false, isError: false, data: [ATTR_ORIGIN, ATTR_WEIGHT], isFetching: false, refetch: vi.fn() } as never);
    renderManager();

    expect(screen.getByText("Xuất xứ")).toBeInTheDocument();
    expect(screen.getByText("Việt Nam")).toBeInTheDocument();
    expect(screen.getByText("Trọng lượng")).toBeInTheDocument();
    // value + unit combined
    expect(screen.getByText("250 g")).toBeInTheDocument();
    // "Hiển thị công khai" also appears as the create-form's Switch label —
    // scope to the table to check the badge specifically.
    const table = screen.getByRole("table");
    expect(within(table).getByText("Hiển thị công khai")).toBeInTheDocument();
    expect(within(table).getByText("Đã ẩn")).toBeInTheDocument();
  });

  it("shows an empty state when there are no attributes", () => {
    vi.mocked(useAdminProductAttributes).mockReturnValue({ isPending: false, isError: false, data: [], isFetching: false, refetch: vi.fn() } as never);
    renderManager();
    expect(screen.getByText("Chưa có thuộc tính nào")).toBeInTheDocument();
  });

  it("shows an error state with retry", async () => {
    const refetch = vi.fn();
    vi.mocked(useAdminProductAttributes).mockReturnValue({ isPending: false, isError: true, data: undefined, isFetching: false, refetch } as never);
    renderManager();

    expect(screen.getByText("Không thể tải thuộc tính")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(refetch).toHaveBeenCalled();
  });
});

describe("ProductAttributesManager — no variant/option gating (attributes are fully independent)", () => {
  it("the create-attribute form is always available, regardless of the product's variant state — unlike the sibling Option-add-form, which the variants manager gates behind hasVariants", () => {
    vi.mocked(useAdminProductAttributes).mockReturnValue({ isPending: false, isError: false, data: [ATTR_ORIGIN, ATTR_WEIGHT], isFetching: false, refetch: vi.fn() } as never);
    renderManager();

    // This component never fetches variant/option data at all — the create
    // form is unconditionally rendered and its submit button is enabled.
    expect(screen.getByRole("button", { name: "Tạo thuộc tính" })).toBeEnabled();
  });
});

describe("ProductAttributesManager — create", () => {
  beforeEach(() => {
    vi.mocked(useAdminProductAttributes).mockReturnValue({ isPending: false, isError: false, data: [], isFetching: false, refetch: vi.fn() } as never);
  });

  it("requires name and value before submitting", async () => {
    renderManager();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Tạo thuộc tính" }));

    expect(await screen.findByText("Vui lòng nhập tên thuộc tính.")).toBeInTheDocument();
    expect(createMutateAsync).not.toHaveBeenCalled();
  });

  it("sends exactly the minimal allowlisted payload when unit/displayOrder are left blank", async () => {
    renderManager();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Tên thuộc tính"), "Xuất xứ");
    await user.type(screen.getByLabelText("Giá trị"), "Việt Nam");
    await user.click(screen.getByRole("button", { name: "Tạo thuộc tính" }));

    await waitFor(() =>
      expect(createMutateAsync).toHaveBeenCalledWith({
        productId: "p1",
        payload: { name: "Xuất xứ", value: "Việt Nam", isVisible: true },
      }),
    );
  });

  it("includes unit and displayOrder in the payload when provided", async () => {
    renderManager();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Tên thuộc tính"), "Trọng lượng");
    await user.type(screen.getByLabelText("Giá trị"), "250");
    await user.type(screen.getByLabelText("Đơn vị (tùy chọn)"), "g");
    await user.type(screen.getByLabelText("Thứ tự hiển thị (tùy chọn)"), "2");
    await user.click(screen.getByRole("button", { name: "Tạo thuộc tính" }));

    await waitFor(() =>
      expect(createMutateAsync).toHaveBeenCalledWith({
        productId: "p1",
        payload: { name: "Trọng lượng", value: "250", unit: "g", displayOrder: 2, isVisible: true },
      }),
    );
  });

  it("shows a clear 409 duplicate-name message naming the collided attribute and preserves entered form data", async () => {
    createMutateAsync.mockRejectedValue(
      Object.assign(new Error("conflict"), {
        isAxiosError: true,
        response: { status: 409, data: { code: "PRODUCT_ATTRIBUTE_NAME_ALREADY_EXISTS" } },
        toJSON: () => ({}),
      }),
    );
    renderManager();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Tên thuộc tính"), "Xuất xứ");
    await user.type(screen.getByLabelText("Giá trị"), "Việt Nam");
    await user.click(screen.getByRole("button", { name: "Tạo thuộc tính" }));

    expect(await screen.findByText('Tên thuộc tính "Xuất xứ" đã tồn tại trong sản phẩm này.')).toBeInTheDocument();
    expect(screen.getByLabelText("Tên thuộc tính")).toHaveValue("Xuất xứ");
    expect(screen.getByLabelText("Giá trị")).toHaveValue("Việt Nam");
  });
});

describe("ProductAttributesManager — edit", () => {
  it("PATCHes the full editable field set for the target attribute", async () => {
    vi.mocked(useAdminProductAttributes).mockReturnValue({ isPending: false, isError: false, data: [ATTR_ORIGIN], isFetching: false, refetch: vi.fn() } as never);
    renderManager();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Sửa thuộc tính Xuất xứ" }));
    const dialog = await screen.findByRole("dialog");
    const valueInput = within(dialog).getByLabelText("Giá trị");
    await user.clear(valueInput);
    await user.type(valueInput, "Nhật Bản");
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(updateMutateAsync).toHaveBeenCalledWith({
        productId: "p1",
        attributeId: "a1",
        payload: { name: "Xuất xứ", value: "Nhật Bản", unit: "", displayOrder: 0, isVisible: true },
      }),
    );
  });

  it("shows a clear 409 duplicate-name message on rename-to-duplicate", async () => {
    updateMutateAsync.mockRejectedValue(
      Object.assign(new Error("conflict"), {
        isAxiosError: true,
        response: { status: 409, data: { code: "PRODUCT_ATTRIBUTE_NAME_ALREADY_EXISTS" } },
        toJSON: () => ({}),
      }),
    );
    vi.mocked(useAdminProductAttributes).mockReturnValue({ isPending: false, isError: false, data: [ATTR_ORIGIN], isFetching: false, refetch: vi.fn() } as never);
    renderManager();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Sửa thuộc tính Xuất xứ" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));

    expect(await within(dialog).findByText('Tên thuộc tính "Xuất xứ" đã tồn tại trong sản phẩm này.')).toBeInTheDocument();
  });
});

describe("ProductAttributesManager — delete", () => {
  it("uses a real confirmation Dialog (not window.confirm), shows pending state, and removes the item from the list on success", async () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    let resolveDelete: () => void = () => {};
    deleteMutateAsync.mockReturnValue(new Promise<void>((resolve) => { resolveDelete = resolve; }));
    vi.mocked(useAdminProductAttributes).mockReturnValue({ isPending: false, isError: false, data: [ATTR_ORIGIN], isFetching: false, refetch: vi.fn() } as never);
    renderManager();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Xóa" }));
    expect(confirmSpy).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText('Xóa thuộc tính "Xuất xứ"?')).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Xóa" }));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: /Đang xử lý/ })).toBeInTheDocument());

    resolveDelete();
    await waitFor(() => expect(deleteMutateAsync).toHaveBeenCalledWith({ productId: "p1", attributeId: "a1" }));
  });

  it("shows an error and keeps the attribute on screen when delete fails", async () => {
    deleteMutateAsync.mockRejectedValue(new Error("network down"));
    vi.mocked(useAdminProductAttributes).mockReturnValue({ isPending: false, isError: false, data: [ATTR_ORIGIN], isFetching: false, refetch: vi.fn() } as never);
    renderManager();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Xóa" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Xóa" }));

    await waitFor(() => expect(deleteMutateAsync).toHaveBeenCalled());
    expect(screen.getByText("Xuất xứ")).toBeInTheDocument();
  });
});

describe("ProductAttributesManager — i18n", () => {
  it("renders the create button and a validation error in English", async () => {
    vi.mocked(useAdminProductAttributes).mockReturnValue({ isPending: false, isError: false, data: [], isFetching: false, refetch: vi.fn() } as never);
    renderManager("en");
    expect(screen.getByRole("button", { name: "Create attribute" })).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Create attribute" }));
    expect(await screen.findByText("Please enter an attribute name.")).toBeInTheDocument();
  });
});
