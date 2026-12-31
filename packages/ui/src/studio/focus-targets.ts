const NODE_STAGE = '[data-part="node-editor"][data-state="ready"] > [tabindex="-1"]';
const CODE_INPUT = '[data-part="code-editor"] textarea, [data-part="code-editor-static"]';
const GIVE_UP_AFTER_MS = 5000;

export function focusNodeStage(panel: HTMLElement | null): void {
  const origin = document.activeElement;
  const deadline = performance.now() + GIVE_UP_AFTER_MS;
  const attempt = () =>
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active !== origin && active !== document.body) return;
      const stage = panel?.querySelector<HTMLElement>(NODE_STAGE);
      stage?.focus();
      if (document.activeElement !== stage && performance.now() < deadline) attempt();
    });
  attempt();
}

export function focusCodeEditor(panel: HTMLElement | null): void {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const input = panel?.querySelector<HTMLElement>(CODE_INPUT);
      (input ?? panel)?.focus();
    }),
  );
}
