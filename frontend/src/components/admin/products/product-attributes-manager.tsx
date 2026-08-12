"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useTranslations } from "next-intl";
import { isAxiosError } from "axios";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { StatePanel } from "@/components/feedback/state-panel";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { getApiErrorMessage } from "@/lib/api/client";
import { useAdminProductAttributes } from "@/lib/hooks/use-admin-product-attributes";
import { useCreateAdminProductAttribute } from "@/lib/hooks/use-create-admin-product-attribute";
import { useUpdateAdminProductAttribute } from "@/lib/hooks/use-update-admin-product-attribute";
import { useDeleteAdminProductAttribute } from "@/lib/hooks/use-delete-admin-product-attribute";
import type { AdminAttribute } from "@/lib/api/admin-product-attributes";

/** 409 code thrown by ProductAttributesService on a duplicate (case-insensitive)
 * attribute name within the same product, both on create and on rename. */
const ATTRIBUTE_NAME_CONFLICT_CODE = "PRODUCT_ATTRIBUTE_NAME_ALREADY_EXISTS";

function conflictCode(error: unknown): string | undefined {
  if (isAxiosError(error) && error.response?.status === 409) {
    const data = error.response.data as { code?: string } | undefined;
    return data?.code;
  }
  return undefined;
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p className="text-sm text-destructive" role="alert">
      {message}
    </p>
  ) : null;
}

function SectionSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-3" role="status" aria-label={label}>
      <Skeleton className="h-14 w-full rounded-lg" />
      <Skeleton className="h-14 w-full rounded-lg" />
    </div>
  );
}

/** "value unit" (e.g. "250 g"), gracefully omitting a null/absent unit. */
function formatValueWithUnit(attribute: AdminAttribute): string {
  return attribute.unit ? `${attribute.value} ${attribute.unit}` : attribute.value;
}

/** An empty string (an untouched/cleared optional field) must become
 * `undefined`, not be preserved as `""` — mirrors
 * product-variants-manager.tsx's identical `emptyToUndefined` helper. */
function emptyToUndefined(value: unknown): unknown {
  return value === "" || value === undefined ? undefined : value;
}

/* ------------------------------------------------------------------ *
 * Create
 * ------------------------------------------------------------------ */

function buildAttributeSchema(t: (key: string) => string) {
  return z.object({
    name: z.string().trim().min(1, t("nameRequiredError")).max(100, t("nameMaxLengthError")),
    value: z.string().trim().min(1, t("valueRequiredError")).max(500, t("valueMaxLengthError")),
    unit: z.preprocess(emptyToUndefined, z.string().trim().max(50, t("unitMaxLengthError")).optional()),
    displayOrder: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).max(10_000).optional()),
    isVisible: z.boolean(),
  });
}

type AttributeFormInput = z.input<ReturnType<typeof buildAttributeSchema>>;
type AttributeFormOutput = z.output<ReturnType<typeof buildAttributeSchema>>;

function CreateAttributeForm({ productId }: { productId: string }) {
  const t = useTranslations("Admin.productAttributes");
  const [formError, setFormError] = useState<string | null>(null);
  const createAttribute = useCreateAdminProductAttribute();

  const schema = buildAttributeSchema(t);
  const form = useForm<AttributeFormInput, unknown, AttributeFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", value: "", unit: "", displayOrder: undefined, isVisible: true },
  });

  // eslint-disable-next-line react-hooks/incompatible-library -- react-hook-form's watch() is a known-safe exception (see product-form.tsx's identical suppression).
  const isVisible = form.watch("isVisible");

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const payload: {
      name: string;
      value: string;
      unit?: string;
      displayOrder?: number;
      isVisible: boolean;
    } = {
      name: values.name.trim(),
      value: values.value.trim(),
      isVisible: values.isVisible,
    };
    if (typeof values.unit === "string" && values.unit.trim().length > 0) payload.unit = values.unit.trim();
    if (typeof values.displayOrder === "number" && !Number.isNaN(values.displayOrder)) {
      payload.displayOrder = values.displayOrder;
    }

    try {
      await createAttribute.mutateAsync({ productId, payload });
      toast.success(t("createSuccess"));
      form.reset({ name: "", value: "", unit: "", displayOrder: undefined, isVisible: true });
    } catch (error) {
      const code = conflictCode(error);
      if (code === ATTRIBUTE_NAME_CONFLICT_CODE) {
        setFormError(t("nameConflictError", { name: values.name.trim() }));
      } else {
        setFormError(getApiErrorMessage(error));
      }
      // Preserve entered form data on failure (no form.reset here) so the
      // admin can fix the conflicting field without retyping everything.
    }
  });

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-4" noValidate>
      <h3 className="font-medium">{t("createTitle")}</h3>
      {formError ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="new-attribute-name">{t("nameLabel")}</Label>
          <Input id="new-attribute-name" aria-invalid={Boolean(form.formState.errors.name)} maxLength={100} {...form.register("name")} />
          <FieldError message={form.formState.errors.name?.message} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="new-attribute-value">{t("valueLabel")}</Label>
          <Input id="new-attribute-value" aria-invalid={Boolean(form.formState.errors.value)} maxLength={500} {...form.register("value")} />
          <FieldError message={form.formState.errors.value?.message} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="new-attribute-unit">{t("unitLabel")}</Label>
          <Input id="new-attribute-unit" maxLength={50} {...form.register("unit")} />
          <FieldError message={form.formState.errors.unit?.message} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="new-attribute-display-order">{t("displayOrderLabel")}</Label>
          <Input id="new-attribute-display-order" type="number" min={0} step={1} inputMode="numeric" {...form.register("displayOrder")} />
          <FieldError message={form.formState.errors.displayOrder?.message} />
        </div>

        <label className="flex items-center gap-3 text-sm">
          <Switch checked={isVisible} onCheckedChange={(checked) => form.setValue("isVisible", checked === true)} />
          {t("isVisibleLabel")}
        </label>
      </div>

      <Button type="submit" disabled={createAttribute.isPending}>
        {createAttribute.isPending ? t("creating") : t("submitCreate")}
      </Button>
    </form>
  );
}

