export const SOURCE_PATH: URL;
export const OUTPUT_PATH: URL;
export const REGENERATE_COMMAND: string;
export function generateAuthorTypes(source: string): string;
export function readGeneratedAuthorTypes(): Promise<string>;
