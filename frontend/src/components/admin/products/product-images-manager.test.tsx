import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProductImagesManager } from "./product-images-manager";
import { useAdminProductImages } from "@/lib/hooks/use-admin-product-images";
import { useUploadAdminProductImages } from "@/lib/hooks/use-upload-admin-product-images";
import { useUpdateAdminProductImage } from "@/lib/hooks/use-update-admin-product-image";
import { useDeleteAdminProductImage } from "@/lib/hooks/use-delete-admin-product-image";
import { IntlTestProvider, type TestLocale } from "@/test/intl-test-provider";
import type { ProductImage } from "@/types/product-detail";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/hooks/use-admin-product-images", () => ({ useAdminProductImages: vi.fn() }));
vi.mock("@/lib/hooks/use-upload-admin-product-images", () => ({ useUploadAdminProductImages: vi.fn() }));
vi.mock("@/lib/hooks/use-update-admin-product-image", () => ({ useUpdateAdminProductImage: vi.fn() }));
vi.mock("@/lib/hooks/use-delete-admin-product-image", () => ({ useDeleteAdminProductImage: vi.fn() }));

const IMAGE_1: ProductImage = {
  id: "img1",
  productId: "p1",
  variantId: null,
  url: "https://signed.example/one.jpg?sig=abc",
  urlExpiresInSeconds: 300,
  mimeType: "image/jpeg",
  sizeBytes: 1000,
  altText: "Mặt trước",
  displayOrder: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const IMAGE_2: ProductImage = {
  ...IMAGE_1,
  id: "img2",
  url: "https://signed.example/two.jpg?sig=def",
  altText: null,
  displayOrder: 5,
};

function makeFile(name = "photo.jpg", type = "image/jpeg", size = 1024) {
  return new File([new Uint8Array(size)], name, { type });
}

/** `userEvent.upload()` silently refuses files that don't match the input's
 * `accept` attribute (mirroring real browser file-picker behavior) — which
 * is exactly the disallowed-MIME-type case we need to exercise here (a user
 * could still get a mismatched file in via "All Files", drag-drop, etc.).
 * Dispatch the native `change` event directly so the component's own
 * client-side validation (not the browser's) is what's under test. */
function selectFilesBypassingAccept(input: HTMLElement, files: File[]) {
  Object.defineProperty(input, "files", { value: files, configurable: true });
  fireEvent.change(input);
}

function renderManager(locale: TestLocale = "vi") {
  return render(
    <IntlTestProvider locale={locale}>
      <ProductImagesManager productId="p1" />
    </IntlTestProvider>,
  );
}

let uploadMutateAsync: ReturnType<typeof vi.fn>;
let updateMutateAsync: ReturnType<typeof vi.fn>;
let deleteMutateAsync: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  uploadMutateAsync = vi.fn().mockResolvedValue([IMAGE_1]);
  updateMutateAsync = vi.fn().mockResolvedValue(IMAGE_1);
  deleteMutateAsync = vi.fn().mockResolvedValue(undefined);

  vi.mocked(useUploadAdminProductImages).mockReturnValue({ mutateAsync: uploadMutateAsync, isPending: false } as never);
  vi.mocked(useUpdateAdminProductImage).mockReturnValue({ mutateAsync: updateMutateAsync, isPending: false } as never);
  vi.mocked(useDeleteAdminProductImage).mockReturnValue({ mutateAsync: deleteMutateAsync, isPending: false } as never);

  vi.spyOn(URL, "createObjectURL").mockImplementation((file) => `blob:mock/${(file as File).name}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});

describe("ProductImagesManager — list", () => {
  it("shows a loading skeleton while pending", () => {
    vi.mocked(useAdminProductImages).mockReturnValue({ isPending: true, isError: false, data: undefined, isFetching: true, refetch: vi.fn() } as never);
    renderManager();
    expect(screen.getByRole("status", { name: "Đang tải hình ảnh..." })).toBeInTheDocument();
  });

  it("renders images with their signed URLs, alt text, and a primary badge on the lowest displayOrder", () => {
    vi.mocked(useAdminProductImages).mockReturnValue({ isPending: false, isError: false, data: [IMAGE_2, IMAGE_1], isFetching: false, refetch: vi.fn() } as never);
    renderManager();

    const img1 = screen.getByAltText("Mặt trước");
    expect(img1).toHaveAttribute("src", IMAGE_1.url);
    expect(screen.getAllByText("Ảnh chính")).toHaveLength(1);
    // IMAGE_1 has displayOrder 0 (lowest) so its card carries the badge.
    expect(img1.closest("div")?.parentElement?.textContent).toContain("Ảnh chính");
  });

  it("shows an empty state when there are no images", () => {
    vi.mocked(useAdminProductImages).mockReturnValue({ isPending: false, isError: false, data: [], isFetching: false, refetch: vi.fn() } as never);
    renderManager();
    expect(screen.getByText("Chưa có hình ảnh nào")).toBeInTheDocument();
  });

  it("shows an error state with retry", async () => {
    const refetch = vi.fn();
    vi.mocked(useAdminProductImages).mockReturnValue({ isPending: false, isError: true, data: undefined, isFetching: false, refetch } as never);
    renderManager();

    expect(screen.getByText("Không thể tải hình ảnh")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(refetch).toHaveBeenCalled();
  });
});

describe("ProductImagesManager — upload validation", () => {
  beforeEach(() => {
    vi.mocked(useAdminProductImages).mockReturnValue({ isPending: false, isError: false, data: [], isFetching: false, refetch: vi.fn() } as never);
  });

  it("rejects a disallowed MIME type client-side and does not call the mutation", async () => {
    renderManager();
    const input = screen.getByLabelText(/Chọn tệp hình ảnh/) as HTMLInputElement;

    selectFilesBypassingAccept(input, [makeFile("bad.svg", "image/svg+xml")]);

    expect(await screen.findByRole("alert")).toHaveTextContent("không phải định dạng ảnh được hỗ trợ");
    expect(uploadMutateAsync).not.toHaveBeenCalled();
  });

  it("rejects an oversized file client-side and does not call the mutation", async () => {
    renderManager();
    const user = userEvent.setup();
    const input = screen.getByLabelText(/Chọn tệp hình ảnh/) as HTMLInputElement;

    await user.upload(input, makeFile("big.jpg", "image/jpeg", 6 * 1024 * 1024));

    expect(await screen.findByRole("alert")).toHaveTextContent("vượt quá 5 MB");
    expect(uploadMutateAsync).not.toHaveBeenCalled();
  });

  it("uploads a valid single file with the entered metadata and cleans up the preview object URL", async () => {
    renderManager();
    const user = userEvent.setup();
    const input = screen.getByLabelText(/Chọn tệp hình ảnh/) as HTMLInputElement;
    const file = makeFile();

    await user.upload(input, file);
    expect(URL.createObjectURL).toHaveBeenCalledWith(file);

    await user.type(screen.getByLabelText("Mô tả (tùy chọn)"), "Mặt trước");
    await user.click(screen.getByRole("button", { name: "Tải lên" }));

    await waitFor(() =>
      expect(uploadMutateAsync).toHaveBeenCalledWith({
        productId: "p1",
        files: [file],
        altText: "Mặt trước",
        displayOrder: undefined,
      }),
    );
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalled());
  });

  it("maps a 400 response to the 'file rejected' message", async () => {
    uploadMutateAsync.mockRejectedValue(
      Object.assign(new Error("bad"), { isAxiosError: true, response: { status: 400, data: {} }, toJSON: () => ({}) }),
    );
    const { toast } = await import("sonner");
    renderManager();
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText(/Chọn tệp hình ảnh/), makeFile());
    await user.click(screen.getByRole("button", { name: "Tải lên" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Tệp đã bị từ chối. Vui lòng kiểm tra định dạng và thử lại."));
  });

  it("maps a 413 response to the 'file too large' message", async () => {
    uploadMutateAsync.mockRejectedValue(
      Object.assign(new Error("big"), { isAxiosError: true, response: { status: 413, data: {} }, toJSON: () => ({}) }),
    );
    const { toast } = await import("sonner");
    renderManager();
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText(/Chọn tệp hình ảnh/), makeFile());
    await user.click(screen.getByRole("button", { name: "Tải lên" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Tệp quá lớn, máy chủ không thể chấp nhận."));
  });

  it("maps a 503 response to the 'storage unavailable' message", async () => {
    uploadMutateAsync.mockRejectedValue(
      Object.assign(new Error("down"), { isAxiosError: true, response: { status: 503, data: {} }, toJSON: () => ({}) }),
    );
    const { toast } = await import("sonner");
    renderManager();
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText(/Chọn tệp hình ảnh/), makeFile());
    await user.click(screen.getByRole("button", { name: "Tải lên" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Dịch vụ lưu trữ ảnh hiện không khả dụng. Vui lòng thử lại sau."),
    );
  });
});

describe("ProductImagesManager — metadata edit", () => {
  it("PATCHes only altText/displayOrder for the target image, using the real image id", async () => {
    vi.mocked(useAdminProductImages).mockReturnValue({ isPending: false, isError: false, data: [IMAGE_1], isFetching: false, refetch: vi.fn() } as never);
    renderManager();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Sửa hình ảnh 0" }));
    const dialog = await screen.findByRole("dialog");
    const altInput = within(dialog).getByLabelText("Mô tả (tùy chọn)");
    await user.clear(altInput);
    await user.type(altInput, "Ảnh mới");
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(updateMutateAsync).toHaveBeenCalledWith({
        productId: "p1",
        imageId: "img1",
        payload: { altText: "Ảnh mới", displayOrder: 0 },
      }),
    );
  });
});

describe("ProductImagesManager — delete", () => {
  it("uses a real confirmation Dialog (not window.confirm), shows pending state, and calls delete on confirm", async () => {
    vi.mocked(useAdminProductImages).mockReturnValue({ isPending: false, isError: false, data: [IMAGE_1], isFetching: false, refetch: vi.fn() } as never);
    const confirmSpy = vi.spyOn(window, "confirm");
    let resolveDelete: () => void = () => {};
    deleteMutateAsync.mockReturnValue(new Promise<void>((resolve) => { resolveDelete = resolve; }));
    renderManager();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Xóa" }));
    expect(confirmSpy).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Xóa hình ảnh này?")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Xóa" }));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: /Đang xử lý/ })).toBeInTheDocument());

    resolveDelete();
    await waitFor(() => expect(deleteMutateAsync).toHaveBeenCalledWith({ productId: "p1", imageId: "img1" }));
  });

  it("shows an error and keeps the image on screen when delete fails", async () => {
    vi.mocked(useAdminProductImages).mockReturnValue({ isPending: false, isError: false, data: [IMAGE_1], isFetching: false, refetch: vi.fn() } as never);
    deleteMutateAsync.mockRejectedValue(new Error("network down"));
    renderManager();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Xóa" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Xóa" }));

    await waitFor(() => expect(deleteMutateAsync).toHaveBeenCalled());
    expect(screen.getByAltText("Mặt trước")).toBeInTheDocument();
  });
});

describe("ProductImagesManager — i18n", () => {
  it("renders the upload button label and a validation error in English", async () => {
    vi.mocked(useAdminProductImages).mockReturnValue({ isPending: false, isError: false, data: [], isFetching: false, refetch: vi.fn() } as never);
    renderManager("en");
    expect(screen.getByRole("button", { name: "Upload" })).toBeInTheDocument();

    selectFilesBypassingAccept(screen.getByLabelText(/Choose image files/), [makeFile("bad.svg", "image/svg+xml")]);
    expect(await screen.findByRole("alert")).toHaveTextContent("isn't a supported image type");
  });
});
