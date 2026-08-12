"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { isAxiosError } from "axios";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatePanel } from "@/components/feedback/state-panel";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAdminProductImages } from "@/lib/hooks/use-admin-product-images";
import { useUploadAdminProductImages } from "@/lib/hooks/use-upload-admin-product-images";
import { useUpdateAdminProductImage } from "@/lib/hooks/use-update-admin-product-image";
import { useDeleteAdminProductImage } from "@/lib/hooks/use-delete-admin-product-image";
import { ALLOWED_IMAGE_MIME_TYPES, validateImageBatch, type ImageValidationError } from "@/lib/product-images/upload-validation";
import type { ProductImage } from "@/types/product-detail";

/** Maps an HTTP status from the upload endpoints to the right i18n key —
 * never parses the raw error message, since that text is backend-owned and
 * not guaranteed to be stable or locale-aware. */
function uploadErrorKey(error: unknown): string {
  if (isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 400) return "uploadErrorInvalid";
    if (status === 413) return "uploadErrorTooLarge";
    if (status === 503) return "uploadErrorStorageUnavailable";
  }
  return "uploadErrorGeneric";
}

function clientErrorMessage(t: ReturnType<typeof useTranslations>, error: ImageValidationError): string {
  if (error.kind === "invalidType") return t("clientErrorInvalidType", { fileName: error.fileName ?? "" });
  if (error.kind === "tooLarge") return t("clientErrorTooLarge", { fileName: error.fileName ?? "" });
  return t("clientErrorTooManyFiles");
}

/** Lowest `displayOrder` wins the "primary" badge — a UI-only convention:
 * `ProductImageResponseDto` has no explicit `isPrimary`/similar flag (see
 * backend/src/modules/products/images/dto/product-image-response.dto.ts). */
function primaryImageId(images: ProductImage[]): string | undefined {
  if (images.length === 0) return undefined;
  return images.reduce((lowest, image) => (image.displayOrder < lowest.displayOrder ? image : lowest)).id;
}

function ImagesSkeleton() {
  const t = useTranslations("Admin.productImages");
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4" role="status" aria-label={t("loading")}>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="aspect-square w-full rounded-xl" />
      ))}
    </div>
  );
}

