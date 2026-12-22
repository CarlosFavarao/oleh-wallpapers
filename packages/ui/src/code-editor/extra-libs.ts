import type { Manifest } from "@oleh-wallpapers/engine";
import { paramsDeclaration } from "@oleh-wallpapers/engine";

export type ExtraLib = { filePath: string; content: string };

const PARAMS_INTERFACE = /interface Params \{[\s\S]*?\n\}\n?/;

const FALLBACK_PARAMS = "interface Params {\n  readonly [key: string]: unknown;\n}\n";

const EXPORT_SIGNATURES = `type WallpaperSetup = (ctx: WallpaperContext) => any;
type WallpaperMain = (cell: Cell, ctx: WallpaperContext, state: any) => CellValue;
type WallpaperFrame = (ctx: WallpaperContext, state: any, grid: Grid) => void;
type WallpaperResize = (ctx: WallpaperContext, state: any) => any;
declare const console: {
  debug(...data: unknown[]): void;
  log(...data: unknown[]): void;
  info(...data: unknown[]): void;
  warn(...data: unknown[]): void;
  error(...data: unknown[]): void;
};
declare const self: typeof globalThis;
declare function setTimeout(handler: () => void, timeout?: number): number;
declare function clearTimeout(id: number | undefined): void;
declare function setInterval(handler: () => void, timeout?: number): number;
declare function clearInterval(id: number | undefined): void;
declare function queueMicrotask(callback: () => void): void;
declare function structuredClone<T>(value: T): T;
declare function atob(data: string): string;
declare function btoa(data: string): string;
declare const performance: { now(): number };
`;

export function apiLibs(apiTypes: string): ExtraLib[] {
  return [
    {
      filePath: "file:///oleh/wallpaper-api.d.ts",
      content: apiTypes.replace(PARAMS_INTERFACE, ""),
    },
    { filePath: "file:///oleh/wallpaper-exports.d.ts", content: EXPORT_SIGNATURES },
  ];
}

export function paramsLib(manifest: Manifest | null): ExtraLib {
  const content = manifest
    ? paramsDeclaration(manifest) || "interface Params {}\n"
    : FALLBACK_PARAMS;
  return { filePath: "file:///oleh/wallpaper-params.d.ts", content };
}
