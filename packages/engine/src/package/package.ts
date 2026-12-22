import { strToU8, zipSync } from "fflate";
import { type Manifest, parseManifest } from "../manifest/manifest";
import { err, ok, type Result } from "../result";
import {
  fileLimitMessage,
  type PackageError,
  type PackageFileName,
  packageLimitMessage,
  unpack,
  unpackedLimitMessage,
} from "./unpack";

export type { PackageError };

export type WallpaperPackage = {
  manifest: Manifest;
  code: string;
  preview?: Uint8Array<ArrayBuffer>;
  readme?: string;
};

function decodeText(bytes: Uint8Array, file: string): Result<string, PackageError> {
  try {
    return ok(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return err({ file, message: "is not valid UTF-8" });
  }
}

export function readPackage(bytes: Uint8Array): Result<WallpaperPackage, PackageError[]> {
  const unpacked = unpack(bytes);
  if (!unpacked.ok) return unpacked;
  const files = unpacked.value;

  const errors: PackageError[] = [];
  const manifestBytes = files.get("manifest.json");
  const codeBytes = files.get("main.js");
  if (!manifestBytes) errors.push({ file: "manifest.json", message: "is missing" });
  if (!codeBytes) errors.push({ file: "main.js", message: "is missing" });
  if (!manifestBytes || !codeBytes) return err(errors);

  const manifestText = decodeText(manifestBytes, "manifest.json");
  const code = decodeText(codeBytes, "main.js");
  const readmeBytes = files.get("README.md");
  const readme = readmeBytes ? decodeText(readmeBytes, "README.md") : null;
  for (const text of [manifestText, code, readme]) {
    if (text && !text.ok) errors.push(text.error);
  }
  if (errors.length > 0 || !manifestText.ok || !code.ok) return err(errors);

  let json: unknown;
  try {
    json = JSON.parse(manifestText.value);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return err([{ file: "manifest.json", message: `is not valid JSON: ${detail}` }]);
  }
  const manifest = parseManifest(json);
  if (!manifest.ok) {
    return err(
      manifest.error.map((e) => ({
        file: "manifest.json",
        message: e.path ? `${e.path}: ${e.message}` : e.message,
      })),
    );
  }

  const pkg: WallpaperPackage = { manifest: manifest.value, code: code.value };
  const preview = files.get("preview.webp");
  if (preview) pkg.preview = preview;
  if (readme?.ok) pkg.readme = readme.value;
  return ok(pkg);
}

export function writePackage(
  pkg: WallpaperPackage,
): Result<Uint8Array<ArrayBuffer>, PackageError[]> {
  const entries: [PackageFileName, Uint8Array][] = [
    ["manifest.json", strToU8(JSON.stringify(pkg.manifest, null, 2))],
    ["main.js", strToU8(pkg.code)],
  ];
  if (pkg.preview) entries.push(["preview.webp", pkg.preview]);
  if (pkg.readme !== undefined) entries.push(["README.md", strToU8(pkg.readme)]);

  const errors: PackageError[] = [];
  let unpackedBytes = 0;
  let unpackedReported = false;
  for (const [name, bytes] of entries) {
    unpackedBytes += bytes.byteLength;
    const tooLarge = fileLimitMessage(name, bytes.byteLength);
    if (tooLarge) errors.push({ file: name, message: tooLarge });
    const tooLargeTotal = unpackedLimitMessage(unpackedBytes);
    if (tooLargeTotal && !unpackedReported) {
      unpackedReported = true;
      errors.push({ file: name, message: tooLargeTotal });
    }
  }
  if (errors.length > 0) return err(errors);

  const zipped = new Uint8Array(zipSync(Object.fromEntries(entries)));
  const zippedTooLarge = packageLimitMessage(zipped.byteLength);
  if (zippedTooLarge) return err([{ file: null, message: zippedTooLarge }]);
  return ok(zipped);
}
