import { Unzip, type UnzipFile, UnzipInflate } from "fflate";
import { err, ok, type Result } from "../result";
import { MAX_SPRITE_FILE_BYTES, MAX_SPRITES, SPRITE_NAME } from "../sprite/sprite";

export type PackageError = { file: string | null; message: string };

const KB = 1024;
const MB = 1024 * KB;
const MAX_PACKAGE_BYTES = 5 * MB;
const MAX_UNPACKED_BYTES = 5 * MB;
export const MAX_ERRORS = 20;
const MAX_QUOTED_NAME = 80;
const MAX_UNPACK_MS = 3000;
const CHUNK_BYTES = KB;
const STORED = 0;
const DEFLATE = 8;

const FILE_LIMITS = {
  "manifest.json": MAX_UNPACKED_BYTES,
  "main.js": MB,
  "graph.json": 256 * KB,
  "preview.webp": 512 * KB,
  "README.md": MAX_UNPACKED_BYTES,
};
const SPRITE_ENTRY = /^sprites\/([^/]+)\.json$/;
const SPRITES_FOLDER = "sprites/";

type FixedFileName = keyof typeof FILE_LIMITS;
export type PackageFileName = FixedFileName | `sprites/${string}.json`;

const NOT_A_ZIP: PackageError = { file: null, message: "not a valid zip file" };

export function spriteNameOf(entry: string): string | null {
  const name = SPRITE_ENTRY.exec(entry)?.[1];
  return name !== undefined && SPRITE_NAME.test(name) ? name : null;
}

function isFixedName(name: string): name is FixedFileName {
  return Object.hasOwn(FILE_LIMITS, name);
}

function isAllowedName(name: string): name is PackageFileName {
  return isFixedName(name) || spriteNameOf(name) !== null;
}

function formatLimit(bytes: number): string {
  return bytes >= MB ? `${bytes / MB} MB` : `${bytes / KB} KB`;
}

function describeRejectedName(name: string, fullName: string): string {
  if (fullName.startsWith(SPRITES_FOLDER)) {
    return `"${name}" is not allowed; sprites must be sprites/<name>.json with a name matching ${SPRITE_NAME.source}`;
  }
  const base = fullName.split(/[\\/]/).pop() ?? "";
  if (isFixedName(base)) {
    return `"${name}" is inside a folder; files must be at the root of the zip`;
  }
  return `"${name}" is not allowed; accepted files are ${Object.keys(FILE_LIMITS).join(", ")}`;
}

export function fileLimitMessage(name: PackageFileName, size: number): string | null {
  const limit = isFixedName(name) ? FILE_LIMITS[name] : MAX_SPRITE_FILE_BYTES;
  return size > limit ? `is larger than the ${formatLimit(limit)} limit` : null;
}

export function unpackedLimitMessage(unpackedBytes: number): string | null {
  return unpackedBytes > MAX_UNPACKED_BYTES
    ? `unpacked size exceeds ${formatLimit(MAX_UNPACKED_BYTES)}`
    : null;
}

export function packageLimitMessage(zippedBytes: number): string | null {
  return zippedBytes > MAX_PACKAGE_BYTES
    ? `package is larger than the ${formatLimit(MAX_PACKAGE_BYTES)} limit`
    : null;
}

function concat(chunks: readonly Uint8Array[], size: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

class Unpacker {
  readonly files = new Map<PackageFileName, Uint8Array<ArrayBuffer>>();
  readonly errors: PackageError[] = [];
  #seen = new Set<string>();
  #spriteCount = 0;
  #unpackedBytes = 0;
  #aborted = false;

  get done(): boolean {
    return this.#aborted || this.errors.length >= MAX_ERRORS;
  }

  get foundEntries(): boolean {
    return this.#seen.size > 0;
  }

  readEntry(entry: UnzipFile) {
    if (this.done) return;
    const name = entry.name.slice(0, MAX_QUOTED_NAME);
    if (this.#seen.has(entry.name)) {
      this.errors.push({ file: name, message: `"${name}" appears more than once` });
      return;
    }
    this.#seen.add(entry.name);
    if (entry.name === SPRITES_FOLDER) return;
    if (!isAllowedName(entry.name)) {
      this.errors.push({ file: name, message: describeRejectedName(name, entry.name) });
      return;
    }
    if (spriteNameOf(entry.name) !== null && ++this.#spriteCount > MAX_SPRITES) {
      this.errors.push({ file: name, message: `exceeds the limit of ${MAX_SPRITES} sprites` });
      return;
    }
    if (entry.compression !== STORED && entry.compression !== DEFLATE) {
      this.errors.push({ file: name, message: "uses an unsupported compression method" });
      return;
    }
    this.#unpack(entry, entry.name);
  }

  #unpack(entry: UnzipFile, name: PackageFileName) {
    const chunks: Uint8Array[] = [];
    let size = 0;
    entry.ondata = (error, chunk, final) => {
      if (this.#aborted) return;
      if (error) return this.#abort(name, "has corrupted data");
      size += chunk.length;
      this.#unpackedBytes += chunk.length;
      const tooLarge = fileLimitMessage(name, size) ?? unpackedLimitMessage(this.#unpackedBytes);
      if (tooLarge) return this.#abort(name, tooLarge);
      chunks.push(chunk);
      if (!final) return;
      if (entry.originalSize !== undefined && entry.originalSize !== size) {
        return this.#abort(name, "declares a size that differs from its data");
      }
      this.files.set(name, concat(chunks, size));
    };
    entry.start();
  }

  #abort(file: PackageFileName, message: string) {
    this.#aborted = true;
    this.errors.push({ file, message });
  }
}

export function unpack(
  zipped: Uint8Array,
): Result<Map<PackageFileName, Uint8Array<ArrayBuffer>>, PackageError[]> {
  const tooLarge = packageLimitMessage(zipped.byteLength);
  if (tooLarge) return err([{ file: null, message: tooLarge }]);

  const deadline = performance.now() + MAX_UNPACK_MS;
  const unpacker = new Unpacker();
  const unzip = new Unzip((entry) => unpacker.readEntry(entry));
  unzip.register(UnzipInflate);
  try {
    for (let at = 0; at < zipped.length && !unpacker.done; at += CHUNK_BYTES) {
      if (performance.now() > deadline) {
        return err([{ file: null, message: "takes too long to unpack" }]);
      }
      unzip.push(zipped.subarray(at, at + CHUNK_BYTES), at + CHUNK_BYTES >= zipped.length);
    }
  } catch {
    return err([NOT_A_ZIP]);
  }

  if (!unpacker.foundEntries) return err([NOT_A_ZIP]);
  return unpacker.errors.length === 0 ? ok(unpacker.files) : err(unpacker.errors);
}
