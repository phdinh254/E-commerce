import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { LotusMotif } from "./lotus-motif";

describe("LotusMotif", () => {
  it("renders an svg marked decorative", () => {
    const { container } = render(<LotusMotif />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("forwards a className to the svg", () => {
    const { container } = render(<LotusMotif className="text-primary/15 size-40" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("class")).toContain("text-primary/15");
  });
});
