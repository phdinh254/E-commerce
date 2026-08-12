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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { StatePanel } from "@/components/feedback/state-panel";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatVnd } from "@/components/commerce/price-display";
import { getApiErrorMessage } from "@/lib/api/client";
import { useAdminProductOptions } from "@/lib/hooks/use-admin-product-options";
import { useCreateAdminProductOption } from "@/lib/hooks/use-create-admin-product-option";
import { useAddAdminOptionValue } from "@/lib/hooks/use-add-admin-option-value";
import { useAdminProductVariants } from "@/lib/hooks/use-admin-product-variants";
import { useCreateAdminProductVariant } from "@/lib/hooks/use-create-admin-product-variant";
import { useUpdateAdminProductVariant } from "@/lib/hooks/use-update-admin-product-variant";
import { useAdminVariantAuditLogs } from "@/lib/hooks/use-admin-variant-audit-logs";
import type { AdminOption, AdminVariant, VariantAuditLog } from "@/lib/api/admin-product-variants";

const MAX_PRICE_VND = 999_999_999_999;

/** 409 code thrown by ProductOptionsService.createOption when the product
 * already has >=1 variant (see product-options.service.ts). All other 409s
 * for option/value creation are a plain duplicate-name/value conflict. */
const OPTION_LOCKED_CODE = "PRODUCT_OPTION_LOCKED_BY_EXISTING_VARIANTS";

/** 409 codes thrown by ProductVariantsService.createVariant — distinct
 * messages required per the Ch22-B220 spec so the admin knows whether the
 * SKU or the combination collided. */
const VARIANT_SKU_CONFLICT_CODE = "PRODUCT_VARIANT_SKU_ALREADY_EXISTS";
const VARIANT_COMBINATION_CONFLICT_CODE = "PRODUCT_VARIANT_COMBINATION_ALREADY_EXISTS";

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

/* ------------------------------------------------------------------ *
 * Options
 * ------------------------------------------------------------------ */

