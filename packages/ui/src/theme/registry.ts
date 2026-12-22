import type { Theme } from "./theme";
import { galeria } from "./themes/galeria";

export const themes: readonly Theme[] = [galeria];

export const defaultTheme: Theme = galeria;

export function findTheme(id: string): Theme | undefined {
  return themes.find((theme) => theme.id === id);
}
