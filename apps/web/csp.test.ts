import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, insertPolicyMeta, serializePolicy } from "./csp";

describe("content security policy", () => {
  const policy = serializePolicy(contentSecurityPolicy);
  const directive = (name: string) =>
    policy.split("; ").find((entry) => entry.startsWith(`${name} `)) ?? "";

  it("denies everything by default and blocks network access", () => {
    expect(policy.startsWith("default-src 'self'")).toBe(true);
    expect(directive("connect-src")).toBe("connect-src 'none'");
  });

  it("allows no eval and no inline scripts", () => {
    expect(policy).not.toContain("unsafe-eval");
    expect(directive("script-src")).not.toContain("unsafe-inline");
  });
});

describe("insertPolicyMeta", () => {
  it("places the meta before every style and script in the head", () => {
    const html = `<!doctype html><html><head><meta charset="UTF-8" /><style>a{}</style><script type="module" src="/a.js"></script></head><body></body></html>`;
    const out = insertPolicyMeta(html, "default-src 'self'");
    const meta = out.indexOf("Content-Security-Policy");
    expect(out.slice(0, meta)).toMatch(/<head>\s*<meta http-equiv="$/);
    expect(meta).toBeLessThan(out.indexOf("<meta charset"));
    expect(meta).toBeLessThan(out.indexOf("<style>"));
    expect(meta).toBeLessThan(out.indexOf("<script"));
  });

  it("fails the build when there is no head to carry the policy", () => {
    expect(() =>
      insertPolicyMeta("<html><body><header></header></body></html>", "default-src 'self'"),
    ).toThrow();
  });
});
