const LOGO = [
  "    /\\_/\\        _   _  __   __  _    ___  _   _",
  "   ( o.o )      | \\ | | \\ \\ / / / \\  | _ \\| | | |",
  "    > ^ <       |  \\| |  \\ V / / _ \\ |  _/| |_| |",
  "   /|   |\\      | |\\  |   | | / ___ \\| |  |  _  |",
  "  (_|   |_)     |_| \\_|   |_|/_/   \\_\\_|  |_| |_|",
];

const LOGO_COLORS = ["#d4b8fe", "#c6a9f2", "#b99be6", "#ac8dda", "#9f7fce"];

export function Logo({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <box flexDirection="column">
        <text fg={LOGO_COLORS[0]}>{"  /\\_/\\   Nyapyu"}</text>
        <text fg={LOGO_COLORS[2]}>{" ( o.o )  anime tosho in your terminal"}</text>
        <text fg={LOGO_COLORS[4]}>{"  > ^ <"}</text>
      </box>
    );
  }
  return (
    <box flexDirection="column">
      {LOGO.map((line, index) => (
        <text key={line} fg={LOGO_COLORS[index]}>
          {line}
        </text>
      ))}
      <text fg="#8b8b9e">{"                 anime tosho in your terminal"}</text>
    </box>
  );
}
