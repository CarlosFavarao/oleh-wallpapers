import { expect, test } from "vitest";
import { allowDevServerNonce } from "./dev-csp";
import wallpaperPage from "./wallpaper.html?raw";

function policyOf(html: string): string[] {
  const match = /http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(html);
  return (match?.[1] ?? "").split("; ");
}

test("the wallpaper page ships a CSP without network access", () => {
  expect(policyOf(wallpaperPage)).toEqual([
    "default-src 'self'",
    "script-src 'self' blob:",
    "worker-src blob:",
    "connect-src 'none'",
    "img-src 'self' data: blob:",
  ]);
});

test("the dev server nonce only lets its own scripts and styles in", () => {
  expect(policyOf(allowDevServerNonce(wallpaperPage, "abc123"))).toEqual([
    "default-src 'self'",
    "script-src 'self' blob: 'nonce-abc123'",
    "worker-src blob:",
    "connect-src 'none'",
    "img-src 'self' data: blob:",
    "style-src 'self' 'nonce-abc123'",
  ]);
});

test("a page without a CSP meta tag is refused", () => {
  expect(() => allowDevServerNonce("<html></html>", "abc123")).toThrow(/no CSP meta tag/);
});
