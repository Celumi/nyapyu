/** Open public Feed URLs in the platform handler without making the TUI depend on OSC 8 clicks. */
export function openExternal(value: string | null | undefined): boolean {
  if (!value) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (!["http:", "https:", "magnet:"].includes(url.protocol)) return false;
  if (/["\r\n]/.test(value)) return false;
  // Windows Explorer is an executable, not a shell: query strings stay one argument.
  const command =
    process.platform === "win32"
      ? ["explorer.exe", value]
      : process.platform === "darwin"
        ? ["open", value]
        : ["xdg-open", value];
  try {
    Bun.spawn(command, { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
    return true;
  } catch {
    return false;
  }
}
