import { useKeyboard, useRenderer } from "@opentui/react";

export function App() {
  const renderer = useRenderer();

  useKeyboard((event) => {
    if (event.name === "q") renderer.destroy();
  });

  return (
    <box flexDirection="column" padding={1}>
      <text fg="#d4b8fe">Nyapyu</text>
      <text>q Quit</text>
    </box>
  );
}
