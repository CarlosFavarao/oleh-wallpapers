import type { Plugin } from "vite";

export const contentSecurityPolicy = [
  ["default-src", "'self'"],
  ["script-src", "'self' blob:"],
  ["worker-src", "'self' blob:"],
  ["style-src", "'self' 'unsafe-inline'"],
  ["img-src", "'self' data: blob:"],
  ["font-src", "'self'"],
  ["connect-src", "'none'"],
  ["object-src", "'none'"],
  ["base-uri", "'none'"],
  ["form-action", "'none'"],
] as const;

export function serializePolicy(directives: readonly (readonly [string, string])[]): string {
  return directives.map(([name, value]) => `${name} ${value}`).join("; ");
}

export function insertPolicyMeta(html: string, policy: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}" />`;
  const head = /<head(\s[^>]*)?>/i;
  if (!head.test(html))
    throw new Error("index.html has no <head> to carry the content security policy");
  return html.replace(head, (open) => `${open}\n    ${meta}`);
}

export function cspPlugin(): Plugin {
  return {
    name: "oleh-content-security-policy",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: (html) => insertPolicyMeta(html, serializePolicy(contentSecurityPolicy)),
    },
  };
}
