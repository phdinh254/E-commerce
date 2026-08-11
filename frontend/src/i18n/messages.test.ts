import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import vi from "../../messages/vi.json";

type MessageTree = { [key: string]: string | MessageTree };

function flattenMessages(tree: MessageTree, prefix = ""): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((result, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      result[path] = value;
    } else {
      Object.assign(result, flattenMessages(value, path));
    }
    return result;
  }, {});
}

function placeholders(message: string): string[] {
  return Array.from(message.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g), (match) => match[1]).sort();
}

describe("locale messages", () => {
  const viMessages = flattenMessages(vi);
  const enMessages = flattenMessages(en);

  it("keeps identical key topology between Vietnamese and English", () => {
    expect(Object.keys(enMessages).sort()).toEqual(Object.keys(viMessages).sort());
  });

  it("keeps placeholder topology identical for every translated value", () => {
    for (const key of Object.keys(viMessages)) {
      expect(placeholders(enMessages[key]), key).toEqual(placeholders(viMessages[key]));
    }
  });

  it("does not contain blank keys or values", () => {
    for (const messages of [viMessages, enMessages]) {
      expect(Object.keys(messages).every((key) => key.trim().length > 0)).toBe(true);
      expect(Object.values(messages).every((value) => value.trim().length > 0)).toBe(true);
    }
  });

  it.each([
    "Catalog.title",
    "Catalog.searchResults",
    "Catalog.loadErrorTitle",
    "Catalog.noMatchesTitle",
    "Catalog.loadMoreProducts",
    "Product.addToCart",
    "Product.descriptionTab",
    "Product.relatedTitle",
    "LanguageSwitcher.label",
    "Navigation.products",
    "Accessibility.loadingProducts",
    "Errors.connection",
  ])("contains the UI key %s used by Chapter 21", (key) => {
    expect(viMessages[key]).toBeTypeOf("string");
    expect(enMessages[key]).toBeTypeOf("string");
  });
});
