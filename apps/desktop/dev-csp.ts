import type { Plugin } from "vite";

const WALLPAPER_PAGE = "wallpaper.html";
const CSP_META = /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")([^"]*)(")/;

function withNonce(csp: string, nonce: string): string {
  const source = `'nonce-${nonce}'`;
  const directives = csp.split(";").map((directive) => directive.trim());
  if (!directives.some((directive) => directive.startsWith("script-src "))) {
    throw new Error(`the ${WALLPAPER_PAGE} CSP has no script-src to extend`);
  }
  const extended = directives.map((directive) =>
    directive.startsWith("script-src ") ? `${directive} ${source}` : directive,
  );
  return [...extended, `style-src 'self' ${source}`].join("; ");
}

export function allowDevServerNonce(html: string, nonce: string): string {
  if (!CSP_META.test(html)) throw new Error(`${WALLPAPER_PAGE} has no CSP meta tag`);
  return html.replace(
    CSP_META,
    (_, start: string, csp: string, end: string) => `${start}${withNonce(csp, nonce)}${end}`,
  );
}

function randomNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
}

export function wallpaperDevNonce(): Plugin {
  const nonce = randomNonce();
  return {
    name: "oleh:wallpaper-dev-nonce",
    apply: "serve",
    config: () => ({ html: { cspNonce: nonce } }),
    transformIndexHtml: {
      order: "pre",
      handler: (html, { filename }) =>
        filename.endsWith(WALLPAPER_PAGE) ? allowDevServerNonce(html, nonce) : html,
    },
  };
}
