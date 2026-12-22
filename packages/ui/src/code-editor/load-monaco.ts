export type MonacoRuntime = typeof import("./monaco-runtime");

let pending: Promise<MonacoRuntime> | undefined;

export function loadMonaco(): Promise<MonacoRuntime> {
  pending ??= import("./monaco-runtime").catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
