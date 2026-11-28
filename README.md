# Nyapyu

Nyapyu is an anime catalog browser for the terminal. It is built with TypeScript, Bun, React, and OpenTUI, and reads the public [Anime Tosho Feed API](https://feed.animetosho.net/json).

## Run locally

Use Bun 1.4 or newer in a terminal that handles alternate-screen apps.

```sh
bun install --frozen-lockfile
bun run start
```

## What it does

- Recent releases and text search through `/json`, with paging and size/swarm summaries.
- Release screen with files, torrent/magnet/NZB links and a file viewer.
- Screenshot viewer with keyboard frame navigation. The Feed can return frames rendered per subtitle track under `attachments[].screenshots`; `↑`/`↓` switches tracks when they exist.
- Kitty and sixel terminals get inline images. Other terminals stay in text mode with clickable screenshot and download URLs; `i` toggles the modes by hand.
- Series pages with cover art and episode pages through `/json/v1`, reachable with `t` from a release.

## Keys

| Key | Action |
| --- | --- |
| `↑` `↓` / `j` `k` | Move the selection |
| `Enter` | Open the release, file or screenshot viewer |
| `/` | Search releases |
| `n` `p` | Next or previous page |
| `t` | Open the series for the selected release |
| `e` | Open the episode on a series page |
| `←` `→` / `h` `l` | Previous or next screenshot |
| `i` | Toggle terminal images and text mode |
| `r` | Reload the current screen |
| `Esc` | Back |
| `q` | Quit |

## Checks

```sh
bun run check
bun test
```

The tests use synthetic Feed responses and run without a live connection.

See [LICENSE](LICENSE) for the GPLv3 terms.
