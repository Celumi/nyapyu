# Nyapyu

Nyapyu is a keyboard-first anime catalog for the terminal. It is built with TypeScript, Bun, React, and OpenTUI, and reads the public [Anime Tosho Feed API](https://feed.animetosho.net/json).

## Run locally

Use Bun 1.4 or newer in a terminal that handles alternate-screen apps.

```sh
bun install --frozen-lockfile
bun run start
```

## Screens

- **Browse** shows recent releases and search results with date sections, size, seeders and leechers. `/` focuses search; filters stay visible and use Feed parameters only.
- **Series Updates** shows the latest releases grouped by anime. The selected series previews its cover, year, episode count and newest release.
- **Episode Updates** groups the same catalog by episode and can open either the episode or its series.
- **View** mirrors the release page: source links, date, series/episode, info hash, swarm and files. The selected file opens a side panel on wide terminals.
- **File** shows size, mirrors, hashes, rendered screenshots, extraction links and MediaInfo. `[` and `]` move through the other files in a batch.
- **Screenshots** opens as a separate viewer from View or File. It shows only the selected frame, supports subtitle-track switching from Feed-rendered variants, and keeps the nearest timecode when the track changes.

The catalog excludes hentai through the Feed's `hentai=0` filter. Series, episode and update data come from `/json/v1`; lists, search, releases and files come from `/json`.

## Images

Kitty and sixel terminals get inline covers and frames. Other terminals use a text viewer with the frame timecode, counter, subtitle links and a labelled link to the original image. `i` toggles the mode by hand. A failed image falls back to text for that URL without disabling later frames.

Set `NYAPYU_REDUCED_MOTION=1` or `NO_MOTION=1` to use static loading indicators.

## Keys

| Key | Action |
| --- | --- |
| `Tab` / `1` `2` `3` | Switch Browse, Series Updates and Episode Updates |
| `↑` `↓` / `j` `k` | Move the selection |
| `Enter` | Open the selected release, series, episode or file |
| `/` | Search releases |
| `n` `p` | Next or previous page |
| `f` / `h` | Cycle sort order / toggle HQ-only results |
| `t` / `e` | Open the selected release's series / episode |
| `s` | Open screenshots for the selected file |
| `d` | Open the selected download in its system handler |
| `o` | Open the release source or the selected frame original |
| `[` `]` | Previous or next file in a batch |
| `v` | Open or close full hashes and MediaInfo |
| `←` `→` / `h` `l` | Previous or next screenshot |
| `i` | Toggle terminal images and text mode |
| `r` | Reload the current view without resetting the selection |
| `?` | Show all keys |
| `Esc` | Back, close help, or clear a search |
| `q` | Quit |

## Checks

```sh
bun run check
bun test
```

The tests use synthetic Feed responses and run without a live connection. Windows builds can be produced with:

```sh
bun build --compile src/main.tsx --outfile dist/nyapyu.exe
```

See [LICENSE](LICENSE) for the GPLv3 terms.
