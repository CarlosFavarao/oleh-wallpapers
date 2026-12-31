export type WallpaperMode = "cell" | "grid";

const EXPORT_DECLARATION = (name: string) =>
  new RegExp(`\\bexport\\s+(?:async\\s+)?(?:function\\s*\\*?|const|let|var)\\s+${name}\\b`);
const EXPORT_LIST = (name: string) => new RegExp(`\\bexport\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`);

function exports(code: string, name: string): boolean {
  return EXPORT_DECLARATION(name).test(code) || EXPORT_LIST(name).test(code);
}

export function wallpaperMode(code: string): WallpaperMode | null {
  if (exports(code, "frame")) return "grid";
  if (exports(code, "main")) return "cell";
  return null;
}