function EditImageDialog({ productId, image }: { productId: string; image: ProductImage }) {
  const t = useTranslations("Admin.productImages");
  const [open, setOpen] = useState(false);
  const [altText, setAltText] = useState(image.altText ?? "");
  const [displayOrder, setDisplayOrder] = useState(String(image.displayOrder));
  const updateImage = useUpdateAdminProductImage();

  async function handleSave() {
    const trimmedAlt = altText.trim();
    const parsedOrder = Number(displayOrder);
    try {
      await updateImage.mutateAsync({
        productId,
        imageId: image.id,
        payload: {
          altText: trimmedAlt,
          ...(Number.isFinite(parsedOrder) ? { displayOrder: parsedOrder } : {}),
        },
      });
      toast.success(t("editSuccess"));
      setOpen(false);
    } catch {
      toast.error(t("editError"));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setAltText(image.altText ?? "");
          setDisplayOrder(String(image.displayOrder));
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" aria-label={t("editButtonLabel", { order: image.displayOrder })} />}>
        {t("editButton")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("editDialogTitle")}</DialogTitle>
          <DialogDescription>{t("editDialogDescription")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor={`edit-alt-text-${image.id}`}>{t("altTextLabel")}</Label>
            <Input
              id={`edit-alt-text-${image.id}`}
              value={altText}
              onChange={(event) => setAltText(event.target.value)}
              maxLength={500}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-display-order-${image.id}`}>{t("displayOrderInputLabel")}</Label>
            <Input
              id={`edit-display-order-${image.id}`}
              type="number"
              min={0}
              step={1}
              value={displayOrder}
              onChange={(event) => setDisplayOrder(event.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={updateImage.isPending}>
            {t("editCancel")}
          </Button>
          <Button onClick={handleSave} disabled={updateImage.isPending}>
            {updateImage.isPending ? t("editSaving") : t("editSave")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImageCard({ productId, image, isPrimary }: { productId: string; image: ProductImage; isPrimary: boolean }) {
  const t = useTranslations("Admin.productImages");
  const deleteImage = useDeleteAdminProductImage();

  async function handleDelete() {
    try {
      await deleteImage.mutateAsync({ productId, imageId: image.id });
      toast.success(t("deleteSuccess"));
    } catch (error) {
      toast.error(t("deleteError"));
      throw error;
    }
  }

  return (
    <div className="space-y-2 rounded-xl border bg-card p-2">
      <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element -- signed URL, unknown host; mirrors ProductGallery/CatalogProductCard */}
        <img
          src={image.url}
          alt={image.altText ?? t("noAltText")}
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
        {isPrimary ? (
          <Badge className="absolute left-1.5 top-1.5" variant="default">
            {t("primaryBadge")}
          </Badge>
        ) : null}
      </div>
      <p className="truncate text-xs text-muted-foreground">{image.altText ?? t("noAltText")}</p>
      <p className="text-xs text-muted-foreground">{t("displayOrderLabel", { order: image.displayOrder })}</p>
      <div className="flex flex-wrap gap-2">
        <EditImageDialog productId={productId} image={image} />
        <ConfirmDialog
          triggerLabel={t("deleteButton")}
          title={t("deleteDialogTitle")}
          description={t("deleteDialogDescription")}
          confirmLabel={t("deleteConfirm")}
          destructive
          showDefaultSuccessToast={false}
          onConfirm={handleDelete}
        />
      </div>
    </div>
  );
}

/**
 * Image management for an already-created product (see the Ch22 spec's
 * order-of-operations decision: `POST .../images` requires a real
 * `productId`, so this section only ever renders on the edit page, never on
 * `/admin/products/new`). Renders below `ProductForm` inside
 * `AdminProductEditView` once a product has loaded.
 */
export function ProductImagesManager({ productId }: { productId: string }) {
  const t = useTranslations("Admin.productImages");
  const errors = useTranslations("Errors");
  const common = useTranslations("Common");

  const { data, isPending, isError, isFetching, refetch } = useAdminProductImages(productId);
  const uploadImages = useUploadAdminProductImages();

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [clientError, setClientError] = useState<string | null>(null);
  const [altText, setAltText] = useState("");
  const [displayOrder, setDisplayOrder] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Revoke every preview object URL whenever the preview set changes (before
  // building the next set) and on unmount — required so blob: URLs never
  // leak past the lifetime of their preview.
  useEffect(() => {
    return () => {
      for (const url of previews) URL.revokeObjectURL(url);
    };
  }, [previews]);

  function resetSelection() {
    for (const url of previews) URL.revokeObjectURL(url);
    setPreviews([]);
    setSelectedFiles([]);
    setAltText("");
    setDisplayOrder("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    setClientError(null);
    if (files.length === 0) return;

    const validationError = validateImageBatch(files);
    if (validationError) {
      setClientError(clientErrorMessage(t, validationError));
      setSelectedFiles([]);
      for (const url of previews) URL.revokeObjectURL(url);
      setPreviews([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    for (const url of previews) URL.revokeObjectURL(url);
    setSelectedFiles(files);
    setPreviews(files.map((file) => URL.createObjectURL(file)));
  }

  async function handleUpload() {
    if (selectedFiles.length === 0) return;
    try {
      await uploadImages.mutateAsync({
        productId,
        files: selectedFiles,
        altText: altText.trim() || undefined,
        displayOrder: displayOrder.trim() ? Number(displayOrder) : undefined,
      });
      toast.success(t("uploadSuccess"));
      resetSelection();
    } catch (error) {
      toast.error(t(uploadErrorKey(error)));
    }
  }

  if (isPending) {
    return (
      <section className="mt-8 space-y-4">
        <h2 className="text-lg font-semibold">{t("title")}</h2>
        <ImagesSkeleton />
      </section>
    );
  }

  if (isError || !data) {
    return (
      <section className="mt-8 space-y-4">
        <h2 className="text-lg font-semibold">{t("title")}</h2>
        <StatePanel
          kind="error"
          title={t("loadErrorTitle")}
          description={errors("connection")}
          actionLabel={isFetching ? common("retrying") : common("retry")}
          onRetry={() => refetch()}
        />
      </section>
    );
  }

  const primaryId = primaryImageId(data);

  return (
    <section className="mt-8 space-y-4">
      <h2 className="text-lg font-semibold">{t("title")}</h2>

      <div aria-live="polite" className="sr-only">
        {uploadImages.isPending ? t("uploading") : null}
      </div>

      {data.length === 0 ? (
        <StatePanel kind="empty" title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
          {data.map((image) => (
            <ImageCard key={image.id} productId={productId} image={image} isPrimary={image.id === primaryId} />
          ))}
        </div>
      )}

      <div className="space-y-3 rounded-xl border bg-card p-4">
        <div className="space-y-2">
          <Label htmlFor="product-images-file-input">{t("fileInputLabel")}</Label>
          <input
            id="product-images-file-input"
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_IMAGE_MIME_TYPES.join(",")}
            multiple
            onChange={handleFileChange}
            className="block w-full text-sm text-muted-foreground file:mr-3 file:h-8 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:text-sm file:font-medium file:text-primary-foreground"
          />
        </div>

        {clientError ? (
          <p role="alert" className="text-sm text-destructive">
            {clientError}
          </p>
        ) : null}

        {previews.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {previews.map((url, index) => (
              // eslint-disable-next-line @next/next/no-img-element -- local blob: preview URL, not a remote host
              <img key={url} src={url} alt="" className="size-16 rounded-lg border object-cover" data-index={index} />
            ))}
          </div>
        ) : null}

        {selectedFiles.length === 1 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="product-images-alt-text">{t("altTextLabel")}</Label>
              <Input id="product-images-alt-text" value={altText} onChange={(event) => setAltText(event.target.value)} maxLength={500} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-images-display-order">{t("displayOrderInputLabel")}</Label>
              <Input
                id="product-images-display-order"
                type="number"
                min={0}
                step={1}
                value={displayOrder}
                onChange={(event) => setDisplayOrder(event.target.value)}
              />
            </div>
          </div>
        ) : null}

        <Button type="button" onClick={handleUpload} disabled={selectedFiles.length === 0 || uploadImages.isPending}>
          {uploadImages.isPending ? t("uploading") : t("uploadButton")}
        </Button>
      </div>
    </section>
  );
}
