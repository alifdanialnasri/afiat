import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, accessSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * CSS-level layout assertions: the shared page container must centre
 * itself (margin-inline: auto) at every breakpoint, and the desktop
 * main area must not add asymmetric padding. Reads the built
 * stylesheet from client/dist after `npm run build`.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(here, "../dist");

function readBuiltCss(): string {
  const assets = readdirSync(path.join(distDir, "assets")).filter((f) =>
    f.endsWith(".css")
  );
  expect(assets.length).toBeGreaterThan(0);
  return readFileSync(path.join(distDir, "assets", assets[0]), "utf8");
}

/** Extract one media query block (minified: @media(...){...} nested). */
function mediaBlock(css: string, query: string): string {
  const start = css.indexOf(query);
  if (start === -1) return "";
  // walk braces to find the end of this media block
  let depth = 0;
  let i = css.indexOf("{", start);
  const blockStart = i;
  for (; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") {
      depth--;
      if (depth === 0) return css.slice(blockStart + 1, i);
    }
  }
  return "";
}

describe("shared page container CSS", () => {
  it("centres with margin-inline: auto and a min() width", () => {
    const css = readBuiltCss();
    const shellRule = css.match(/\.app-shell\{[^}]*\}/)?.[0] ?? "";
    expect(shellRule).toMatch(/margin-inline:\s*auto/);
    expect(shellRule).toMatch(/width:\s*min\(100%,\s*480px\)/);
  });

  it("desktop shell caps at 1120px, still auto-centred, symmetric padding", () => {
    const css = readBuiltCss();
    const desktopBlock = mediaBlock(css, "@media(min-width:1024px)");
    expect(desktopBlock).not.toBe("");
    const shellRule = desktopBlock.match(/\.app-shell\{[^}]*\}/)?.[0] ?? "";
    expect(shellRule).toMatch(/width:\s*min\(100%,\s*1120px\)/);
    expect(shellRule).toMatch(/margin-inline:\s*auto/);
    // symmetric horizontal padding: 32px <inline-clamp> 48px (no
    // separate left/right values)
    expect(shellRule).toMatch(/padding:\s*32px clamp\([^)]*\) 48px/);
  });

  it("tablet shell uses the 720px cap", () => {
    const css = readBuiltCss();
    const tabletBlock = mediaBlock(
      css,
      "@media(min-width:640px)and (max-width:1023px)"
    );
    expect(tabletBlock).not.toBe("");
    const shellRule = tabletBlock.match(/\.app-shell\{[^}]*\}/)?.[0] ?? "";
    expect(shellRule).toMatch(/width:\s*min\(100%,\s*720px\)/);
  });

  it("main area has no asymmetric left/right padding", () => {
    const css = readBuiltCss();
    const mainRules = css.match(/\.app-main\{[^}]*\}/g) ?? [];
    for (const rule of mainRules) {
      expect(rule).not.toMatch(/padding-left/);
      expect(rule).not.toMatch(/margin-left/);
    }
  });

  it("route transition ends at transform none (fixed tab bar containment)", () => {
    const css = readBuiltCss();
    const routeIn = css.match(/@keyframes route-in\{[^@]*\}/)?.[0] ?? "";
    expect(routeIn).toMatch(/translateY\(12px\)/);
    // 'to' must clear the transform entirely so position: fixed
    // children (the bottom tab bar) anchor to the viewport
    expect(routeIn).toMatch(/to\{opacity:1;transform:none\}/);
    expect(routeIn).not.toMatch(/translateY\(0\)/);
  });

  it("medicine card has the same radius as the pastel cards", () => {
    const css = readBuiltCss();
    const rules = css.match(/\.card--disabled\{[^}]*\}/g) ?? [];
    const base = rules.find((r) => r.includes("border-radius"));
    expect(base).toBeDefined();
    expect(base).toMatch(/border-radius:\s*24px/);
  });

  it("tab bar: pill wraps the whole tab, no underline, bold active label", () => {
    const css = readBuiltCss();
    const tabRule = css.match(/\.tab\{[^}]*\}/)?.[0] ?? "";
    // NavLink <a> tabs must not be underlined
    expect(tabRule).toMatch(/text-decoration:\s*none/);
    // active label: purple + bold
    const activeRule =
      css.match(/\.tab\[aria-current=page\]\{[^}]*\}/)?.[0] ?? "";
    expect(activeRule).toMatch(/color:\s*#5b4f92/);
    expect(activeRule).toMatch(/font-weight:\s*700/);
    // the indicator pill wraps icon+label: minified inset expands to
    // top/right/bottom/left, no fixed height, 16px radius, purple
    // tint minified to #7c6bb21f
    const pillRule = css.match(/\.tab:after\{[^}]*\}/)?.[0] ?? "";
    expect(pillRule).toMatch(/top:\s*2px/);
    expect(pillRule).toMatch(/bottom:\s*2px/);
    expect(pillRule).toMatch(/left:\s*4px/);
    expect(pillRule).not.toMatch(/height:\s*34px/);
    expect(pillRule).toMatch(/border-radius:\s*16px/);
    expect(pillRule).toMatch(/#7c6bb21f/);
  });
});

describe("build is fresh", () => {
  it("client build exists", () => {
    expect(() =>
      accessSync(path.join(distDir, "index.html"))
    ).not.toThrow();
  });
});
