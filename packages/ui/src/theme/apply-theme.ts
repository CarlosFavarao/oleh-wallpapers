import type { Theme } from "./theme";

function themeVariables(theme: Theme): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const [token, value] of Object.entries(theme.colors)) {
    variables[`--color-${token}`] = value;
  }
  variables["--font-display"] = theme.fonts.display;
  variables["--font-body"] = theme.fonts.body;
  variables["--font-mono"] = theme.fonts.mono;
  variables["--radius-control"] = theme.shape.radiusControl;
  variables["--radius-panel"] = theme.shape.radiusPanel;
  variables["--radius-stage"] = theme.shape.radiusStage;
  variables["--shadow-stage"] = theme.shape.shadowStage;
  variables["--backdrop"] = theme.shape.backdrop;
  return variables;
}

export function applyTheme(root: HTMLElement, theme: Theme): void {
  for (const [name, value] of Object.entries(themeVariables(theme))) {
    root.style.setProperty(name, value);
  }
  root.dataset.theme = theme.id;
  root.style.colorScheme = theme.colorScheme;
}
