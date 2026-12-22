import { writeFile } from "node:fs/promises";
import { OUTPUT_PATH, readGeneratedAuthorTypes } from "./author-types.mjs";

await writeFile(OUTPUT_PATH, await readGeneratedAuthorTypes());
