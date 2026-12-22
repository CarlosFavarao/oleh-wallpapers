import type { Manifest, ParamSpec } from "@oleh-wallpapers/engine";
import type { Hex } from "../theme";

export type ParamInput = number | boolean | string;
export type ParamInputs = Readonly<Record<string, ParamInput>>;
export type ParamEntries = Manifest["params"];

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function normalizeHex(text: string): Hex | null {
  if (!HEX_COLOR.test(text)) return null;
  const digits = text.slice(1).toLowerCase();
  const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join("") : digits;
  return `#${full}`;
}

export function decimalsOf(step: number): number {
  const [mantissa = "", exponent = "0"] = String(step).split("e");
  const fraction = mantissa.split(".")[1]?.length ?? 0;
  return Math.max(0, fraction - Number(exponent));
}

export function stepOf(spec: Extract<ParamSpec, { type: "number" }>): number {
  if (spec.step !== undefined) return spec.step;
  const raw = (spec.max - spec.min) / 100;
  if (!(raw > 0)) return 1;
  const exponent = Math.floor(Math.log10(raw));
  const scale = 10 ** exponent;
  const mantissa = raw / scale;
  const readable = mantissa < 2 ? 1 : mantissa < 5 ? 2 : 5;
  return Number((readable * scale).toFixed(Math.max(0, -exponent)));
}

export type NumberSpec = Extract<ParamSpec, { type: "number" }>;
type BooleanSpec = Extract<ParamSpec, { type: "boolean" }>;
type ColorSpec = Extract<ParamSpec, { type: "color" }>;
type SelectSpec = Extract<ParamSpec, { type: "select" }>;

export type ResolvedParam =
  | { type: "number"; spec: NumberSpec; value: number }
  | { type: "boolean"; spec: BooleanSpec; value: boolean }
  | { type: "color"; spec: ColorSpec; value: Hex }
  | { type: "select"; spec: SelectSpec; value: string };

const FALLBACK_COLOR: Hex = "#000000";

export function numberDecimals(spec: NumberSpec): number {
  return Math.max(decimalsOf(stepOf(spec)), decimalsOf(spec.min));
}

export function snapToStep(spec: NumberSpec, value: number): number {
  const step = stepOf(spec);
  const snapped = spec.min + Math.round((value - spec.min) / step) * step;
  const rounded = Number(snapped.toFixed(numberDecimals(spec)));
  return Math.min(spec.max, Math.max(spec.min, rounded));
}

export function resolveParam(spec: ParamSpec, raw: unknown): ResolvedParam {
  switch (spec.type) {
    case "number": {
      const fits =
        typeof raw === "number" && Number.isFinite(raw) && raw >= spec.min && raw <= spec.max;
      return { type: "number", spec, value: fits ? raw : spec.default };
    }
    case "boolean":
      return { type: "boolean", spec, value: typeof raw === "boolean" ? raw : spec.default };
    case "color": {
      const given = typeof raw === "string" ? normalizeHex(raw) : null;
      return { type: "color", spec, value: given ?? normalizeHex(spec.default) ?? FALLBACK_COLOR };
    }
    case "select": {
      const listed = typeof raw === "string" && spec.options.includes(raw);
      return { type: "select", spec, value: listed ? raw : spec.default };
    }
  }
}

function rawValueAt(values: ParamInputs, key: string): unknown {
  return Object.hasOwn(values, key) ? values[key] : undefined;
}

export function resolveParams(
  params: ParamEntries,
  values: ParamInputs,
): [string, ResolvedParam][] {
  return Object.entries(params).map(([key, spec]) => [
    key,
    resolveParam(spec, rawValueAt(values, key)),
  ]);
}

export function defaultParamInputs(params: ParamEntries): ParamInputs {
  return Object.fromEntries(
    Object.entries(params).map(([key, spec]) => [key, resolveParam(spec, undefined).value]),
  );
}