/* ------------------------------------------------------------------ *
 * Edit
 * ------------------------------------------------------------------ */

function EditAttributeDialog({ productId, attribute }: { productId: string; attribute: AdminAttribute }) {
  const t = useTranslations("Admin.productAttributes");
  const [open, setOpen] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const updateAttribute = useUpdateAdminProductAttribute();

  const schema = buildAttributeSchema(t);
  const form = useForm<AttributeFormInput, unknown, AttributeFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: attribute.name,
      value: attribute.value,
      unit: attribute.unit ?? "",
      displayOrder: attribute.displayOrder,
      isVisible: attribute.isVisible,
    },
  });

  // eslint-disable-next-line react-hooks/incompatible-library -- react-hook-form's watch() is a known-safe exception (see product-form.tsx's identical suppression).
  const isVisible = form.watch("isVisible");

  const submit = form.handleSubmit(async (values) => {
    setDialogError(null);
    // Full-form-resend convention, mirroring EditVariantDialog's
    // UpdateVariantPayload (always sends price/stock/isActive/reason
    // together) rather than diffing which fields actually changed.
    try {
      await updateAttribute.mutateAsync({
        productId,
        attributeId: attribute.id,
        payload: {
          name: values.name.trim(),
          value: values.value.trim(),
          // Always send `unit` (never omit) so clearing the input to empty
          // actually clears the stored unit — a PATCH omitting `unit`
          // leaves the previous value untouched (see
          // ProductAttributesService.update's `dto.unit !== undefined`
          // check), which would silently defeat this full-form-resend edit.
          unit: typeof values.unit === "string" ? values.unit.trim() : "",
          displayOrder: values.displayOrder ?? 0,
          isVisible: values.isVisible,
        },
      });
      toast.success(t("editSuccess"));
      setOpen(false);
    } catch (error) {
      const code = conflictCode(error);
      if (code === ATTRIBUTE_NAME_CONFLICT_CODE) {
        setDialogError(t("nameConflictError", { name: values.name.trim() }));
      } else {
        setDialogError(t("editError"));
      }
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDialogError(null);
          form.reset({
            name: attribute.name,
            value: attribute.value,
            unit: attribute.unit ?? "",
            displayOrder: attribute.displayOrder,
            isVisible: attribute.isVisible,
          });
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" aria-label={t("editButtonLabel", { name: attribute.name })} />}>
        {t("editButton")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("editDialogTitle", { name: attribute.name })}</DialogTitle>
          <DialogDescription>{t("editDialogDescription")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3" noValidate>
          {dialogError ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
              {dialogError}
            </p>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor={`edit-attribute-name-${attribute.id}`}>{t("nameLabel")}</Label>
            <Input
              id={`edit-attribute-name-${attribute.id}`}
              aria-invalid={Boolean(form.formState.errors.name)}
              maxLength={100}
              {...form.register("name")}
            />
            <FieldError message={form.formState.errors.name?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-attribute-value-${attribute.id}`}>{t("valueLabel")}</Label>
            <Input
              id={`edit-attribute-value-${attribute.id}`}
              aria-invalid={Boolean(form.formState.errors.value)}
              maxLength={500}
              {...form.register("value")}
            />
            <FieldError message={form.formState.errors.value?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-attribute-unit-${attribute.id}`}>{t("unitLabel")}</Label>
            <Input id={`edit-attribute-unit-${attribute.id}`} maxLength={50} {...form.register("unit")} />
            <FieldError message={form.formState.errors.unit?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-attribute-display-order-${attribute.id}`}>{t("displayOrderLabel")}</Label>
            <Input
              id={`edit-attribute-display-order-${attribute.id}`}
              type="number"
              min={0}
              step={1}
              {...form.register("displayOrder")}
            />
          </div>
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={isVisible} onCheckedChange={(checked) => form.setValue("isVisible", checked === true)} />
            {t("isVisibleLabel")}
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={updateAttribute.isPending}>
              {t("editCancel")}
            </Button>
            <Button type="submit" disabled={updateAttribute.isPending}>
              {updateAttribute.isPending ? t("editSaving") : t("editSave")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ *
 * Delete
 * ------------------------------------------------------------------ */

function DeleteAttributeButton({ productId, attribute }: { productId: string; attribute: AdminAttribute }) {
  const t = useTranslations("Admin.productAttributes");
  const deleteAttribute = useDeleteAdminProductAttribute();

  async function handleDelete() {
    try {
      await deleteAttribute.mutateAsync({ productId, attributeId: attribute.id });
      toast.success(t("deleteSuccess"));
    } catch (error) {
      toast.error(t("deleteError"));
      throw error;
    }
  }

  return (
    <ConfirmDialog
      triggerLabel={t("deleteButton")}
      title={t("deleteDialogTitle", { name: attribute.name })}
      description={t("deleteDialogDescription")}
      confirmLabel={t("deleteConfirm")}
      destructive
      showDefaultSuccessToast={false}
      onConfirm={handleDelete}
    />
  );
}

/* ------------------------------------------------------------------ *
 * List + section
 * ------------------------------------------------------------------ */

function AttributesTable({ productId, attributes }: { productId: string; attributes: AdminAttribute[] }) {
  const t = useTranslations("Admin.productAttributes");
  return (
    <div className="rounded-2xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("columnName")}</TableHead>
            <TableHead>{t("columnValue")}</TableHead>
            <TableHead>{t("columnDisplayOrder")}</TableHead>
            <TableHead>{t("columnVisibility")}</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">{t("columnActionsLabel")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {attributes.map((attribute) => (
            <TableRow key={attribute.id}>
              <TableCell className="font-medium">{attribute.name}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{formatValueWithUnit(attribute)}</TableCell>
              <TableCell className="text-sm">{attribute.displayOrder}</TableCell>
              <TableCell>
                <Badge variant={attribute.isVisible ? "default" : "outline"}>
                  {attribute.isVisible ? t("visibleBadge") : t("hiddenBadge")}
                </Badge>
              </TableCell>
              <TableCell>
                <div className="flex justify-end gap-2">
                  <EditAttributeDialog productId={productId} attribute={attribute} />
                  <DeleteAttributeButton productId={productId} attribute={attribute} />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * ProductAttribute management for an already-created product — Ch22-B221.
 * Mirrors `ProductImagesManager`/`ProductVariantsManager`'s overall shape
 * (only renders once a real `productId` exists, its own list/create/edit/
 * delete sub-flows, Skeleton/empty/error states, targeted cache
 * invalidation) but for the FLAT ProductAttribute model, not the Option/
 * Variant combination model.
 *
 * Deliberately independent of any variant/option state: per
 * docs/product-variant-business-rules.md's "Khái niệm" section, a
 * ProductAttribute is a descriptive spec (Xuất xứ, Chất liệu, Bảo hành, ...)
 * that never participates in a combination key and is not a ProductOption —
 * adding/editing/removing one never creates a variant and is never gated
 * behind the product's variant count (contrast with `OptionsSection` in
 * product-variants-manager.tsx, which DOES lock new-option creation once
 * `variants.length > 0`). This component does not even fetch variant/option
 * data, so that gating is structurally impossible here.
 *
 * Renders below `ProductVariantsManager` inside `AdminProductEditView`.
 */
export function ProductAttributesManager({ productId }: { productId: string }) {
  const t = useTranslations("Admin.productAttributes");
  const errors = useTranslations("Errors");
  const common = useTranslations("Common");

  const { data, isPending, isError, isFetching, refetch } = useAdminProductAttributes(productId);

  if (isPending) {
    return (
      <section className="mt-8 space-y-4">
        <h2 className="text-lg font-semibold">{t("title")}</h2>
        <SectionSkeleton label={t("loading")} />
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

  return (
    <section className="mt-8 space-y-4">
      <h2 className="text-lg font-semibold">{t("title")}</h2>

      {data.length === 0 ? (
        <StatePanel kind="empty" title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <AttributesTable productId={productId} attributes={data} />
      )}

      <CreateAttributeForm productId={productId} />
    </section>
  );
}
