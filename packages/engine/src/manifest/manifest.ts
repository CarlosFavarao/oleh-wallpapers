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

function checkParamKeys(json: unknown): { bounded: unknown; errors: ManifestError[] } {
  const errors: ManifestError[] = [];
  if (typeof json !== "object" || json === null || !("params" in json)) {
    return { bounded: json, errors };
  }
  const { params } = json;
  if (typeof params !== "object" || params === null || Array.isArray(params)) {
    return { bounded: json, errors };
  }
  if (Object.hasOwn(params, "__proto__")) {
    errors.push({ path: "params.__proto__", message: PARAM_KEY_RULE });
  }
  const entries = Object.entries(params);
  if (entries.length <= MAX_PARAMS) return { bounded: json, errors };
  errors.push({ path: "params", message: `must have at most ${MAX_PARAMS} parameters` });
  const firstParams = Object.fromEntries(entries.slice(0, MAX_PARAMS));
  return { bounded: { ...json, params: firstParams }, errors };
}

export function parseManifest(json: unknown): Result<Manifest, ManifestError[]> {
  const { bounded, errors: keyErrors } = checkParamKeys(json);
  const result = manifestSchema.safeParse(bounded);
  const errors = [...flattenIssues(result.error?.issues ?? [], []), ...keyErrors];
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
