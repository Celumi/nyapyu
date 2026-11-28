import { expect, test } from "bun:test";
import { testRender } from "@opentui/react/test-utils";
import { act } from "react";
import { App } from "../src/app";

test("renders the starter screen", async () => {
  const setup = await testRender(<App />, { width: 40, height: 8 });
  try {
    const frame = await setup.waitForFrame((frame) => frame.includes("Nyapyu"));
    expect(frame).toContain("q Quit");
  } finally {
    await act(async () => setup.renderer.destroy());
  }
});
