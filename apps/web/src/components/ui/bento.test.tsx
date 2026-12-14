import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BentoGrid, Tile, tileSpanClasses } from "./bento";

describe("BentoGrid / Tile", () => {
  it("lays out 1 column on mobile, 6 on tablet, 12 on desktop with one gutter", () => {
    const { container } = render(
      <BentoGrid>
        <Tile span={8}>Hero</Tile>
      </BentoGrid>,
    );
    const grid = container.firstElementChild;
    expect(grid?.className).toContain("grid-cols-1");
    expect(grid?.className).toContain("md:grid-cols-6");
    expect(grid?.className).toContain("lg:grid-cols-12");
    expect(grid?.className).toContain("gap-gutter");
    expect(grid?.className).toContain("max-w-[1600px]");
  });

  it("can render as the main landmark", () => {
    const { container } = render(<BentoGrid as="main">Content</BentoGrid>);
    expect(container.firstElementChild?.tagName).toBe("MAIN");
  });

  it("maps a desktop span to lg:col-span and derives a tablet span", () => {
    const { container } = render(<Tile span={8}>Hero</Tile>);
    expect(container.firstElementChild?.className).toContain("lg:col-span-8");
    expect(container.firstElementChild?.className).toContain("md:col-span-6");
    expect(container.firstElementChild?.className).toContain("col-span-1");
  });

  it("honours an explicit tablet span", () => {
    const { container } = render(
      <Tile span={4} tabletSpan={3}>
        Card
      </Tile>,
    );
    expect(container.firstElementChild?.className).toContain("lg:col-span-4");
    expect(container.firstElementChild?.className).toContain("md:col-span-3");
  });

  it("applies the dark code-tile variant and tile radius/shadow by default", () => {
    const { container } = render(
      <Tile variant="dark" span={4}>
        Code
      </Tile>,
    );
    const cls = container.firstElementChild?.className ?? "";
    expect(cls).toContain("bg-surface-dark");
    expect(cls).toContain("rounded-tile");
    expect(cls).toContain("shadow-tile");
  });

  it("only lifts on hover for interactive tiles, guarded by motion-safe", () => {
    const { container, rerender } = render(<Tile span={4}>Static</Tile>);
    expect(container.firstElementChild?.className).not.toContain(
      "hover:-translate-y-0.5",
    );

    rerender(
      <Tile span={4} interactive>
        Clickable
      </Tile>,
    );
    const cls = container.firstElementChild?.className ?? "";
    expect(cls).toContain("motion-safe:hover:-translate-y-0.5");
    expect(cls).toContain("hover:shadow-tile-hover");
    expect(cls).toContain("duration-200");
  });

  it("renders the requested semantic element", () => {
    const { container } = render(
      <Tile as="footer" span={12}>
        Foot
      </Tile>,
    );
    expect(container.firstElementChild?.tagName).toBe("FOOTER");
  });

  it("exposes tileSpanClasses for applying spans to panel components", () => {
    const cls = tileSpanClasses(7, 3);
    expect(cls).toContain("col-span-1");
    expect(cls).toContain("md:col-span-3");
    expect(cls).toContain("lg:col-span-7");
    expect(tileSpanClasses(12)).toContain("md:col-span-6");
  });

  it("can render as its child (whole-tile link) via asChild", () => {
    const { container } = render(
      <Tile asChild span={4} interactive>
        <a href="/challenges">Challenge</a>
      </Tile>,
    );
    const anchor = container.firstElementChild;
    expect(anchor?.tagName).toBe("A");
    expect(anchor?.getAttribute("href")).toBe("/challenges");
    expect(anchor?.className).toContain("lg:col-span-4");
  });
});
