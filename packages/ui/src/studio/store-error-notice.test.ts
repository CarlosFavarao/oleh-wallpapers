import { expect, it, vi } from "vitest";
import { storeErrorNotice } from "./store-error-notice";

it("tells what to do next for the kind of store error", () => {
  const notice = storeErrorNotice({ kind: "quota", message: "The library is full." }, vi.fn());
  expect(notice.title).toBe("Could not save");
  expect(notice.message).toBe(
    "The library is full. Remove a wallpaper you no longer need, then try again.",
  );
});
