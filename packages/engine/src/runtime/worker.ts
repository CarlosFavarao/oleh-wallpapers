import { createGridBuffers, type GridBuffers } from "../grid-buffers";
import { describeError } from "./describe-error";
import { createLimitedConsole } from "./limited-console";
import {
  type HostMessage,
  hasWellFormedBuffers,
  hostMessageSchema,
  MAX_MESSAGE_LENGTH,
  MAX_UNCAUGHT_REPORTS,
  type RuntimeError,
  type WorkerMessage,
} from "./protocol";
import { stripForbiddenGlobals } from "./scope-cleanup";
import { createWallpaperInstance, type WallpaperInstance } from "./wallpaper-instance";
import { parseWallpaperModule } from "./wallpaper-module";

type WorkerScope = {
  postMessage(message: WorkerMessage, options: { transfer: Transferable[] }): void;
  postMessage(message: WorkerMessage): void;
  close(): void;
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
  addEventListener(type: "error" | "unhandledrejection", listener: (event: Event) => void): void;
};

type WorkerState =
  | { kind: "awaiting-load" }
  | { kind: "loading" }
  | { kind: "ready"; instance: WallpaperInstance }
  | { kind: "failed" };

type LoadMessage = Extract<HostMessage, { type: "load" }>;
type FrameMessage = Extract<HostMessage, { type: "frame" }>;

const scope: WorkerScope = self;
const post = scope.postMessage.bind(scope);
const closeWorker = scope.close.bind(scope);
const preventDefault = Event.prototype.preventDefault;
const stopImmediatePropagation = Event.prototype.stopImmediatePropagation;
const callMethod = Reflect.apply;
const ErrorEventClass = ErrorEvent;
const RejectionEventClass = PromiseRejectionEvent;

const UNKNOWN_UNCAUGHT = "Uncaught error";

let state: WorkerState = { kind: "awaiting-load" };

function transferList({ chars, fg, bg }: GridBuffers): Transferable[] {
  return [chars.buffer, fg.buffer, bg.buffer];
}

function failLoad(error: RuntimeError) {
  state = { kind: "failed" };
  post({ type: "load-failed", error });
}

async function importWallpaper(message: LoadMessage) {
  const moduleUrl = URL.createObjectURL(new Blob([message.code], { type: "text/javascript" }));
  try {
    const exports: unknown = await import(/* @vite-ignore */ moduleUrl);
    const parsed = parseWallpaperModule(exports);
    if (!parsed.ok) return failLoad({ message: parsed.error, line: null });
    const created = createWallpaperInstance(parsed.value, {
      shape: message.shape,
      colors: message.colors,
      params: message.params,
      sprites: message.sprites,
      moduleUrl,
    });
    if (!created.ok) return failLoad(created.error);
    state = { kind: "ready", instance: created.value };
    post({ type: "loaded" });
  } catch (thrown) {
    failLoad(describeError(thrown, moduleUrl));
  } finally {
    URL.revokeObjectURL(moduleUrl);
  }
}

function drawFrame(instance: WallpaperInstance, message: FrameMessage) {
  const { id, buffers } = message;
  const { outcome, warnings } = instance.drawFrame(message);
  if (hasWellFormedBuffers(buffers)) {
    post({ type: "frame", id, buffers, outcome, warnings }, { transfer: transferList(buffers) });
    return;
  }
  const replacement = createGridBuffers(buffers);
  post(
    {
      type: "frame",
      id,
      buffers: replacement,
      outcome: {
        kind: "frame-failed",
        error: { message: "The wallpaper detached the grid buffers", line: null },
      },
      warnings,
    },
    { transfer: transferList(replacement) },
  );
}

function handle(message: HostMessage) {
  if (message.type === "load" && state.kind === "awaiting-load") {
    state = { kind: "loading" };
    void importWallpaper(message);
    return;
  }
  if (message.type === "frame" && state.kind === "ready") {
    drawFrame(state.instance, message);
    return;
  }
  closeWorker();
}

let uncaughtReports = 0;

function describeUncaught(event: Event): string {
  if (event instanceof RejectionEventClass) return describeError(event.reason, "").message;
  return event instanceof ErrorEventClass ? event.message : UNKNOWN_UNCAUGHT;
}

function reportUncaught(event: Event) {
  callMethod(preventDefault, event, []);
  callMethod(stopImmediatePropagation, event, []);
  if (uncaughtReports >= MAX_UNCAUGHT_REPORTS) return;
  uncaughtReports++;
  post({ type: "uncaught", message: describeUncaught(event).slice(0, MAX_MESSAGE_LENGTH) });
}

scope.addEventListener("error", reportUncaught);
scope.addEventListener("unhandledrejection", reportUncaught);
Object.defineProperty(self, "console", { value: createLimitedConsole(console) });

const leftovers = stripForbiddenGlobals(self);

function receive(event: MessageEvent) {
  if (!event.isTrusted) return;
  const parsed = hostMessageSchema.safeParse(event.data);
  if (parsed.success) handle(parsed.data);
  else closeWorker();
}

if (leftovers.length > 0) {
  failLoad({ message: `Worker scope still exposes: ${leftovers.join(", ")}`, line: null });
} else {
  scope.addEventListener("message", receive);
  post({ type: "ready" });
}
