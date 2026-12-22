import { render } from "@testing-library/react";
import { expect, test } from "vitest";

test("components render in a real browser with WebGL2", () => {
  const { container } = render(<canvas width={4} height={4} />);
  const canvas = container.querySelector("canvas");
  expect(canvas?.getContext("webgl2")).not.toBeNull();
});
