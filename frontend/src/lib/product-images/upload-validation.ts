/**
 * Mirrors, value-for-value,
 * `backend/src/modules/products/images/upload-validation.constants.ts`. This
 * is a client-side UX convenience ONLY — the backend re-validates every
 * upload regardless and remains the sole source of truth; nothing here is
 * ever trusted as authoritative. SVG is deliberately excluded (XSS vector —
 * see the backend file's doc comment), do not add it here either.
 */
export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGES_PER_BULK_UPLOAD = 10;

export type ImageValidationErrorKind = "invalidType" | "tooLarge" | "tooManyFiles";

export interface ImageValidationError {
  kind: ImageValidationErrorKind;
  fileName?: string;
}

/** Validates a candidate file batch before it's ever sent to the network.
 * Returns the first violation found, or `null` if the whole batch is clean. */
export function validateImageBatch(files: File[]): ImageValidationError | null {
  if (files.length > MAX_IMAGES_PER_BULK_UPLOAD) {
    return { kind: "tooManyFiles" };
  }
  for (const file of files) {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
      return { kind: "invalidType", fileName: file.name };
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      return { kind: "tooLarge", fileName: file.name };
    }
  }
  return null;
}
