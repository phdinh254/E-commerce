import { describe, expect, it } from "vitest";
import { queryKeys } from "@/lib/api/query-keys";

describe("localized query keys", () => {
  it("normalizes locale segments for every localized catalog resource", () => {
    expect(queryKeys.categories.all("EN-us")).toEqual(["categories", "en"]);
    expect(queryKeys.products.list("EN-us", { page: 1 })).toEqual(["products", "list", "en", { page: 1 }]);
    expect(queryKeys.products.detail("fr", "slug")).toEqual(["products", "detail", "vi", "slug"]);
    expect(queryKeys.products.related("en", "cat")).toEqual(["products", "related", "en", "cat"]);
    expect(queryKeys.products.options("en", "p1")).toEqual(["products", "options", "en", "p1"]);
    expect(queryKeys.products.attributes("en", "p1")).toEqual(["products", "attributes", "en", "p1"]);
    expect(queryKeys.products.variants("en", "p1")).toEqual(["products", "variants", "en", "p1"]);
  });

  it("keeps images locale-neutral because backend altText is not localized", () => {
    expect(queryKeys.products.images("p1")).toEqual(["products", "images", "p1"]);
  });
});
