import { err, ok, type Result } from "../result";
import type { z } from "../zod";
import { manifestSchema, PARAM_KEY_RULE, paramValueSchema } from "./schema";

export type Manifest = z.infer<typeof manifestSchema>;
export type ParamSpec = Manifest["params"][string];
export type ParamValue = number | boolean | string;
export type ParamValues = Record<string, ParamValue>;
export type ManifestError = { path: string; message: string };

const MAX_PARAMS = 16;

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

function paramKeyErrors(json: unknown): ManifestError[] {
  if (typeof json !== "object" || json === null || !("params" in json)) return [];
  const { params } = json;
  if (typeof params !== "object" || params === null || Array.isArray(params)) return [];
  const errors: ManifestError[] = [];
  if (Object.keys(params).length > MAX_PARAMS) {
    errors.push({ path: "params", message: `must have at most ${MAX_PARAMS} parameters` });
  }
  if (Object.hasOwn(params, "__proto__")) {
    errors.push({ path: "params.__proto__", message: PARAM_KEY_RULE });
  }
  return errors;
}

export function parseManifest(json: unknown): Result<Manifest, ManifestError[]> {
  const result = manifestSchema.safeParse(json);
  const errors = [...flattenIssues(result.error?.issues ?? [], []), ...paramKeyErrors(json)];
  return result.success && errors.length === 0 ? ok(result.data) : err(errors);
}

export function resolveParams(manifest: Manifest, overrides: Record<string, unknown>): ParamValues {
  const values: ParamValues = {};
  for (const [key, spec] of Object.entries(manifest.params)) {
    const schema = paramValueSchema(spec);
    const override = Object.hasOwn(overrides, key) ? schema.safeParse(overrides[key]) : null;
    values[key] = override?.success ? override.data : schema.parse(spec.default);
  }
  return values;
}
