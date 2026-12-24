import type { KeyPress } from "./pending-keys";

export type TabMode = "unfocused" | "pointer" | "leaves" | "indents";

export type TabPress = KeyPress & Pick<KeyboardEvent, "code" | "shiftKey">;

export function isPlainTab(press: Pick<KeyboardEvent, "key" | "ctrlKey" | "altKey" | "metaKey">) {
  return press.key === "Tab" && !press.ctrlKey && !press.altKey && !press.metaKey;
}

export function isToggleShortcut(press: TabPress, mac: boolean): boolean {
  if (press.code !== "KeyM" || !press.ctrlKey || press.altKey || press.metaKey) return false;
  return mac ? press.shiftKey : !press.shiftKey;
}

export function toggledMode(mode: TabMode): TabMode {
  return mode === "leaves" ? "indents" : "leaves";
}

export function tabHint(mode: TabMode, mac: boolean): string {
  const shortcut = mac ? "Ctrl+Shift+M" : "Ctrl+M";
  return mode === "leaves"
    ? `Tab leaves the editor. Press ${shortcut} to indent with Tab.`
    : `Tab indents here. Press ${shortcut} to leave the editor with Tab.`;
}
