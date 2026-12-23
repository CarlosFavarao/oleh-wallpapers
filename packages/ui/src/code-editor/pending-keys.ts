import type { editor } from "monaco-editor/editor/editor.api.js";

export type PendingKey =
  { readonly kind: "type"; readonly text: string } | { readonly kind: "deleteLeft" };

export type KeyPress = Pick<
  KeyboardEvent,
  "key" | "ctrlKey" | "metaKey" | "altKey" | "isComposing" | "getModifierState"
>;

export function pendingKeyOf(press: KeyPress): PendingKey | null {
  if (press.isComposing || press.metaKey) return null;
  const altGraph = press.getModifierState("AltGraph");
  if (!altGraph && (press.ctrlKey || press.altKey)) return null;
  if (press.key === "Enter") return { kind: "type", text: "\n" };
  if (press.key === "Backspace") return { kind: "deleteLeft" };
  if ([...press.key].length === 1) return { kind: "type", text: press.key };
  return null;
}

export function replayKeys(
  target: Pick<editor.IStandaloneCodeEditor, "trigger">,
  keys: readonly PendingKey[],
) {
  for (const key of keys) {
    if (key.kind === "type") target.trigger("keyboard", "type", { text: key.text });
    else target.trigger("keyboard", "deleteLeft", null);
  }
}
