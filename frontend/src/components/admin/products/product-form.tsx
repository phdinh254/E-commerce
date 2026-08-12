"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { getApiErrorMessage } from "@/lib/api/client";
import { useCategories } from "@/lib/hooks/use-categories";
import { useCreateAdminProduct } from "@/lib/hooks/use-create-admin-product";
import { useUpdateAdminProduct } from "@/lib/hooks/use-update-admin-product";
import type { AdminProduct, CreateProductPayload } from "@/lib/api/admin-products";

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_PRICE_VND = 999_999_999_999;
/** Loose-but-real UUID v1-v5 shape — matches how CreateProductDto's
 * `@IsUUID()` validates `categoryId`; we never hardcode a category list, we
 * just guard against submitting a non-UUID value. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildSchema(t: (key: string) => string) {
  return z.object({
    name: z.string().trim().min(1, t("validationNameRequired")).max(255),
    slug: z
      .string()
      .trim()
      .max(255)
      .refine((value) => value === "" || SLUG_PATTERN.test(value), { message: t("validationSlugFormat") }),
    sku: z.string().trim().min(1, t("validationSkuRequired")).max(64),
    shortDescription: z.string().trim().max(500),
    description: z.string().trim(),
    price: z.coerce
      .number({ message: t("validationPriceRequired") })
      .int(t("validationPriceInteger"))
      .min(0, t("validationPriceMin"))
      .max(MAX_PRICE_VND, t("validationPriceMax")),
    categoryId: z.string().regex(UUID_PATTERN, { message: t("validationCategoryRequired") }),
    isActive: z.boolean(),
    isFeatured: z.boolean(),
    featuredOrder: z.union([z.coerce.number().int().min(0).max(1_000_000), z.nan()]).optional(),
  });
}

type ProductFormInput = z.input<ReturnType<typeof buildSchema>>;
type ProductFormOutput = z.output<ReturnType<typeof buildSchema>>;

function emptyValues(): ProductFormInput {
  return {
    name: "",
    slug: "",
    sku: "",
    shortDescription: "",
    description: "",
    price: 0,
    categoryId: "",
    isActive: true,
    isFeatured: false,
    featuredOrder: undefined,
  };
}

function valuesFromProduct(product: AdminProduct): ProductFormInput {
  return {
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    shortDescription: product.shortDescription ?? "",
    description: product.description ?? "",
    price: product.price,
    categoryId: product.category?.id ?? "",
    isActive: product.isActive,
    isFeatured: product.isFeatured,
    featuredOrder: product.featuredOrder,
  };
}

/**
 * Builds the exact whitelisted payload CreateProductDto/UpdateProductDto
 * accept. Optional empty fields are OMITTED (not sent as `""`), matching
 * `@IsOptional()` semantics. On edit, `slug` is ALWAYS included (the field
 * is pre-filled from the loaded product, whether the admin touched it or
 * not) so a name-only edit never implicitly changes the slug — see
 * CreateProductDto's doc comment on `slug`.
 */
function buildPayload(values: ProductFormOutput): CreateProductPayload {
  const payload: CreateProductPayload = {
    name: values.name.trim(),
    sku: values.sku.trim(),
    price: values.price,
    categoryId: values.categoryId,
    isActive: values.isActive,
    isFeatured: values.isFeatured,
  };

  const trimmedSlug = values.slug.trim();
  if (trimmedSlug) payload.slug = trimmedSlug;

  const trimmedShort = values.shortDescription.trim();
  if (trimmedShort) payload.shortDescription = trimmedShort;

  const trimmedDescription = values.description.trim();
  if (trimmedDescription) payload.description = trimmedDescription;

  if (values.isFeatured && typeof values.featuredOrder === "number" && !Number.isNaN(values.featuredOrder)) {
    payload.featuredOrder = values.featuredOrder;
  }

  return payload;
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p className="text-sm text-destructive" role="alert">
      {message}
    </p>
  ) : null;
}

/**
 * One component for both create and edit — `product` present means edit.
 * Fields are exactly what CreateProductDto/UpdateProductDto accept: name,
 * slug, sku, shortDescription, description, price, categoryId, isActive,
 * isFeatured, featuredOrder. Translations/variants/attributes/images are
 * separate concerns (later Ch22 subagents) and are never touched here.
 */
