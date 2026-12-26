import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { UNDO_BAR_MS, UndoBar } from "./undo-bar";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function renderBar() {
  const onUndo = vi.fn();
  const onDismiss = vi.fn();
  render(
    <UndoBar
      message="Converted to code. The node graph is gone."
      onUndo={onUndo}
      onDismiss={onDismiss}
    />,
  );
  return { onUndo, onDismiss, undo: screen.getByRole("button", { name: "Undo" }) };
}

function blurUndo(undo: HTMLElement) {
  act(() => undo.blur());
}

test("shows the message and focuses Undo", () => {
  const { undo } = renderBar();
  expect(screen.getByRole("status").textContent).toContain("The node graph is gone");
  expect(document.activeElement).toBe(undo);
});

test("calls onUndo when Undo is pressed", () => {
  const { undo, onUndo } = renderBar();
  fireEvent.click(undo);
  expect(onUndo).toHaveBeenCalledTimes(1);
});

test("expires after the window once focus has left the bar", () => {
  const { undo, onDismiss } = renderBar();
  blurUndo(undo);
  act(() => vi.advanceTimersByTime(UNDO_BAR_MS - 1));
  expect(onDismiss).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(onDismiss).toHaveBeenCalledWith(false);
});

test("does not expire while focus is inside the bar", () => {
  const { onDismiss } = renderBar();
  act(() => vi.advanceTimersByTime(UNDO_BAR_MS * 3));
  expect(onDismiss).not.toHaveBeenCalled();
});

test("does not expire while the pointer is over the bar, and restarts when it leaves", () => {
  const { undo, onDismiss } = renderBar();
  blurUndo(undo);
  const bar = screen.getByRole("status");
  fireEvent.pointerEnter(bar);
  act(() => vi.advanceTimersByTime(UNDO_BAR_MS * 3));
  expect(onDismiss).not.toHaveBeenCalled();
  fireEvent.pointerLeave(bar);
  act(() => vi.advanceTimersByTime(UNDO_BAR_MS));
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

test("Escape dismisses the bar and reports that it had focus", () => {
  const { undo, onDismiss } = renderBar();
  fireEvent.keyDown(undo, { key: "Escape" });
  expect(onDismiss).toHaveBeenCalledWith(true);
});

test("describes the Undo button with the message", () => {
  const { undo } = renderBar();
  expect(undo.getAttribute("aria-describedby")).not.toBeNull();
  const describer = document.getElementById(undo.getAttribute("aria-describedby") ?? "");
  expect(describer?.textContent).toBe("Converted to code. The node graph is gone.");
});
