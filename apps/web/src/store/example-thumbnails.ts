import { contentFingerprint, type LibraryEntry } from "@oleh-wallpapers/ui";
import { EXAMPLES } from "./bundled-wallpapers";

type Expected = { readonly url: string; readonly fingerprint: () => string };

const expected = new Map<string, Expected>(
  EXAMPLES.map((example) => {
    let fingerprint: string | undefined;
    return [
      `example-${example.id}`,
      {
        url: example.previewUrl,
        fingerprint: () => (fingerprint ??= contentFingerprint(example.load())),
      },
    ];
  }),
);

const verdicts = new WeakMap<LibraryEntry["pkg"], string | undefined>();

export function exampleThumbnailUrl(entry: LibraryEntry): string | undefined {
  if (entry.origin !== "example") return undefined;
  const match = expected.get(entry.id);
  if (!match) return undefined;
  if (verdicts.has(entry.pkg)) return verdicts.get(entry.pkg);
  const url = contentFingerprint(entry.pkg) === match.fingerprint() ? match.url : undefined;
  verdicts.set(entry.pkg, url);
  return url;
}
