import { expect, it, vi } from "vitest";
import { type KeyPress, pendingKeyOf, replayKeys } from "./pending-keys";

function press(key: string, modifiers: Partial<KeyPress> & { altGraph?: boolean } = {}): KeyPress {
  const { altGraph = false, ...rest } = modifiers;
  return {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    isComposing: false,
    getModifierState: (name: string) => name === "AltGraph" && altGraph,
    ...rest,
  };
}

it("keeps printable characters, space, Enter and Backspace", () => {
  expect(pendingKeyOf(press("q"))).toEqual({ kind: "type", text: "q" });
  expect(pendingKeyOf(press("Q"))).toEqual({ kind: "type", text: "Q" });
  expect(pendingKeyOf(press(" "))).toEqual({ kind: "type", text: " " });
  expect(pendingKeyOf(press("ç"))).toEqual({ kind: "type", text: "ç" });
  expect(pendingKeyOf(press("Enter"))).toEqual({ kind: "type", text: "\n" });
  expect(pendingKeyOf(press("Backspace"))).toEqual({ kind: "deleteLeft" });
});

it("leaves shortcuts, navigation and composition alone", () => {
  expect(pendingKeyOf(press("c", { ctrlKey: true }))).toBeNull();
  expect(pendingKeyOf(press("v", { metaKey: true }))).toBeNull();
  expect(pendingKeyOf(press("f", { altKey: true }))).toBeNull();
  expect(pendingKeyOf(press("Tab"))).toBeNull();
  expect(pendingKeyOf(press("ArrowDown"))).toBeNull();
  expect(pendingKeyOf(press("Escape"))).toBeNull();
  expect(pendingKeyOf(press("Dead"))).toBeNull();
  expect(pendingKeyOf(press("a", { isComposing: true }))).toBeNull();
});

it("keeps characters typed with AltGr, which Windows reports as Ctrl and Alt", () => {
  expect(pendingKeyOf(press("/", { ctrlKey: true, altKey: true, altGraph: true }))).toEqual({
    kind: "type",
    text: "/",
  });
});

it("replays the keys in order as editor commands", () => {
  const trigger = vi.fn();
  replayKeys({ trigger }, [
    { kind: "type", text: "a" },
    { kind: "deleteLeft" },
    { kind: "type", text: "\n" },
  ]);
  expect(trigger.mock.calls).toEqual([
    ["keyboard", "type", { text: "a" }],
    ["keyboard", "deleteLeft", null],
    ["keyboard", "type", { text: "\n" }],
  ]);
});
