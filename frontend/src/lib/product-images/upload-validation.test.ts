import { describe, it, expect } from "vitest";
import { validateImageBatch, ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES, MAX_IMAGES_PER_BULK_UPLOAD } from "./upload-validation";

function makeFile(name: string, type: string, size: number) {
  const file = new File([new Uint8Array(size)], name, { type });
  return file;
}

describe("upload-validation constants", () => {
  it("mirrors the backend's exact allowlist and limits", () => {
    expect(ALLOWED_IMAGE_MIME_TYPES).toEqual(["image/jpeg", "image/png", "image/webp"]);
    expect(MAX_IMAGE_SIZE_BYTES).toBe(5 * 1024 * 1024);
    expect(MAX_IMAGES_PER_BULK_UPLOAD).toBe(10);
  });

  it("never includes image/svg+xml", () => {
    expect(ALLOWED_IMAGE_MIME_TYPES).not.toContain("image/svg+xml");
  });
});

describe("validateImageBatch", () => {
  it("passes a single valid file", () => {
    expect(validateImageBatch([makeFile("a.jpg", "image/jpeg", 100)])).toBeNull();
  });

  it("rejects a disallowed MIME type", () => {
    const result = validateImageBatch([makeFile("a.svg", "image/svg+xml", 100)]);
    expect(result).toEqual({ kind: "invalidType", fileName: "a.svg" });
  });

  it("rejects a file over 5MB", () => {
    const result = validateImageBatch([makeFile("big.jpg", "image/jpeg", MAX_IMAGE_SIZE_BYTES + 1)]);
    expect(result).toEqual({ kind: "tooLarge", fileName: "big.jpg" });
  });

  it("rejects a batch of more than 10 files", () => {
    const files = Array.from({ length: 11 }, (_, i) => makeFile(`f${i}.jpg`, "image/jpeg", 10));
    const result = validateImageBatch(files);
    expect(result).toEqual({ kind: "tooManyFiles" });
  });

  it("accepts exactly 10 files", () => {
    const files = Array.from({ length: 10 }, (_, i) => makeFile(`f${i}.jpg`, "image/jpeg", 10));
    expect(validateImageBatch(files)).toBeNull();
  });
});
