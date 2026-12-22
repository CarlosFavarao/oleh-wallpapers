export type KeyPress = {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly repeat: boolean;
  readonly target: {
    readonly tagName: string;
    readonly isContentEditable: boolean;
    readonly isTextbox: boolean;
  } | null;
};

const TEXT_TARGETS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export function isFullscreenShortcut(press: KeyPress): boolean {
  if (press.key.toLowerCase() !== "f") return false;
  if (press.ctrlKey || press.metaKey || press.altKey || press.repeat) return false;
  if (!press.target) return true;
  return (
    !TEXT_TARGETS.has(press.target.tagName) &&
    !press.target.isContentEditable &&
    !press.target.isTextbox
  );
}
