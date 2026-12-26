import {
  encodeSprite,
  type Graph,
  type Manifest,
  parseGraph,
  parseManifest,
  parseSprite,
  type Sprite,
  type SpriteFile,
} from "@oleh-wallpapers/engine";
import {
  type LibraryEntry,
  type LibraryStoreError,
  type LibraryStoreResult,
  parseWallpaperId,
} from "@oleh-wallpapers/ui/library-store";

export type SpriteRecord = { readonly name: string; readonly file: SpriteFile };

export type LibraryRecord = {
  readonly id: string;
  readonly origin: LibraryEntry["origin"];
  readonly updatedAt: number;
  readonly manifest: Manifest;
  readonly code: string;
  readonly graph?: Graph;
  readonly sprites?: readonly SpriteRecord[];
  readonly preview?: ArrayBuffer;
  readonly readme?: string;
};

export function toRecord(entry: LibraryEntry): LibraryRecord {
  const { manifest, code, graph, sprites, preview, readme } = entry.pkg;
  return {
    id: entry.id,
    origin: entry.origin,
    updatedAt: entry.updatedAt,
    manifest,
    code,
    ...(graph && { graph }),
    ...(sprites && sprites.length > 0 && { sprites: sprites.map(toSpriteRecord) }),
    ...(preview && {
      preview: preview.buffer.slice(preview.byteOffset, preview.byteOffset + preview.byteLength),
    }),
    ...(readme !== undefined && { readme }),
  };
}

function toSpriteRecord(sprite: Sprite): SpriteRecord {
  return { name: sprite.name, file: encodeSprite(sprite) };
}

function corrupt(reason: string): LibraryStoreError {
  return { kind: "corrupt", message: `Stored wallpaper is invalid: ${reason}` };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const MAX_SPRITES = 32;

function parseSprites(raw: unknown): Sprite[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > MAX_SPRITES) return null;
  const sprites: Sprite[] = [];
  const names = new Set<string>();
  for (const item of raw) {
    if (!isObject(item) || typeof item.name !== "string") return null;
    const parsed = parseSprite(item.name, item.file);
    if (!parsed.ok || names.has(item.name)) return null;
    names.add(item.name);
    sprites.push(parsed.value);
  }
  return sprites;
}

export function fromRecord(raw: unknown): LibraryStoreResult<LibraryEntry> {
  if (!isObject(raw)) return { ok: false, error: corrupt("record is not an object") };
  const id = typeof raw.id === "string" ? parseWallpaperId(raw.id) : undefined;
  if (!id) return { ok: false, error: corrupt("id") };
  if (raw.origin !== "example" && raw.origin !== "user") {
    return { ok: false, error: corrupt("origin") };
  }
  if (typeof raw.updatedAt !== "number" || !Number.isFinite(raw.updatedAt)) {
    return { ok: false, error: corrupt("updatedAt") };
  }
  if (typeof raw.code !== "string") return { ok: false, error: corrupt("code") };
  if (raw.readme !== undefined && typeof raw.readme !== "string") {
    return { ok: false, error: corrupt("readme") };
  }
  if (raw.preview !== undefined && !(raw.preview instanceof ArrayBuffer)) {
    return { ok: false, error: corrupt("preview") };
  }
  const manifest = parseManifest(raw.manifest);
  if (!manifest.ok) return { ok: false, error: corrupt("manifest") };
  const graph = raw.graph === undefined ? undefined : parseGraph(raw.graph);
  if (graph && !graph.ok) return { ok: false, error: corrupt("graph") };
  const sprites = parseSprites(raw.sprites);
  if (!sprites) return { ok: false, error: corrupt("sprites") };

  return {
    ok: true,
    value: {
      id,
      origin: raw.origin,
      updatedAt: raw.updatedAt,
      pkg: {
        manifest: manifest.value,
        code: raw.code,
        ...(graph && { graph: graph.value }),
        ...(sprites.length > 0 && { sprites }),
        ...(raw.preview && { preview: new Uint8Array(raw.preview) }),
        ...(raw.readme !== undefined && { readme: raw.readme }),
      },
    },
  };
}
