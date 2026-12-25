import { parseManifest } from "@oleh-wallpapers/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { defaultParamInputs } from "./param-inputs";
import { ParamsPanel } from "./params-panel";

function paramsOf(params: Record<string, unknown>) {
  const result = parseManifest({
    apiVersion: 1,
    id: "test-wallpaper",
    name: "Test",
    version: "1.0.0",
    author: "Tester",
    params,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value.params;
}

const PARAMS = paramsOf({
  speed: {
    type: "number",
    label: "Speed",
    description: "How fast it moves",
    min: 0,
    max: 10,
    step: 0.5,
    default: 2,
  },
  mirror: { type: "boolean", label: "Mirror", default: false },
  tint: { type: "color", label: "Tint", restart: true, default: "#abc" },
  style: { type: "select", label: "Style", options: ["dots", "bars"], default: "dots" },
});

function renderPanel(values = defaultParamInputs(PARAMS)) {
  const onChange = vi.fn();
  const onReset = vi.fn();
  render(<ParamsPanel params={PARAMS} values={values} onChange={onChange} onReset={onReset} />);
  return { onChange, onReset };
}

test("one control per type, found by label", () => {
  renderPanel();
  expect((screen.getByLabelText("Speed") as HTMLInputElement).type).toBe("range");
  expect(screen.getByRole("switch", { name: "Mirror" })).toBeTruthy();
  expect((screen.getByLabelText("Tint") as HTMLInputElement).type).toBe("color");
  expect(screen.getByRole("radiogroup", { name: "Style" })).toBeTruthy();
});

test("changing each control reports the key and the manifest-format value", () => {
  const { onChange } = renderPanel();
  fireEvent.change(screen.getByLabelText("Speed"), { target: { value: "7.5" } });
  expect(onChange).toHaveBeenLastCalledWith("speed", 7.5);
  fireEvent.click(screen.getByRole("switch", { name: "Mirror" }));
  expect(onChange).toHaveBeenLastCalledWith("mirror", true);
  fireEvent.change(screen.getByLabelText("Tint"), { target: { value: "#112233" } });
  expect(onChange).toHaveBeenLastCalledWith("tint", "#112233");
  fireEvent.click(screen.getByRole("radio", { name: "bars" }));
  expect(onChange).toHaveBeenLastCalledWith("style", "bars");
});

test("reset is disabled at the defaults, enabled after a change, and calls onReset", () => {
  const { onReset } = renderPanel();
  expect((screen.getByRole("button", { name: "Reset" }) as HTMLButtonElement).disabled).toBe(true);
  render(
    <ParamsPanel
      params={PARAMS}
      values={{ ...defaultParamInputs(PARAMS), speed: 5 }}
      onChange={() => undefined}
      onReset={onReset}
    />,
  );
  const enabled = screen.getAllByRole("button", { name: "Reset" })[1] as HTMLButtonElement;
  expect(enabled.disabled).toBe(false);
  fireEvent.click(enabled);
  expect(onReset).toHaveBeenCalledTimes(1);
});

test("defaultParamInputs returns the defaults with the color expanded", () => {
  expect(defaultParamInputs(PARAMS)).toEqual({
    speed: 2,
    mirror: false,
    tint: "#aabbcc",
    style: "dots",
  });
});

test("out-of-range or wrong-type values fall back to the default", () => {
  renderPanel({ speed: 99, mirror: "yes", tint: 12, style: "waves" });
  expect((screen.getByLabelText("Speed") as HTMLInputElement).value).toBe("2");
  expect(screen.getByRole("switch", { name: "Mirror" }).getAttribute("aria-checked")).toBe("false");
  expect((screen.getByLabelText("Tint") as HTMLInputElement).value).toBe("#aabbcc");
  expect(screen.getByRole("radio", { name: "dots" }).getAttribute("aria-checked")).toBe("true");
  expect((screen.getByRole("button", { name: "Reset" }) as HTMLButtonElement).disabled).toBe(true);
});

test("without params it shows the empty sentence", () => {
  render(
    <ParamsPanel params={{}} values={{}} onChange={() => undefined} onReset={() => undefined} />,
  );
  expect(screen.getByText("This wallpaper has no parameters.")).toBeTruthy();
});

function descriptionOf(control: HTMLElement): string {
  const ids = control.getAttribute("aria-describedby")?.split(" ") ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent).join(" ");
}

test("the description and the restart mark describe their control", () => {
  renderPanel();
  expect(descriptionOf(screen.getByLabelText("Speed"))).toBe("How fast it moves");
  expect(descriptionOf(screen.getByLabelText("Tint"))).toBe("Restarts the wallpaper when changed");
  expect(screen.getByRole("switch", { name: "Mirror" }).hasAttribute("aria-describedby")).toBe(
    false,
  );
});

test("the slider step defaults to a readable hundredth of the range", () => {
  const params = paramsOf({
    gain: { type: "number", label: "Gain", min: 0, max: 1, default: 0.5 },
  });
  render(
    <ParamsPanel
      params={params}
      values={{}}
      onChange={() => undefined}
      onReset={() => undefined}
    />,
  );
  expect((screen.getByLabelText("Gain") as HTMLInputElement).step).toBe("0.01");
});

test("the slider shows the value with the decimals of its step", () => {
  const params = paramsOf({
    gain: { type: "number", label: "Gain", min: 0, max: 2, step: 0.01, default: 1 },
  });
  render(
    <ParamsPanel
      params={params}
      values={{}}
      onChange={() => undefined}
      onReset={() => undefined}
    />,
  );
  expect(screen.getByText("1.00")).toBeTruthy();
});

function renderNumber(min: number, max: number, step: number, values: Record<string, number> = {}) {
  const params = paramsOf({ n: { type: "number", label: "N", min, max, step, default: min } });
  const onChange = vi.fn();
  render(
    <ParamsPanel params={params} values={values} onChange={onChange} onReset={() => undefined} />,
  );
  return onChange;
}

test("a slider whose min is off the step grid still reaches its max", () => {
  const onChange = renderNumber(0.5, 10.5, 1);
  fireEvent.change(screen.getByLabelText("N"), { target: { value: "10.5" } });
  expect(onChange).toHaveBeenCalledWith("n", 10.5);
  fireEvent.change(screen.getByLabelText("N"), { target: { value: "3.5" } });
  expect(onChange).toHaveBeenLastCalledWith("n", 3.5);
});

test("a slider at its max shows it with the decimals of min and step", () => {
  renderNumber(0.5, 10.5, 1, { n: 10.5 });
  expect(screen.getByText("10.5")).toBeTruthy();
});

test("snapping keeps the decimals of a fractional min and step", () => {
  const onChange = renderNumber(0.125, 1.125, 0.25);
  fireEvent.change(screen.getByLabelText("N"), { target: { value: "0.6" } });
  expect(onChange).toHaveBeenCalledWith("n", 0.625);
  expect(screen.getByText("0.125")).toBeTruthy();
});

test("a #rgb or uppercase color in values shows as lowercase #rrggbb", () => {
  renderPanel({ ...defaultParamInputs(PARAMS), tint: "#F0A" });
  expect((screen.getByLabelText("Tint") as HTMLInputElement).value).toBe("#ff00aa");
});

test("a key missing from values falls back to its default, for every type", () => {
  renderPanel({});
  expect((screen.getByLabelText("Speed") as HTMLInputElement).value).toBe("2");
  expect(screen.getByRole("switch", { name: "Mirror" }).getAttribute("aria-checked")).toBe("false");
  expect((screen.getByLabelText("Tint") as HTMLInputElement).value).toBe("#aabbcc");
  expect(screen.getByRole("radio", { name: "dots" }).getAttribute("aria-checked")).toBe("true");
});

test("two panels do not share a title id", () => {
  render(
    <ParamsPanel params={{}} values={{}} onChange={() => undefined} onReset={() => undefined} />,
  );
  render(
    <ParamsPanel params={{}} values={{}} onChange={() => undefined} onReset={() => undefined} />,
  );
  const ids = screen.getAllByRole("heading", { name: "Parameters" }).map((heading) => heading.id);
  expect(new Set(ids).size).toBe(2);
});

test("reset moves focus to the panel title so the disabled button does not drop it", () => {
  const values = { ...defaultParamInputs(PARAMS), mirror: true };
  renderPanel(values);
  const reset = screen.getByRole("button", { name: "Reset" });
  reset.focus();

  fireEvent.click(reset);

  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Parameters" }));
});

test("with a disclosure, the title is a summary that reports opening and closing", () => {
  const onOpenChange = vi.fn();
  render(
    <ParamsPanel
      params={PARAMS}
      values={defaultParamInputs(PARAMS)}
      onChange={vi.fn()}
      onReset={vi.fn()}
      disclosure={{ open: true, onOpenChange }}
    />,
  );
  const summary = screen.getByText("Parameters");
  expect(summary.tagName).toBe("SUMMARY");
  const details = summary.closest("details") as HTMLDetailsElement;
  expect(details.open).toBe(true);
  expect(screen.getByRole("region", { name: "Parameters" })).toBeTruthy();

  details.open = false;
  fireEvent(details, new Event("toggle"));
  expect(onOpenChange).toHaveBeenCalledWith(false);
});