function AddValueDialog({ productId, option }: { productId: string; option: AdminOption }) {
  const t = useTranslations("Admin.productVariants");
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const addValue = useAddAdminOptionValue();

  async function handleSubmit() {
    const trimmed = value.trim();
    if (!trimmed) return;
    setError(null);
    try {
      await addValue.mutateAsync({ productId, optionId: option.id, payload: { value: trimmed } });
      toast.success(t("addValueSuccess"));
      setValue("");
      setOpen(false);
    } catch (err) {
      if (conflictCode(err)) {
        setError(t("addValueConflictDuplicate"));
      } else {
        setError(getApiErrorMessage(err));
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setValue("");
          setError(null);
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>{t("addValueButton")}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("addValueDialogTitle", { optionName: option.name })}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={`add-value-${option.id}`}>{t("addValueLabel")}</Label>
          <Input id={`add-value-${option.id}`} value={value} onChange={(event) => setValue(event.target.value)} maxLength={100} />
          <FieldError message={error ?? undefined} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={addValue.isPending}>
            {t("addValueCancel")}
          </Button>
          <Button onClick={handleSubmit} disabled={addValue.isPending || value.trim().length === 0}>
            {addValue.isPending ? t("addValueSubmitting") : t("addValueSubmit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function OptionCard({ productId, option }: { productId: string; option: AdminOption }) {
  const t = useTranslations("Admin.productVariants");
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">{option.name}</h3>
        <AddValueDialog productId={productId} option={option} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {option.values.map((value) => (
          <Badge key={value.id} variant="outline">
            {t("valueBadgeLabel", { value: value.value })}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function AddOptionForm({ productId }: { productId: string }) {
  const t = useTranslations("Admin.productVariants");
  const [name, setName] = useState("");
  const [values, setValues] = useState<string[]>([""]);
  const [error, setError] = useState<string | null>(null);
  const createOption = useCreateAdminProductOption();

  const trimmedValues = values.map((v) => v.trim());
  const isValid = name.trim().length > 0 && trimmedValues.every((v) => v.length > 0) && trimmedValues.length > 0;

  function updateValue(index: number, next: string) {
    setValues((prev) => prev.map((v, i) => (i === index ? next : v)));
  }

  function addValueField() {
    setValues((prev) => [...prev, ""]);
  }

  function removeValueField(index: number) {
    setValues((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit() {
    if (!isValid) return;
    setError(null);
    try {
      await createOption.mutateAsync({
        productId,
        payload: { name: name.trim(), values: trimmedValues.map((value) => ({ value })) },
      });
      toast.success(t("addOptionSuccess"));
      setName("");
      setValues([""]);
    } catch (err) {
      const code = conflictCode(err);
      if (code === OPTION_LOCKED_CODE) {
        setError(t("addOptionConflictLocked"));
      } else if (code) {
        setError(t("addOptionConflictDuplicate"));
      } else {
        setError(getApiErrorMessage(err));
      }
    }
  }

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <h3 className="font-medium">{t("addOptionTitle")}</h3>
      <FieldError message={error ?? undefined} />
      <div className="space-y-2">
        <Label htmlFor="new-option-name">{t("addOptionNameLabel")}</Label>
        <Input id="new-option-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} />
      </div>
      <div className="space-y-2">
        <Label>{t("addOptionValuesLabel")}</Label>
        {values.map((value, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              aria-label={t("addOptionValuePlaceholder", { index: index + 1 })}
              placeholder={t("addOptionValuePlaceholder", { index: index + 1 })}
              value={value}
              onChange={(event) => updateValue(index, event.target.value)}
              maxLength={100}
            />
            {values.length > 1 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={t("addOptionRemoveValueButton", { index: index + 1 })}
                onClick={() => removeValueField(index)}
              >
                &times;
              </Button>
            ) : null}
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={addValueField}>
          {t("addOptionAddValueButton")}
        </Button>
      </div>
      <Button type="button" onClick={handleSubmit} disabled={!isValid || createOption.isPending}>
        {createOption.isPending ? t("addOptionSubmitting") : t("addOptionSubmit")}
      </Button>
    </div>
  );
}

function OptionsSection({ productId, hasVariants }: { productId: string; hasVariants: boolean }) {
  const t = useTranslations("Admin.productVariants");
  const errors = useTranslations("Errors");
  const common = useTranslations("Common");
  const { data, isPending, isError, isFetching, refetch } = useAdminProductOptions(productId);

  if (isPending) {
    return (
      <div className="space-y-4">
        <h3 className="text-base font-semibold">{t("optionsTitle")}</h3>
        <SectionSkeleton label={t("optionsLoading")} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-4">
        <h3 className="text-base font-semibold">{t("optionsTitle")}</h3>
        <StatePanel
          kind="error"
          title={t("optionsLoadErrorTitle")}
          description={errors("connection")}
          actionLabel={isFetching ? common("retrying") : common("retry")}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-base font-semibold">{t("optionsTitle")}</h3>

      {data.length === 0 ? (
        <StatePanel kind="empty" title={t("optionsEmptyTitle")} description={t("optionsEmptyDescription")} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {data.map((option) => (
            <OptionCard key={option.id} productId={productId} option={option} />
          ))}
        </div>
      )}

      {hasVariants ? (
        <div className="rounded-xl border border-dashed bg-muted/40 p-4 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">{t("addOptionLockedTitle")}</p>
          <p className="mt-1">{t("addOptionLockedDescription")}</p>
        </div>
      ) : (
        <AddOptionForm productId={productId} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Variant create
 * ------------------------------------------------------------------ */

/** An empty string (an untouched/cleared optional number input) must become
 * `undefined`, not `0` — `z.coerce.number()` alone would coerce `""` to `0`
 * (`Number("") === 0`), which would silently send `price: 0`/`stock: 0`
 * instead of omitting the field, defeating the backend's snapshot-on-omit
 * behavior for `price` and its default-to-0 behavior for `stock`. */
function emptyToUndefined(value: unknown): unknown {
  return value === "" || value === undefined ? undefined : value;
}

function buildCreateVariantSchema(t: (key: string) => string) {
  return z.object({
    sku: z.string().trim().min(1, t("skuLabel")).max(64),
    price: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).max(MAX_PRICE_VND).optional()),
    stock: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).max(1_000_000_000).optional()),
    isActive: z.boolean(),
  });
}

type CreateVariantInput = z.input<ReturnType<typeof buildCreateVariantSchema>>;
type CreateVariantOutput = z.output<ReturnType<typeof buildCreateVariantSchema>>;

function CreateVariantForm({ productId, options }: { productId: string; options: AdminOption[] }) {
  const t = useTranslations("Admin.productVariants");
  const [formError, setFormError] = useState<string | null>(null);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const createVariant = useCreateAdminProductVariant();

  const schema = buildCreateVariantSchema(t);
  const form = useForm<CreateVariantInput, unknown, CreateVariantOutput>({
    resolver: zodResolver(schema),
    defaultValues: { sku: "", price: undefined, stock: undefined, isActive: true },
  });

  const allSelected = options.length > 0 && options.every((option) => Boolean(selections[option.id]));

  // eslint-disable-next-line react-hooks/incompatible-library -- react-hook-form's watch() is a known-safe exception (see product-form.tsx's identical suppression).
  const isActive = form.watch("isActive");

  const submit = form.handleSubmit(async (values) => {
    if (!allSelected) return;
    setFormError(null);

    const optionValueIds = options.map((option) => selections[option.id]);
    const payload: {
      sku: string;
      price?: number;
      stock?: number;
      optionValueIds: string[];
      isActive: boolean;
    } = {
      sku: values.sku.trim(),
      optionValueIds,
      isActive: values.isActive,
    };
    if (typeof values.price === "number" && !Number.isNaN(values.price)) payload.price = values.price;
    if (typeof values.stock === "number" && !Number.isNaN(values.stock)) payload.stock = values.stock;

    try {
      await createVariant.mutateAsync({ productId, payload });
      toast.success(t("createVariantSuccess"));
      form.reset({ sku: "", price: undefined, stock: undefined, isActive: true });
      setSelections({});
    } catch (error) {
      const code = conflictCode(error);
      if (code === VARIANT_SKU_CONFLICT_CODE) {
        setFormError(t("skuConflictError"));
      } else if (code === VARIANT_COMBINATION_CONFLICT_CODE) {
        setFormError(t("combinationConflictError"));
      } else if (code) {
        setFormError(t("variantConflictErrorGeneric"));
      } else {
        setFormError(getApiErrorMessage(error));
      }
    }
  });

  if (options.length === 0) {
    return (
      <div className="rounded-xl border border-dashed bg-muted/40 p-4 text-sm text-muted-foreground">
        {t("noOptionsMessage")}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-4" noValidate>
      <h3 className="font-medium">{t("createVariantTitle")}</h3>
      {formError ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="new-variant-sku">{t("skuLabel")}</Label>
          <Input id="new-variant-sku" aria-invalid={Boolean(form.formState.errors.sku)} {...form.register("sku")} />
          <p className="text-xs text-muted-foreground">{t("skuHint")}</p>
          <FieldError message={form.formState.errors.sku?.message} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="new-variant-price">{t("priceLabel")}</Label>
          <Input id="new-variant-price" type="number" min={0} step={1} inputMode="numeric" {...form.register("price")} />
          <p className="text-xs text-muted-foreground">{t("priceHelp")}</p>
          <FieldError message={form.formState.errors.price?.message} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="new-variant-stock">{t("stockLabel")}</Label>
          <Input id="new-variant-stock" type="number" min={0} step={1} inputMode="numeric" {...form.register("stock")} />
          <FieldError message={form.formState.errors.stock?.message} />
        </div>

        <label className="flex items-center gap-3 text-sm">
          <Switch
            checked={isActive}
            onCheckedChange={(checked) => form.setValue("isActive", checked === true)}
          />
          {t("isActiveLabel")}
        </label>
      </div>

      <div className="space-y-4">
        {options.map((option) => (
          <div key={option.id} className="space-y-2">
            <Label>{t("optionGroupLabel", { name: option.name })}</Label>
            <RadioGroup
              value={selections[option.id] ?? ""}
              onValueChange={(value) => setSelections((prev) => ({ ...prev, [option.id]: value }))}
              className="flex flex-row flex-wrap gap-3"
            >
              {option.values.map((value) => (
                <label key={value.id} className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm has-[[data-state=checked]]:border-primary">
                  <RadioGroupItem value={value.id} />
                  {value.value}
                </label>
              ))}
            </RadioGroup>
          </div>
        ))}
      </div>

      <Button type="submit" disabled={!allSelected || createVariant.isPending}>
        {createVariant.isPending ? t("creatingVariant") : t("submitCreateVariant")}
      </Button>
    </form>
  );
}

/* ------------------------------------------------------------------ *
 * Variant edit
 * ------------------------------------------------------------------ */

function buildUpdateVariantSchema(t: (key: string) => string) {
  return z.object({
    price: z.coerce.number().int().min(0).max(MAX_PRICE_VND),
    stock: z.coerce.number().int().min(0).max(1_000_000_000),
    isActive: z.boolean(),
    reason: z.string().trim().min(1, t("reasonRequiredError")).max(500),
  });
}

type UpdateVariantInput = z.input<ReturnType<typeof buildUpdateVariantSchema>>;
type UpdateVariantOutput = z.output<ReturnType<typeof buildUpdateVariantSchema>>;

function EditVariantDialog({ productId, variant }: { productId: string; variant: AdminVariant }) {
  const t = useTranslations("Admin.productVariants");
  const [open, setOpen] = useState(false);
  const updateVariant = useUpdateAdminProductVariant();

  const schema = buildUpdateVariantSchema(t);
  const form = useForm<UpdateVariantInput, unknown, UpdateVariantOutput>({
    resolver: zodResolver(schema),
    defaultValues: { price: variant.price, stock: variant.stock, isActive: variant.isActive, reason: "" },
  });

  // eslint-disable-next-line react-hooks/incompatible-library -- react-hook-form's watch() is a known-safe exception (see product-form.tsx's identical suppression).
  const isActive = form.watch("isActive");

  const submit = form.handleSubmit(async (values) => {
    try {
      await updateVariant.mutateAsync({
        productId,
        variantId: variant.id,
        payload: {
          price: values.price,
          stock: values.stock,
          isActive: values.isActive,
          reason: values.reason.trim(),
        },
      });
      toast.success(t("editSuccess"));
      setOpen(false);
    } catch {
      toast.error(t("editError"));
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          form.reset({ price: variant.price, stock: variant.stock, isActive: variant.isActive, reason: "" });
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" aria-label={t("editButtonLabel", { sku: variant.sku })} />}>
        {t("editButton")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("editDialogTitle", { sku: variant.sku })}</DialogTitle>
          <DialogDescription>{t("editDialogDescription")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <div className="space-y-2">
            <Label htmlFor={`edit-price-${variant.id}`}>{t("priceLabel")}</Label>
            <Input id={`edit-price-${variant.id}`} type="number" min={0} step={1} {...form.register("price")} />
            <FieldError message={form.formState.errors.price?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-stock-${variant.id}`}>{t("stockLabel")}</Label>
            <Input id={`edit-stock-${variant.id}`} type="number" min={0} step={1} {...form.register("stock")} />
            <FieldError message={form.formState.errors.stock?.message} />
          </div>
          <label className="flex items-center gap-3 text-sm">
            <Switch
              checked={isActive}
              onCheckedChange={(checked) => form.setValue("isActive", checked === true)}
            />
            {t("isActiveLabel")}
          </label>
          <div className="space-y-2">
            <Label htmlFor={`edit-reason-${variant.id}`}>{t("reasonLabel")}</Label>
            <Input id={`edit-reason-${variant.id}`} aria-invalid={Boolean(form.formState.errors.reason)} maxLength={500} {...form.register("reason")} />
            <FieldError message={form.formState.errors.reason?.message} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={updateVariant.isPending}>
              {t("editCancel")}
            </Button>
            <Button type="submit" disabled={updateVariant.isPending}>
              {updateVariant.isPending ? t("editSaving") : t("editSave")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ *
 * Audit log
 * ------------------------------------------------------------------ */

function AuditLogRow({ log }: { log: VariantAuditLog }) {
  const t = useTranslations("Admin.productVariants");
  const changeTypeLabel = log.changeType === "PRICE" ? t("auditLogChangeTypePrice") : t("auditLogChangeTypeStock");
  return (
    <TableRow>
      <TableCell className="text-xs text-muted-foreground">{new Date(log.createdAt).toLocaleString()}</TableCell>
      <TableCell>{changeTypeLabel}</TableCell>
      <TableCell>{t("auditLogOldNew", { oldValue: log.oldValue, newValue: log.newValue })}</TableCell>
      <TableCell className="max-w-xs truncate">{t("auditLogReasonLabel", { reason: log.reason })}</TableCell>
      <TableCell className="text-xs text-muted-foreground">{t("auditLogActorLabel", { actorId: log.actorUserId })}</TableCell>
    </TableRow>
  );
}

function AuditLogDialog({ productId, variant }: { productId: string; variant: AdminVariant }) {
  const t = useTranslations("Admin.productVariants");
  const errors = useTranslations("Errors");
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const { data, isPending, isError } = useAdminVariantAuditLogs(productId, variant.id, page, open);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setPage(1);
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" aria-label={t("auditLogButtonLabel", { sku: variant.sku })} />}>
        {t("auditLogButton")}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("auditLogDialogTitle", { sku: variant.sku })}</DialogTitle>
        </DialogHeader>

        {isPending ? (
          <div role="status" aria-label={t("auditLogLoading")}>
            <Skeleton className="h-32 w-full" />
          </div>
        ) : isError || !data ? (
          <StatePanel kind="error" title={t("auditLogLoadErrorTitle")} description={errors("connection")} />
        ) : data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("auditLogEmpty")}</p>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("auditLogColumnTimestamp")}</TableHead>
                  <TableHead>{t("auditLogColumnChangeType")}</TableHead>
                  <TableHead>{t("auditLogColumnValue")}</TableHead>
                  <TableHead>{t("auditLogColumnReason")}</TableHead>
                  <TableHead>{t("auditLogColumnActor")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((log) => (
                  <AuditLogRow key={log.id} log={log} />
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                {t("auditLogPageInfo", { page: data.meta.page, totalPages: Math.max(1, data.meta.totalPages) })}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={data.meta.page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  {t("auditLogPrevPage")}
                </Button>
                <Button variant="outline" size="sm" disabled={data.meta.page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>
                  {t("auditLogNextPage")}
                </Button>
              </div>
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("auditLogClose")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ *
 * Variants list + section
 * ------------------------------------------------------------------ */

function combinationLabel(variant: AdminVariant): string {
  return variant.optionValues.map((ov) => ov.value).join(" / ");
}

function VariantsSection({ productId, options, variants }: { productId: string; options: AdminOption[]; variants: AdminVariant[] }) {
  const t = useTranslations("Admin.productVariants");

  return (
    <div className="space-y-4">
      <h3 className="text-base font-semibold">{t("variantsTitle")}</h3>

      {variants.length === 0 ? (
        <StatePanel kind="empty" title={t("variantsEmptyTitle")} description={t("variantsEmptyDescription")} />
      ) : (
        <div className="rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columnSku")}</TableHead>
                <TableHead>{t("columnCombination")}</TableHead>
                <TableHead>{t("columnPrice")}</TableHead>
                <TableHead>{t("columnStock")}</TableHead>
                <TableHead>{t("columnStatus")}</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">{t("columnActionsLabel")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {variants.map((variant) => (
                <TableRow key={variant.id}>
                  <TableCell className="font-medium">{variant.sku}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{combinationLabel(variant)}</TableCell>
                  <TableCell className="text-sm">{formatVnd(variant.price)}</TableCell>
                  <TableCell className="text-sm">{variant.stock}</TableCell>
                  <TableCell>
                    <Badge variant={variant.isActive ? "default" : "outline"}>
                      {variant.isActive ? t("statusActive") : t("statusInactive")}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <EditVariantDialog productId={productId} variant={variant} />
                      <AuditLogDialog productId={productId} variant={variant} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <CreateVariantForm productId={productId} options={options} />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Entry point
 * ------------------------------------------------------------------ */

/**
 * Option + variant management for an already-created product — mirrors
 * `ProductImagesManager`'s shape (only renders once a real `productId`
 * exists, its own list/create/update sub-flows, targeted cache
 * invalidation). Renders below `ProductImagesManager` inside
 * `AdminProductEditView`. A later Ch22-B221 ProductAttribute section should
 * render below this one, in its own file/component — attributes don't
 * participate in combination keys and are a fully independent concern (see
 * docs/product-variant-business-rules.md's "Khái niệm" section).
 */
export function ProductVariantsManager({ productId }: { productId: string }) {
  const t = useTranslations("Admin.productVariants");
  const errors = useTranslations("Errors");
  const common = useTranslations("Common");

  const optionsQuery = useAdminProductOptions(productId);
  const variantsQuery = useAdminProductVariants(productId);

  if (optionsQuery.isPending || variantsQuery.isPending) {
    return (
      <section className="mt-8 space-y-4">
        <h2 className="text-lg font-semibold">{t("variantsTitle")}</h2>
        <SectionSkeleton label={t("variantsLoading")} />
      </section>
    );
  }

  if (variantsQuery.isError || !variantsQuery.data) {
    return (
      <section className="mt-8 space-y-4">
        <h2 className="text-lg font-semibold">{t("variantsTitle")}</h2>
        <StatePanel
          kind="error"
          title={t("variantsLoadErrorTitle")}
          description={errors("connection")}
          actionLabel={variantsQuery.isFetching ? common("retrying") : common("retry")}
          onRetry={() => variantsQuery.refetch()}
        />
      </section>
    );
  }

  const options = optionsQuery.data ?? [];
  const variants = variantsQuery.data;

  return (
    <section className="mt-8 space-y-8">
      <OptionsSection productId={productId} hasVariants={variants.length > 0} />
      <VariantsSection productId={productId} options={options} variants={variants} />
    </section>
  );
}
