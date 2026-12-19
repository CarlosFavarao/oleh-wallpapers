import { err, ok, type Result } from "../result";
import type { z } from "../zod";
import { manifestSchema, paramKeySchema } from "./schema";

export type Manifest = z.infer<typeof manifestSchema>;
export type ParamSpec = Manifest["params"][string];
export type ParamValue = number | boolean | string;
export type ParamValues = Record<string, ParamValue>;
export type ManifestError = { path: string; message: string };

function flattenIssues(
  issues: readonly z.core.$ZodIssue[],
  parent: PropertyKey[],
): ManifestError[] {
  return issues.flatMap((issue) => {
    const path = [...parent, ...issue.path];
    if (issue.code === "invalid_key") return flattenIssues(issue.issues, path);
    return [{ path: path.map(String).join("."), message: issue.message }];
  });
}

function skippedParamKeyErrors(json: unknown): ManifestError[] {
  if (typeof json !== "object" || json === null || !("params" in json)) return [];
  const { params } = json;
  if (typeof params !== "object" || params === null || !Object.hasOwn(params, "__proto__"))
    return [];
  const key = paramKeySchema.safeParse("__proto__");
  return key.success ? [] : flattenIssues(key.error.issues, ["params", "__proto__"]);
}

export function parseManifest(json: unknown): Result<Manifest, ManifestError[]> {
  const result = manifestSchema.safeParse(json);
  const skipped = skippedParamKeyErrors(json);
  if (result.success && skipped.length === 0) return ok(result.data);
  const issues = result.success ? [] : flattenIssues(result.error.issues, []);
  return err([...issues, ...skipped]);
}
