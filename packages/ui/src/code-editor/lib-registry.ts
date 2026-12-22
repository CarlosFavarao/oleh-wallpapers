export type LibHost = {
  addExtraLib(content: string, filePath: string): { dispose(): void };
};

export type RegistryLib = { filePath: string; content: string | null };

type Entry = {
  contents: Map<symbol, string | null>;
  applied: { content: string; dispose(): void } | null;
};

export type LibRegistry = {
  acquire(owner: symbol, lib: RegistryLib): void;
  release(owner: symbol, filePath: string): void;
};

export function createLibRegistry(
  host: LibHost,
  fallbacks: Readonly<Record<string, string>> = {},
): LibRegistry {
  const entries = new Map<string, Entry>();

  function apply(filePath: string, entry: Entry) {
    if (entry.contents.size === 0) {
      entry.applied?.dispose();
      entries.delete(filePath);
      return;
    }
    const preferred = [...entry.contents.values()].filter((content) => content !== null).at(-1);
    const content = preferred ?? fallbacks[filePath];
    if (content === undefined) {
      entry.applied?.dispose();
      entry.applied = null;
      return;
    }
    if (entry.applied?.content === content) return;
    entry.applied?.dispose();
    const added = host.addExtraLib(content, filePath);
    entry.applied = { content, dispose: () => added.dispose() };
  }

  return {
    acquire(owner, lib) {
      const entry = entries.get(lib.filePath) ?? { contents: new Map(), applied: null };
      entries.set(lib.filePath, entry);
      entry.contents.delete(owner);
      entry.contents.set(owner, lib.content);
      apply(lib.filePath, entry);
    },
    release(owner, filePath) {
      const entry = entries.get(filePath);
      if (!entry) return;
      entry.contents.delete(owner);
      apply(filePath, entry);
    },
  };
}
