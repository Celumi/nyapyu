# Nyapyu

Nyapyu is a keyboard-first anime catalog for the terminal. It is built with TypeScript, Bun, React, and OpenTUI, and reads the public [Anime Tosho Feed API](https://feed.animetosho.net/json).

## Run locally

Use Bun 1.4 or newer in a terminal that handles alternate-screen apps.

```sh
bun install --frozen-lockfile
bun run start
```

The first run opens a short launch screen. Type to search, press `Enter` to browse, or choose a section. The latest catalog loads in the background, so the launch screen never blocks the app. Set a different start screen in Settings.

## Screens

- **Browse** shows recent releases and search results with date sections, aligned size, swarm, file and status columns, and clickable sort/HQ filters. At 120 columns and above a selected-release preview uses the available side panel. `/` starts a search.
- **Series Updates** shows the latest releases grouped by anime. The selected series previews its cover, year and newest release.
- **Episode Updates** groups the same catalog by episode and can open either the episode or its series. Specials without an episode number are shown by title instead of a fake number.
- **View** mirrors the release page: source links, date, series and episode names when the Feed provides them, info hash, tracker data and files. The selected file opens a side panel with Download and Screenshots actions, rendered-frame previews and subtitle tracks where space allows. One-file releases show release-level media directly.
- **File** shows size, named mirrors, hashes, screenshots, subtitle files and MediaInfo without empty sections. `[` and `]` move through the other files in a batch; `v` shows every hash and MediaInfo.
- **Screenshots** shows only the selected frame, plus a frame list and, on image-capable terminals, a thumbnail strip. `t` opens a scrollable subtitle-track menu; switching tracks keeps the nearest timecode. The Feed preview JPEG and the full original PNG are separate links.

The catalog excludes hentai through the Feed's `hentai=0` filter. Series, episode and update data come from `/json/v1`; lists, search, releases and files come from `/json`.

## Images

Kitty and sixel terminals get inline covers, thumbnails and previews. The current gallery frame uses the full original PNG while thumbnails use the small Feed previews, so the selected image stays sharp without downloading every original. Other terminals use a text view with the frame timecode, counter, track label and a labelled Open original / Copy link action. `i` toggles image and text mode when the terminal supports images. Image failures fall back to text for that URL without disabling later frames or neighboring thumbnails.

Fetched image bytes are kept in a session cache shared by covers and screenshots: at most 32 MiB and 48 entries, with least-recently-used eviction. Originals are loaded only for the current gallery frame or on explicit Open/Save, never for the thumbnail row.

## Settings

Open Settings with `,`, the header link, or `,` from the launch screen. Choose Violet, Sakura, Mint or Amber, set a custom `#RRGGBB` accent with a live contrast preview, use auto or reduced motion, turn terminal images off, choose the start screen, and set the download folder. `Enter` activates a field, `←`/`→` changes it, `s` saves, `r` stages defaults and `Esc` discards.

Settings are stored in the user config directory:

- Windows: `%APPDATA%\nyapyu\config.json`
- macOS: `~/Library/Application Support/nyapyu/config.json`
- Linux: `$XDG_CONFIG_HOME/nyapyu/config.json` or `~/.config/nyapyu/config.json`

Writes are atomic. A missing file uses defaults; a damaged or partially invalid file falls back per field with a visible warning and is not rewritten until you save.

## Downloads

`d` opens one menu from View, File or Screenshots. It lists Torrent, Magnet, NZB, named DDL mirrors, audio mirrors, subtitle attachments and the current original frame only when that URL exists. `Enter`/`s` downloads direct files through Nyapyu itself, `o` opens a source or magnet in the system handler, and `c` copies the URL. HTML mirror pages stay pages: open them in the browser rather than pretending they are direct files.

Save streams to a `.part` file in the configured folder and reports bytes when the server sends a length. Completed files are published without overwriting other downloads. Conflicts get a numeric suffix, and cancellation and download errors remove the partial file. This app does not include a torrent engine or player.

## Mouse

Tabs, rows, search fields, filters and action buttons are clickable. One click selects a row; an explicit Open action or a double click enters it. Hover highlights without moving keyboard focus. The wheel moves the list or menu under the pointer. Menus close with `Esc` without changing the selected file, frame or catalog row.

## Keys

| Key | Action |
| --- | --- |
| `Tab` / `1` `2` `3` | Switch Browse, Series Updates and Episode Updates |
| `↑` `↓` / `j` `k` | Move the selection |
| `Enter` | Open the selected release, series, episode or file; apply a track |
| `/` | Search releases |
| `,` | Open Settings |
| `n` `p` | Next or previous page |
| `f` / `h` | Cycle sort order / toggle HQ-only results |
| `t` / `e` | Open the selected release's series / episode |
| `s` | Open screenshots; save the selected download in the menu |
| `d` | Open the download menu |
| `c` | Copy the info hash or original image link |
| `o` | Open the release source or selected original image |
| `[` `]` | Previous or next file in a batch |
| `v` | Open or close full hashes and MediaInfo |
| `←` `→` / `h` `l` | Previous or next screenshot |
| `t` | Open the subtitle-track menu in Screenshots |
| `i` | Toggle terminal images and text mode when supported |
| `r` | Reload the current view without resetting the selection |
| `?` | Show all keys |
| `Esc` | Back, close the top menu/help, or cancel a search |
| `q` | Quit |

Set `NYAPYU_REDUCED_MOTION=1` or `NO_MOTION=1` to force static loading indicators and skip the launch fade. The same can be chosen in Settings.

## Checks

```sh
bun run check
bun test
```

The tests use synthetic Feed responses and temporary config/download directories; they do not touch a user config or run external handlers. Windows builds can be produced with:

```sh
bun build --compile --outfile dist/nyapyu.exe src/main.tsx
```

See [LICENSE](LICENSE) for the GPLv3 terms.
