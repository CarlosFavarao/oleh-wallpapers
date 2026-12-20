import { expect, it, vi } from "vitest";
import { createIsolatedWorker } from "./isolated-worker";

vi.mock("./worker?worker&url", () => ({ default: "/missing-worker-script.js" }));

it("fires an error event when the worker script cannot be imported", async () => {
  const { worker, revokeUrl } = createIsolatedWorker();
  const event = await new Promise<Event>((resolve) => {
    worker.addEventListener("error", resolve, { once: true });
  });
  event.preventDefault();
  expect(event).toBeInstanceOf(ErrorEvent);
  worker.terminate();
  revokeUrl();
});