export function ProductForm({ product }: { product?: AdminProduct }) {
  const t = useTranslations("Admin.productForm");
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const categoriesQuery = useCategories();
  const createProduct = useCreateAdminProduct();
  const updateProduct = useUpdateAdminProduct();
  const isEdit = Boolean(product);
  const isPending = createProduct.isPending || updateProduct.isPending;

  const schema = buildSchema(t);
  const form = useForm<ProductFormInput, unknown, ProductFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: product ? valuesFromProduct(product) : emptyValues(),
  });

  // eslint-disable-next-line react-hooks/incompatible-library -- react-hook-form's watch() is a known-safe exception (see admin-data-table.tsx's identical suppression for TanStack Table).
  const isFeatured = form.watch("isFeatured");

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const payload = buildPayload(values);

    try {
      if (isEdit && product) {
        const updated = await updateProduct.mutateAsync({ id: product.id, payload });
        toast.success(t("successUpdate"));
        router.push(`/admin/products/${updated.id}/edit`);
      } else {
        const created = await createProduct.mutateAsync(payload);
        toast.success(t("successCreate"));
        router.push(`/admin/products/${created.id}/edit`);
      }
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) {
        setFormError(t("duplicateError"));
      } else {
        setFormError(getApiErrorMessage(error));
      }
    }
  });

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {formError ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="product-name">{t("nameLabel")}</Label>
          <Input id="product-name" aria-invalid={Boolean(form.formState.errors.name)} {...form.register("name")} />
          <FieldError message={form.formState.errors.name?.message} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-slug">{t("slugLabel")}</Label>
          <Input id="product-slug" aria-invalid={Boolean(form.formState.errors.slug)} {...form.register("slug")} />
          <p className="text-xs text-muted-foreground">{t("slugHelp")}</p>
          <FieldError message={form.formState.errors.slug?.message} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-sku">{t("skuLabel")}</Label>
          <Input id="product-sku" aria-invalid={Boolean(form.formState.errors.sku)} {...form.register("sku")} />
          <FieldError message={form.formState.errors.sku?.message} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-price">{t("priceLabel")}</Label>
          <Input
            id="product-price"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            aria-invalid={Boolean(form.formState.errors.price)}
            {...form.register("price")}
          />
          <FieldError message={form.formState.errors.price?.message} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="product-category">{t("categoryLabel")}</Label>
          <select
            id="product-category"
            aria-invalid={Boolean(form.formState.errors.categoryId)}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
            {...form.register("categoryId")}
          >
            <option value="">{t("categoryPlaceholder")}</option>
            {(categoriesQuery.data ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <FieldError message={form.formState.errors.categoryId?.message} />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="product-short-description">{t("shortDescriptionLabel")}</Label>
          <Textarea id="product-short-description" rows={2} {...form.register("shortDescription")} />
          <FieldError message={form.formState.errors.shortDescription?.message} />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="product-description">{t("descriptionLabel")}</Label>
          <Textarea id="product-description" rows={5} {...form.register("description")} />
          <FieldError message={form.formState.errors.description?.message} />
        </div>

        <Controller
          control={form.control}
          name="isActive"
          render={({ field }) => (
            <label className="flex items-center gap-3 text-sm">
              <Switch checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
              {t("isActiveLabel")}
            </label>
          )}
        />

        <Controller
          control={form.control}
          name="isFeatured"
          render={({ field }) => (
            <label className="flex items-center gap-3 text-sm">
              <Switch checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
              {t("isFeaturedLabel")}
            </label>
          )}
        />

        {isFeatured ? (
          <div className="space-y-2">
            <Label htmlFor="product-featured-order">{t("featuredOrderLabel")}</Label>
            <Input
              id="product-featured-order"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              {...form.register("featuredOrder")}
            />
            <FieldError message={form.formState.errors.featuredOrder?.message} />
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? t("submitting") : isEdit ? t("submitEdit") : t("submitCreate")}
        </Button>
      </div>
    </form>
  );
}
