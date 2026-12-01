/**
 * Renders the PNG app icons from the SVGs in public/brand (run after
 * build-logo.ts). Uses the installed Edge/Chrome through Playwright.
 *   node scripts/brand/render-icons.mjs
 */
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const small = readFileSync("public/brand/logo-mark-small.svg", "utf8");
const maskable = readFileSync("public/brand/logo-maskable.svg", "utf8");

const JOBS = [
  // [output, size, svg, background, padding ratio]
  ["public/icons/icon-192.png", 192, small, "transparent", 0],
  ["public/icons/icon-512.png", 512, small, "transparent", 0],
  ["public/icons/icon-maskable-512.png", 512, maskable, "#22c55e", 0],
  // iOS ignores transparency: paper ground with a little room around the badge.
  ["src/app/apple-icon.png", 180, small, "#fffbeb", 0.08],
];

mkdirSync("public/icons", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL ?? "msedge",
});
for (const [out, size, svg, bg, pad] of JOBS) {
  const page = await browser.newPage({
    viewport: { width: size, height: size },
  });
  const inset = Math.round(size * pad);
  await page.setContent(
    `<html><body style="margin:0;background:${bg}"><div style="position:absolute;inset:${inset}px">${svg.replace("<svg ", '<svg width="100%" height="100%" ')}</div></body></html>`,
  );
  await page.screenshot({
    path: out,
    omitBackground: bg === "transparent",
  });
  await page.close();
  console.log(`✓ ${out} (${size}px)`);
}
await browser.close();
