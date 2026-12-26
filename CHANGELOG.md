# Changelog

All notable changes to battlecast will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.19.0] - 2026-12-26

### Added

- **A schedule slide (#465, ADR 0044).** The rounds of the season, on `/schedule`. You type each
  round's date and track in `/config` and pick the next round. The rounds before it show `DONE`.
  It holds up to 24 rounds.
- **An intro slide (#466, ADR 0045).** Your broadcast crew, on `/intro`: one line for each person,
  with a role and a name. It holds up to 12 people.
- Both slides use the series name and logo from the Event section of `/config`, and follow the
  look you picked. With them, the slide set of #30 is complete.

### Fixed

- **Letters such as g and y are no longer cut at large text sizes** in the weather conditions and
  in the detail line of the race update box (#503).
- **The countdown slide shows its default starting text** when the text is missing (#496).
- **The `/config` page keeps its own fonts and colours** for code text and headings (#511).

### Internal

- The layout check sees every box that can cut text, for all themes and sizes (#502, #503, #507,
  #509). `make test-layout` runs it locally.
- More tests for the save bar, the default layout and the countdown's start time (#490, #497,
  #513).

## [0.18.0] - 2026-12-25

### Added

- **A text size slider, up to 200% (#480, ADR 0043).** A text size control in `/config` makes the
  secondary text (gaps, times, session, labels) larger for every widget. A widget grows to fit its
  text and never cuts it. Large sizes are checked in a real browser (#485).
- **A save bar in `/config` (#481).** Save, the profile name and the `Unsaved changes` marker stay
  at the top of the window while you scroll the long settings page.
- **The save bar shows a cut status text in full (#493).** When the status line is cut, hover it,
  tab to it or tap it to see the whole message in a box. Escape closes the box.
- **The save bar shows an empty profile name (#494).** The bar shows `(no name)` and a hint, and
  Save stays off until you type a name.
- **A countdown slide (#464, ADR 0042).** Time to a race start you type, with the series logo.
- **An event slide (#463, ADR 0041).** Series, round, track and logo, in a shared slides section
  of `/config`.

### Changed

- **The `/config` page fits a 1100px window (#491),** and its heading is readable on the dark bar
  (#492).

### Fixed

- **Text is no longer cut at larger text sizes (#498, #499, #500, #504):** the tower class chip
  and driver names, and the weather conditions text.
- **The DNF and DQ finish badge in the tower grows with the text size (#506).**
- **The qualifying lower-third fits its default slot (#486).**
- **A good logo upload clears an old error from the status line (#471),** and a failed list
  refresh after a good Event upload no longer says "Upload failed" (#468).

### Internal

- A real-layout test job (`layout`) checks that no text is cut at any size (#485, #501).
- More tests for the logo upload error paths (#469). Dependency updates.

## [0.17.0] - 2026-11-12

### Added

- **A REPLAY badge (#60, ADR 0039).** While BattleDirector shows a replay, a small `REPLAY` card
  wipes in at the top right, under the race update box, and wipes out when the replay ends. It is
  a widget in `/all` and has its own `/replay` page. Move it, size it and set its plate and text
  size in `/config`. It draws nothing outside a replay.
- **Hide the battle box during a replay (#447, ADR 0040).** A new **Hide during replay** checkbox
  on the battle row in `/config`. With it on, the battle box goes away while a replay is on
  screen, the same way it does under caution, and comes back with the live battle when the replay
  ends. It is off by default, so nothing changes until you turn it on.
- **`/config` shows when you have unsaved changes (#440).** `Unsaved changes` or
  `No unsaved changes` sits next to Save. If you close, reload or leave `/config` with unsaved
  changes, the browser asks first.
- **`/config` reopens your last profile (#440).** It opens the profile in the URL
  (`/config?profile=race`), else the last profile you saved or loaded in this browser, else
  `default`. Before, it always opened the default layout, so edits looked lost after a reload.

### Fixed

- **A save, load or delete made while `/config` is still opening your profile is no longer
  overwritten by that late load (#448, #452).** If that save, load or delete fails, `/config`
  shows `Unsaved changes`.
- **A save or delete that worked no longer says "Save failed" when only the profile list failed to
  refresh (#450).**

### Internal

- Specs are written in plain English (ASD-STE100), and `make spec-lint` keeps them that way with a
  per-file ratchet (#441, #443).
- More tests for `/config` opening a profile and for `/replay` teardown (#449, #453, #456).

## [0.16.0] - 2026-10-29

### Added

- **Every widget now has its own Vintage 70s and Vintage 80s look (#358).** 0.15.0 gave the
  whole overlay three themes, but only changed colours, fonts and plates. Each widget now has its
  own vintage pass: the standings tower (#372), battle box (#384), driver and qualifying
  lower-thirds (#385), Race Control (#386), on-board HUD (#387), race update box (#388), info
  panel (#389), weather box (#390), and the `/grid` and `/results` slides (#391). Content, layout
  and timing are identical in every look.
- **One driver-name setting for the whole overlay (#426, ADR 0038).** A new **driver names**
  control in `/config`, next to Theme, chooses `short` (`E.JAC`) or `full` (`E. Jacobs`) for every
  widget that shows a name. Before, only the tower had this setting. Under `full`, a widget
  grows wider to fit the whole name and never cuts it or ends it in "…". Under `short`, every name
  slot always has room for the short form. The default is `short`, and a tower already set to
  `full` makes the whole overlay `full`.
- **The `/config` preview renders every widget in the chosen theme (#392).** The drag handles'
  labels now sit above each widget instead of covering its content (#394).
- **The modern theme's fonts now ship with battlecast (#363),** so it looks right offline too.

### Changed

- **A widget never gets taller because of a name (#428, #429).** The on-board HUD is never
  narrower than its throttle and brake row. A wider qualifying card can fit its timing row on
  fewer lines, so it can get shorter.
- **A long info-panel header widens the panel instead of being cut (#414).**
- **Under a vintage theme, the lower-thirds' bar-wipe reveal has no shine (#405).**

### Fixed

- **The bottoms of letters like g, y and p are no longer cut off in the driver lower-third's
  name (#415).**
- **The on-board HUD's THROTTLE label no longer runs into its bar (#430).** Before, it did so in
  the modern theme at every text size, and in the vintage themes at larger text sizes.
- **The `/grid` and `/results` class groups have their gap again (#409).**
- **The vintage 70s class chips use an upright face (#412, #419),** and the vintage 70s teal
  subhead colour is consistent across widgets (#411).
- **A box sized to its text gets as wide as the theme's typeface needs (#399).**

### Internal

- Agents act on GitHub as the `battledirector-agent` App. PRs get formal reviews, a PR-shape
  check and auto-merge, and rulesets now protect `next`, `prerelease` and `main` (#365).
- The release pre-flight checks the repo's live labels against `.github/labels.yml` (#379).
- The tower reads each name cell once (#375).

## [0.15.0] - 2026-10-25

### Added

- **Three looks for the whole overlay: Modern, Vintage 70s and Vintage 80s (#356, ADR 0026).**
  A new Theme setting in `/config` restyles every widget at once, with the same content in
  each look. `?theme=vintage70` or `?theme=vintage80` on a Browser Source URL overrides the
  profile for that source. The vintage fonts ship with battlecast, so they load offline. This
  release changes colours, fonts, plates and shadows only; each widget's own vintage pass
  comes later.
- **A race update box (`/updates`, #27, ADR 0023).** It shows the producer's fastest laps,
  leader changes, retirements and penalties one card at a time. Spec v1 gains an optional
  `race_events` list (`schemaVersion` stays `"1"`), and the mock producer emits it.
- **A commentary / info panel (`/info`, #62, ADR 0024).** A compact strip whose header names
  the event (round, name, track) and whose second row rotates free-text lines. The lines come
  from the producer's new optional `info_lines` and from the broadcaster's own lines in
  `/config`. Spec v1 gains optional `event` and `info_lines` fields.
- **A compact weather box (`/weather`, #208, ADR 0025).** It shows air temperature, track
  temperature and conditions from the new optional `session.weather`, in °C or °F. The info
  panel can show the same readout as a card in its rotation.

### Changed

- **Every standalone page now follows its profile live (#348, #350, #366).** A profile edited
  in `/config` reaches `/tower`, `/battle`, `/driver`, `/qualifying`, `/grid`, `/results`,
  `/logos`, `/updates`, `/info`, `/weather` and `/racecontrol` without a refresh, and the
  profile's Reduced motion setting now applies on all of them. `/racecontrol` now loads
  `?profile=` at all, so its motion and theme follow it.

### Fixed

- **A Reduced motion profile no longer plays its first entrance at full motion (#354).** Pages
  wait for the profile before showing anything. A profile request that hangs gives up after
  3 seconds and the page renders with the default settings.
- **A failed live-reload check keeps the current settings (#353)** instead of dropping the
  page back to the defaults while the companion server is briefly unreachable.
- **The mock producer no longer floods race updates at the race start (#346).**

### Internal

- Tests no longer try to reach a real server on `localhost:3000` (#340).
- Dependabot updates now merge automatically once CI passes (#331), and the last two
  Dependabot alerts are cleared (#343).

## [0.14.0] - 2026-10-22

### Added

- **The tower marks cars in a local yellow, and Race Control shows sector yellows (#205, #234,
  ADR 0016).** Spec v1 gains two optional fields (`schemaVersion` stays `"1"`): a car whose
  `yellow_involved` is `true` gets a yellow edge on the right side of its tower row, opposite the
  class bar, and `session.sector_flags` puts a `YELLOW S2` chip in Race Control. The chip steps
  aside under a full-course yellow or safety car. The mock producer emits both.
- **The tower marks finished, retired and disqualified cars (#206, #236, ADR 0017).** A new
  optional per-car `finish_status` code (`1` finished, `2` DNF, `3` DQ) shows a chequered chip,
  `DNF` or `DQ` at the end of the row, in race and results sessions only. The mock producer
  emits it, and its director keeps retired and finished cars off camera (#237, #241).
- **Short driver names on the tower (#242, ADR 0018).** The tower now shows `E.JAC` by default.
  A new Name style setting, `full`, shows the whole name instead and widens the tower to fit
  rather than cutting names off (#244, #245).
- **Class tags hide in a single-class session (#284, ADR 0022).** A producer can send the new
  optional `session.multiclass: false`, and every widget drops its class tags; the class colour
  bars stay. A new Class Tags setting in `/config` (`auto`, `show`, `hide`) lets a broadcaster
  override it with any producer. With tags hidden, a grouped tower, `/grid` and `/results`
  render as one list in overall order.
- **The on-board HUD works as an "on board" name tag (#61, ADR 0021).** Its identity strip now
  leads with an `ON BOARD` label and shows the car's position (`P4`), and it renders from the
  on-camera subject alone — a producer that sends no live telemetry still gets the tag, in
  `/all` and on `/onboard`. The hand-off with the driver lower-third keeps the name from
  showing in both at once (see the #258 entry below for what it holds back). Position is a new
  `driverInfo` field, **on by default**, so existing profiles show it after upgrading; untick
  "position" under the on-board HUD's driver info in `/config` to hide it.

### Changed

- **Tower columns line up across every row, and the default tower is 400px wide (#248, #225,
  ADR 0019, ADR 0020).** Each column is as wide as its widest entry in the field, so gaps,
  intervals and chips no longer shift row to row or as digits change. The battle box's default
  position moves right to keep its gap.
- **The standalone `/tower` follows the profile (#286, #310).** It now uses the profile's class
  display and tower metrics, like the tower in `/all`. A `?metrics=` or `?class=` in the URL
  still wins.
- **A persistent driver lower-third no longer hides the on-board HUD's telemetry (#258, ADR
  0021).** With the driver lower-third on `persistent` and the HUD's "Wait for driver
  lower-third" on, the HUD now holds back only its identity strip (the `ON BOARD` label, name,
  position, number, class and car), since the card already shows the name; the throttle,
  brake, speed and gear row keeps rendering. A `dwell` card still holds the whole HUD
  until it wipes out.
- **Number fields in `/config` apply when you press Enter or leave the field (#223, #261),** not
  on every keystroke, so typing `120` no longer jumps the widget through `1` and `12` first. The
  arrow keys and spinner still step at once.

### Fixed

- **The battle box uses the same name as the lower-thirds and HUD (#283, #307, #313),** and
  shows `—` for a neighbour with no name.
- **The driver lower-third shows a position only when it is a real one (#257),** and fires on
  connect for a subject that is idle or missing data (#271, #289). Switching its trigger from
  persistent to dwell now starts a fresh dwell (#268), and clearing the dwell box no longer snaps
  it to 6 (#288).
- **The on-board HUD's hand-off with the driver card stays in step (#274, #282, #290),** including
  after the "Wait for driver lower-third" switch is turned off and on. Standalone `/onboard`
  honours class tags (#293).
- **Dragging in the `/config` preview no longer gets stuck (#228, #273, #292),** when the
  preset or profile changes, a touch is cancelled, a second pointer joins, or the pointer is
  released outside the window.
- **Blank or odd values in a profile fall back to the defaults (#224, #252, #265),** for widget
  geometry, canvas size, the dwell time and text-scale settings.
- **The tower is no longer 1px taller than its slot (#315).**
- **Bad producer data no longer breaks the overlay (#262, #279, #291, #303, #309, #314, #322).**
  A `vehicles` list that is not a list, or holds `null`, non-objects, entries without a
  `slot_id` or position, or two entries for the same car, is tolerated instead of blanking `/all`.

### Internal

- **`.gitattributes` keeps text files LF (#267),** and the SSE test guard recognises a regex
  after `export default` (#176). Skill notes corrected (#169, #232).

## [0.13.0] - 2026-10-16

### Added

- **The tower shows lapped cars as laps down, not as a bogus time (#203, ADR 0012).** Spec v1
  gains three optional per-vehicle integers — `laps_behind_leader`, `laps_behind_ahead` and
  `laps_behind_class_leader` (`schemaVersion` stays `"1"`). A lapped car's gap cell reads
  `+1 LAP` / `+N LAPS` instead of the `+0.000` a `0` placeholder used to print; the interval
  column does the same from `laps_behind_ahead`, and a grouped tower reads the class field.
  Producers should keep sending a real `gap_to_leader` for lapped cars, never a `0`
  placeholder. The mock producer emits all three.
- **The tower flashes each car's new lap time (#207, ADR 0014).** When a car completes a lap,
  its gap cell shows the lap time for 5 seconds, colored purple for a session or class best and
  green for a personal best, then reverts. It is a new tower metric, `lapFlash`, **on by
  default**. A standalone `/tower?metrics=…` URL that lists its metrics turns off anything it
  omits, so an existing `?metrics=interval,pit` URL has it off — add `lapflash` to the list to
  keep it.
- **Per-widget text size in `/config` (#188, #215, ADR 0015).** The tower, battle box, driver
  and qualifying lower-thirds, Race Control and on-board HUD each get a Text size choice —
  normal, large (×1.15) or larger (×1.30) — applied in `/all`. The editor widens the widget to
  match so names don't get cut off, and switching back to normal puts the widget back exactly
  where and how wide it was, even after it was moved or resized in between (#222).

### Changed

- **The battle box rides out a battle's flicker and steps aside under caution (#204, #216,
  ADR 0013).** When a battle ends, the last one stays on screen for 5 seconds — a new battle
  setting, `idleGraceSeconds` (0–30, `0` turns it off) — so a producer toggling a battle at its
  threshold no longer makes the box blink. A camera cut, a caution or leaving a racing mode ends
  the hold at once. Under a full-course yellow or a safety car the battle box hides entirely.
- **The tower's gap column is right-aligned at a fixed width (#214),** so the cells no longer
  shift as times change length or a lap flash comes and goes.

### Internal

- **The mock producer starts from a realistic grid (#217),** and its GT3 backmarker now picks
  up its problem 15 seconds in and gets lapped, exercising the new lap-deficit fields.

## [0.12.0] - 2026-09-19

### Added

- **Broadcasters can override any class's color from `/config`, with no fixed list (#197, ADR
  0010).** A new Class Colors section adds a row per class — any producer class string, not just
  the five previously-curated ones — with a color picker; the override applies everywhere a class
  chip or class bar renders (`/all` and the standalone `/tower`, `/driver`, `/qualifying`,
  `/battle`, `/grid`, and `/results` routes). Every class's default color, curated or not, is now
  computed the same deterministic way, so an unmodified class renders exactly as it always has.

### Fixed

- **The `/config` producer feed status is now announced to screen readers, and Reconnect keeps
  keyboard focus instead of dropping it (#174, ADR 0011).** The feed-status readout carries
  `role="status"`, so every state change — connected, retrying, stopped — is announced as it
  happens, whether or not anything was pressed. Activating Reconnect no longer drops keyboard
  focus to the top of the page when the button unmounts in the same tick; it lands back on the
  readout instead.

## [0.11.1] - 2026-09-18

### Fixed

- **`/config` names the demo producer's address instead of leaving it looking configured
  (#183, ADR 0008).** A profile that never set its own producer resolves to the bundled demo
  producer's address, `http://localhost:8080/events` — a literal value baked in by
  `normalizeConfig`, not blank, so an untouched profile's URL field looked exactly like a
  broadcaster's own deliberately-typed one. A broadcaster whose own producer wasn't running on
  port 8080 saw a fully "configured" page and an empty overlay, with no signal pointing at the
  actual cause. The Producer section now names that address as the demo producer's whenever the
  resolved URL matches it, whether the field is blank or already carries the literal default —
  the same check covers profiles saved before this fix existed.

- **Overlay text bumped for readability (#186).** Base sizes in `typography.css` were small
  relative to the project's stated 1920×1080 reference — `--bc-size-name` at 19px, comparable
  broadcast graphics typically run 24-28px+. Every size token is up roughly 13-19%, dialed back
  from a larger first pass that clipped names and gaps inside the standings tower's fixed-width
  row.

- **A camera cut mid-dwell no longer visibly bumps the driver name-tag (#185).** Cutting to a new
  driver while the previous card was still showing forced a fresh reveal of the new card while the
  old one played its ~620ms exit — and for that overlap, the two plates were plain flow siblings
  with no shared anchor, so the entering card was pushed down by the exiting card's own height
  until the old one cleared, then snapped back up. Confirmed live (a forced mid-dwell recut showed
  an exact 82px displacement, self-correcting ~646ms later) before anchoring both plates to the
  same position so they crossfade in place instead of displacing each other. A cut that arrives
  after the previous card has already auto-hidden was never affected.

- **Class badges show the producer's own class, not a generic placeholder (#190).** The registry
  behind the tower's class chip only recognizes five classes (GTP/LMP2/GT3/GT4/TCR); anything
  else — GTE being the obvious gap for endurance-style series — degraded to a meaningless "CLS"
  badge instead of the real name. The chip now always renders the producer's own string.

- **Unrecognized classes get a real color instead of flat gray, grouped by name family (#192, ADR
  0009).** A class outside the five-entry registry is hashed into a color, deterministically, so
  it never changes across a reload; a driver-category variant of another class — a name ending in
  "Am", "Pro", "Pro-Am", "Gold", "Silver", "Bronze", or "Platinum" — shares its base class's hue at
  a different shade (including when the base is one of the five curated classes, e.g. "TCR Am"
  reads as a shade of TCR's own orange) rather than an unrelated color.

### Internal

Contributor- and agent-facing only; no effect on what renders.

- The release-cut skill documents how to diagnose a failed Discord announcement post, and its own
  Discord-announcement phase (#180, #181, #182).

## [0.11.0] - 2026-08-26

### Added

- **`/config` tells you whether the race feed is actually live (#158, ADR 0006).** The Producer
  section now carries a status readout beside the SSE URL field, driven by a real connection the
  editor opens itself. Until now `/config` was the one page in the app that never used the URL you
  typed into it — its preview renders a bundled fixture, so the page looked identical whether the
  producer was running, misconfigured, or absent, and the only "Connected." on screen referred to
  the companion server that stores profiles, not to the race feed at all. A broadcaster who loaded
  `/all` into OBS and saw an empty overlay had to diagnose by elimination: wrong URL, dead
  producer, or a layout with everything hidden. The readout is deliberately connection state, not
  data flow — a producer sitting idle between sessions still reads as connected — and it is
  transient UI, never written into the saved profile.

- **A feed that will heal itself now looks different from one that won't — plus a Reconnect
  control (#160, ADR 0007).** "Not connected" is two different situations and the right response
  to each is opposite. Opening battlecast before the producer, or a producer restarting
  mid-session, recovers on its own: the readout says *retrying* and the correct action is to wait.
  But a host that answers without serving an event stream — a URL on the wrong port or path, or a
  producer that binds its port a moment before its event route goes live — makes the browser give
  up permanently, after a single silent failure. That last one is a startup race an ordinary
  broadcaster can lose just by launching things in the wrong order, and it left the editor dead
  until the page was reloaded, with nothing on screen admitting it. That state now reads *stopped*,
  and a **Reconnect** button appears whenever the feed is *retrying* or *stopped* to re-arm it in
  place. The three-state behavior was measured against headless Chromium — the same engine OBS's
  Browser Source runs — rather than assumed.

- **Plate opacity is now a control in the `/config` widget row (#145).** `plateAlpha` shipped in
  0.8.0 but could only be set by hand-editing a profile. Each of the six plate-painting widgets
  (tower, battle, driver, qualifying, race control, on-board) gets a slider with its current value
  shown to two decimals, so a broadcaster can dial a panel back over busy footage without leaving
  the page. `logos` composites straight over the video with no panel, so it gets no control — and
  withholding it never rewrites a hand-authored value that is already there.

- **Standalone `/tower` sizes itself to its Browser Source (#140, ADR 0005).** A Browser Source
  pointed straight at `/tower` had no configured slot to measure, so the row budget was unbounded
  and the tower simply grew with the field — OBS then cropped whatever didn't fit, and the
  pinning-and-cycling behavior added in 0.8.0 stayed inert because it needs a finite budget. The
  route now derives its budget from the viewport it was given, so a large field pins and cycles
  on `/tower` exactly as it does inside `/all`. The route also resolves the saved profile for the
  first time, so the tower's `maxRows` and `cycle` settings finally reach it.

### Changed

- **One SSE client for the whole app (#158).** The overlay routes had drifted into four separate
  copies of the same connection code. They are now a single `app/src/lib/sseClient.js`, so
  reconnect behavior and error reporting are identical on every route instead of varying by which
  copy a page happened to import.

### Fixed

- **An oversized standalone tower on any theme not authored in pixels (#152).** The `/tower` inset
  was read as a custom property's authored text rather than a resolved length: `48px` parsed
  correctly by luck, but a theme writing `3rem` parsed to `3` — a plausible, positive number that
  slipped past the sanity check and produced a slot about 90px too tall, which is precisely the
  oversized tower the derived slot exists to prevent. The inset is now taken from the element's
  computed padding, which the browser has already resolved to pixels whatever unit the token used,
  and each edge is measured independently.

- **Dragging a `/tower` source no longer flickers the standings (#152).** A resize burst now
  re-fits at most once per animation frame and settles on the size the drag ended at. Every budget
  change returns the cycling window to its first page, so an uncoalesced drag paged the tower
  rapidly while you were still sizing it.

### Internal

Contributor- and agent-facing only; no effect on what renders.

- Test coverage for the standalone tower's resize coalescing, which was specified but never
  asserted (#155).
- The guard that keeps SSE connection code consolidated now scans all of `src/` rather than one
  directory, parses code instead of matching raw text (so a mention in a comment no longer trips
  it), reports which tree it read, and its test double resets cleanly (#164, #168).
- Spec-first workflow skills for the repo's issue → spec → implementation flow, and corrections to
  them: one PR with two commits rather than two PRs, PR-body rules that no longer assume the tests
  start red, and a phase that no longer assumes every issue has tests to write (#154, #161, #163,
  #166).
- `.ai/spec/` structure aligned with the current codebase — duplicate rule identifiers resolved, a
  module map added for the `/config` editor, and `ARCHITECTURE.md` refreshed for the packaged
  binary and recent ADRs (#149).

## [0.10.0] - 2026-08-24

### Added

- **In-app help for every `/config` control.** The config editor now explains itself, so a
  broadcaster who downloaded the binary can learn what each widget does without leaving the page.
  Two levels: each widget carries a human name and a short description of what it puts on screen,
  rendered **always visible** in its row; each individual control carries help behind an **ⓘ**
  revealed on demand (the panel is dense, but a native `title=` tooltip signals nothing until you
  hover it). The copy calls out the two behaviors that most often read as bugs — that pit, tire
  wear and fuel are deliberately suppressed in qualifying and practice, and that the lower-thirds
  hide themselves between camera cuts.

- **`app/src/lib/configHelp.js`** — all help copy as data in one module, keyed by widget and by
  logical field name, with `app/src/lib/HelpTip.svelte` rendering it. Tests assert the maps match
  the config surface the editor iterates (`WIDGET_KEYS`, `TOWER_METRIC_FIELDS`, `DRIVER_INFO_FIELDS`)
  with no missing and no orphan entries, and that every rendered widget control resolves to an ⓘ —
  so a knob added without help fails CI instead of shipping unexplained.

### Fixed

- **Asking for help no longer changes the setting.** The ⓘ affordances sit inside `<label>`
  elements, so a click on one would have activated the control beside it — opening the help for
  "Reduced motion" would have switched reduced motion on. The button now cancels its own click.
  Found by the test written for it, and confirmed against a real browser.

- **`/config` legend layout.** The per-widget visibility checkbox, the widget name and its help
  affordance now sit on one line; a bare `<legend>` had laid them out as block flow.


## [0.9.0] - 2026-08-24

### Added

- **Downloadable Windows binary — `battlecast.exe` (ADR 0004).** Releases now attach a
  self-contained executable, so a broadcaster can run battlecast without installing Node or
  building the app: download, run, point OBS at `http://localhost:7397/all`. The overlay app
  travels inside the binary as an embedded asset map, and profiles/logos are stored in a `data/`
  folder **next to the .exe** rather than the working directory, so a double-clicked binary keeps
  its configuration with it. Built by `bun build --compile` (`make exe`) — build-time only;
  `server/` and `producers/mock/` remain zero-dependency Node.

- **`--demo` — first-run simulated race.** The binary can start the bundled reference mock
  producer alongside the server, so a fresh download renders a live race with nothing configured.
  The mock binds `:8080`, which is already the app's built-in `DEFAULT_SRC`, so `/all` needs no
  `?src=`. Opt-in; the mock never starts implicitly.

- **`.github/workflows/release.yml`.** On a published release: runs the app + server suites, builds
  the binary, and attaches it with `SHA256SUMS.txt`. Triggered by `release: published` rather than
  the tag push, since `RELEASING.md` pushes the tag before creating the release. The binary is
  unsigned — SmartScreen warns on first run; the checksum is the integrity signal.

### Changed

- **`server/lib/static.js` takes an optional embedded asset map** as a second source, resolved
  **after** the on-disk `distDir` so a dev rebuild is never shadowed by a stale generated map.
  Embedded assets get the same content-type and `nosniff` treatment as disk assets.

- **`producers/mock/server.js` is importable.** It exports `runSimulateMode` / `runFixturesMode`
  and self-starts only under `require.main === module`, and it no longer reads `process.argv` at
  import time — argv belongs to whoever owns the process. `node producers/mock/server.js simulate
  race` and `PHASE=` behave exactly as before.

## [0.8.0] - 2026-07-23

### Added

- **Standings tower overflow — pinned rows + a cycling window (#128, ADR 0003).** When the field
  exceeds the tower's slot the widget no longer just clips (the 0.7.0 clamp, #116); it now keeps
  a configurable set of **pinned rows** (leaders, and optionally the on-camera subject) visible at
  all times and **cycles a window** over the remaining cars so the whole field gets screen time.
  Row budget is measured from the configured slot height, page membership is frozen per turn (rows
  don't jitter tick-to-tick), there's a 4s-per-page floor, and paging is gated on `data-motion`.
  Driven by a new `maxRows: 'auto'` + `cycle: { enabled, perPageSeconds, pinTop, pinScope,
  pinSubject }` widget block, defaulted so existing profiles render unchanged. Grouped mode stays
  clamp-only. See `docs/decisions/0003-tower-overflow-pinning-and-cycling.md`.
  - **`/config` editor controls (#131).** The tower panel exposes the overflow behavior —
    pinned-row count and the cycling window — so a broadcaster can tune it without editing a
    profile by hand; the settings round-trip through saved profiles.

- **Per-widget plate opacity — `plateAlpha` (#117, #134).** Each widget's config gains a
  `plateAlpha` knob that dims **only its background plate** (driving `--bc-plate`), not the widget's
  text or borders — a broadcaster wanting a more transparent plate keeps full legibility, unlike a
  blunt element `opacity`. Defaulted to today's `0.82`, so existing profiles render identically.

### Changed

- **The `/results` board now groups by class (#127)** instead of a single flat overall table.
  Classes are laid out in registry order (the same sequence as the grouped standings tower and the
  `/grid` slide), each group in finishing order with class positions restarting at `1`; the
  `?class=` filter still narrows to one class. Brings the results slide in line with the `.ai/spec`
  behavioral spec.

- **Adopted a spec-first `.ai/spec/` structure (#126, #129) as the source of truth for behavior.**
  Agent-facing specifications now live under `.ai/spec/` split into `what/` (behavioral rules) and
  `how/` (codebase navigation); the structure was reconciled against the shipped code, fixing four
  spec inaccuracies and pruning forward-looking / implementation detail from the behavioral specs
  (#127, #129). The producer↔battlecast protocol remains the shipped `spec/v1/` contract. Docs and
  internal structure only — no runtime behavior change.

### Fixed

- **Config staleness — a saved profile now takes effect without a manual Browser Source refresh
  (#115).** Two parts. (1) The config API served JSON with no `Cache-Control`, so a running overlay
  (and a refreshed Browser Source) could read a stale profile from cache; the API now sends
  `no-cache` like the logo assets do (#133). (2) `/all` resolved its config once on mount and never
  re-read it, so an operator's saved edit never reached a running source; it now polls the profile
  endpoint on a modest interval and **applies a detected change immediately and without transition**
  (a config edit is an operator action, not a broadcast reveal, so animating a geometry change
  mid-show would read as a glitch) (#135). The cache fix is also a prerequisite for the reload —
  polling a heuristically-cached endpoint would just poll a stale copy.

### Security

- **Prototype-pollution hardening on config input.** Two guards: `?show=` / `?hide=` URL params no
  longer let a crafted key such as `?show=__proto__` reach `Object` prototype (#130), and
  `normalizeConfig` now drops unsafe widget keys (`__proto__` / `constructor` / `prototype`) when
  ingesting a profile (#132). Malicious or malformed config can no longer pollute the prototype
  chain.

## [0.7.0] - 2026-07-18

### Added

- **Richer per-vehicle metrics in spec v1 — optional strategy fields on `vehicle` (#110,
  slice 3 of #20).** Five new **optional** fields carrying the data an endurance tower
  needs: `interval_ahead` (gap to the car ahead, distinct from the existing gap-to-leader),
  `pit_stops` and `in_pit` (stop count and a currently-in-pit flag), `tire_compound`,
  `tire_wear`, and `fuel`. Additive and backward-compatible — every field is optional,
  `additionalProperties` stays `true`, and a payload carrying none of them still validates,
  so **`schemaVersion` stays `"1"`** (same precedent as `session` / `subject.telemetry`).
  Two deliberate contract choices: `tire_compound` is a **free-form string rendered
  verbatim** (producers name their own compounds — `"S"`, `"soft"`, `"C3"` — so the overlay
  makes no compound-vocabulary claim), while `tire_wear` and `fuel` are **normalized to
  [0, 1]**, letting the consumer draw a bar without a unit claim — the same discipline the
  throttle/brake bars take. `fuel` is deliberately **one** field covering combustion fuel
  *or* hybrid/EV energy, rendered as a neutral resource bar that makes no ICE-vs-EV claim;
  a producer measuring in litres or percent converts before emitting. `spec/v1/schema.json`
  + `SPEC.md` + compliance fixtures (full and partial), with the reference mock producer
  emitting all five. See `docs/plans/0.7.0-richer-tower.md`.

- **LMU-style richer standings tower (#111).** The tower gains an **interval column**
  (`interval_ahead`) plus opt-in endurance-strategy indicators: pit-stop count with an
  in-pit marker, tire compound and a wear bar, and a fuel/energy bar. Controlled by a new
  `towerMetrics` widget block — `{ interval, pit, tire, fuel }` — with **`interval` on by
  default and the strategy indicators off**, so existing profiles render as they did and
  the extra density is an explicit opt-in. The standalone tower route takes the same knobs
  via a `?metrics=interval,pit,tire,fuel` URL parameter, matching the existing `?src=` /
  `?class=` idiom. These are **race-only**: pit, tire-wear and fuel are suppressed in
  qualifying, where they carry no meaning.

- **`make dev-live` — run the overlay stack against a real producer (#113).** Starts the
  companion server (`:7397`) and the Vite app (`:5173`) *without* the mock producer, for
  driving the overlays from a real producer where `:8080` would just be a second, unused
  SSE server. Implemented as a `--no-mock` flag on `scripts/dev.mjs`, which already built
  the stack from a process list. Also adds a `PHASE=qualifying|grid|race|results` lock to
  the mock producer, so a single session type can be eye-tested without waiting for the
  cycle to come round.

### Fixed

- **The standings tower no longer renders past its slot — or off the canvas (#116).** The
  tower draws a row per car, so a large field grew the widget past the bottom of the screen.
  The configured `h` was sizing only the drag box in the config editor, not the render, so
  the height a broadcaster set was effectively a lie. The tower is now bounded by its
  configured slot height; rows that don't fit are clipped rather than escaping the box.
  This is the clamp only — choosing *which* cars keep a row (pinned leaders plus a cycling
  window over the rest of the field) is specified in
  `docs/decisions/0003-tower-overflow-pinning-and-cycling.md` and lands separately.

## [0.6.0] - 2026-07-07

### Fixed

- **Overlay animations no longer hard-cut in OBS.** OBS's Browser Source runs Chromium
  offscreen (CEF), which reports `prefers-reduced-motion: reduce` — and every widget gated
  its reveals/pulses on that media query, so the whole overlay dropped to its static
  fallbacks (hard cuts) in OBS. The overlay now **animates by default** regardless of the
  render host's setting (the OBS machine isn't the audience): motion is resolved once into a
  root `data-motion` attribute (`lib/motion.js`) that CSS and JS both read, instead of the OS
  media query. Reduced motion is now an explicit opt-in — a `?motion=reduced` URL knob per
  Browser Source (like `?src=`), or a "reduced motion" toggle + `reducedMotion` profile field
  in `/config`. Affects the lower-thirds, standings-tower re-cut shine, battle-box and
  Race-Control caution pulses, logo carousel, and the on-board HUD bar.

### Added

- **Live-input telemetry in spec v1 — optional `subject.telemetry` object (#102, slice 2
  of #20).** A new **optional `telemetry` sub-object on `subject`** carrying the on-camera
  driver's live inputs: `throttle` (0–1), `brake` (0–1), `speed` (canonical km/h),
  and `gear` (integer; `0` neutral, `-1` reverse by convention). Additive and
  backward-compatible — every field is optional, `additionalProperties` stays `true`, and a
  payload with **no** `subject.telemetry` still validates, so **`schemaVersion` stays
  `"1"`** (same precedent as `session` / `notable` / `gap_to_leader`). Grouped under its own
  sub-object to isolate the high-churn, every-tick input channel from the stable `subject`
  identity fields. *Dumb overlay, smart producer*: the producer owns every value; the widget
  renders it verbatim. `spec/v1/schema.json` + `SPEC.md` + compliance fixtures (`telemetry`
  present / partial, and the no-`telemetry` backward-compat case asserted in the harness);
  the reference mock producer emits `subject.telemetry` for the on-camera subject each
  running-phase tick (parked phases omit it). See `docs/plans/0.6.0-onboard-hud.md`.

- **Vehicle identity fields in spec v1 — optional `car_number` / `make` / `model`.** Three
  additive, optional string fields on each `vehicle`: `car_number` (rendered verbatim as a
  string so leading zeros survive; distinct from the opaque `slot_id`), `make` (manufacturer),
  and `model` (chassis). Backward-compatible — all optional, `additionalProperties` stays
  `true`, a payload without them still validates, **`schemaVersion` stays `"1"`**. Consumed by
  the on-board HUD's configurable identity (below). `schema.json` + `SPEC.md` + compliance
  assertion; the mock producer emits them for a full multi-class field.

- **On-board HUD widget (#26).** An over-camera on-board HUD
  (`app/src/routes/onboard/OnBoardHud.svelte`) on its own **`/onboard`** route and composed
  into `/all`. It reads the on-camera subject's **live inputs every tick** (unlike the
  cut-driven lower-thirds): throttle/brake fill bars (green/red per broadcast convention), a
  rounded **speed** readout, and a **GEAR** indicator (`N` for neutral, `R` for reverse).
  A per-widget **`speedUnit` toggle** switches the speed readout between **km/h** (default)
  and **mph** — surfaced as a "Speed in mph" checkbox in the `/config` editor, or `?unit=mph`
  on the standalone `/onboard` route; the producer emits canonical km/h and the widget
  converts (`mph = km/h × 0.621371`).
  - **Configurable driver/vehicle identity.** An optional identity strip shows the on-camera
    driver's **name / number / class / make / model**, each toggled independently (name +
    number on by default) via a "driver info shown" control in `/config`. Name is from
    `subject.driver_name`; number/class/make/model from the matching `vehicles[]` entry.
  - **Driver lower-third hand-off (#21).** So the driver name never shows in two places at
    once, the HUD holds off while the driver lower-third plays its "now on camera" dwell and
    reveals when it wipes out (a `waitForLowerThird` toggle, on by default; the HUD mirrors the
    lower-third's own dwell timing). Only applies on `/all`; the standalone `/onboard` route
    has no lower-third to wait for.
  - Tolerates absent / partial / garbage `telemetry` and identity without rendering an empty
    plate (idles in parked phases); the bar transition is gated to real motion (snaps under
    reduced motion).

## [0.5.0] - 2026-07-07

### Added

- **Session state in spec v1 — optional `session` object (#90, slice 1 of #20).** A new
  **optional, top-level `session` object** on the spec-v1 payload carrying session-level
  broadcast state: `flag` (free-form: green/yellow/red/checkered/white/none),
  `full_course_yellow`, `safety_car`, the timed clock (`time_remaining` /
  `session_length`), the lap counter (`laps_remaining` / `total_laps` /
  **producer-owned `current_lap`**), and an optional `basis` (`"time"` | `"laps"`)
  override. Additive and backward-compatible — every field is optional,
  `additionalProperties` stays `true`, and a payload with **no** `session` still
  validates, so **`schemaVersion` stays `"1"`** (same precedent as `notable` /
  `gap_to_leader`). *Dumb overlay, smart producer*: the producer owns every judgment —
  in particular the lap number is producer-owned (`current_lap`), rendered verbatim, never
  derived from `total_laps` − `laps_remaining`. `spec/v1/schema.json` + `SPEC.md` +
  compliance fixtures (`session` present / partial, and the no-`session` backward-compat
  case asserted in the harness); the reference mock producer emits `session` across its
  phase cycle (FCY + Safety-Car windows, timed and lap-limited legs, the endurance
  `basis:"laps"` flip). See `docs/plans/0.5.0-spec-fields-session-status.md`.

- **Race Control status widget (#25).** A compact, content-sized flag / Full Course
  Yellow / Safety-Car status pill (`app/src/routes/racecontrol/RaceControlStatus.svelte`)
  on its own **`/racecontrol`** route and composed into `/all`. It renders the current
  flag as a coloured square + label, with distinct **FCY** and **Safety Car** chips that
  appear only when active (the pill grows to fit); a cautionary pulsing ring (with a
  static reduced-motion fallback, mirroring the battle box) marks FCY/SC. Driving these
  from producer state is a reliability win — in LMU the FCY/SC labels ship manual-only.
  Tolerates absent / partial / unknown `session` data without rendering an empty plate.

- **Session clock and qualifying pole time in the standings tower (#93, #94).** The
  standings tower header now shows the session **countdown clock or lap counter** next to
  the mode (e.g. `QUALIFYING · 4:32`, `RACE · LAP 47 OF 58`) — the native "Session Info"
  readout — with automatic timed-vs-lap selection (honor `basis`; else `time_remaining` →
  clock; else the lap fields → counter; else nothing), the producer-owned `current_lap`
  rendered verbatim. In a lap-timed session (qualifying / practice) the leader's cell now
  shows its **pole / benchmark lap time** instead of the word `LEADER`, while the field
  shows deltas; a race keeps reading `LEADER`. Progress logic lives in the shared,
  unit-tested `app/src/design/sessionProgress.js`.

## [0.4.0] - 2026-07-05

### Added

- **Class-aware standings tower (#28, spec-v1 scope).** The standings tower
  (`app/src/routes/tower/StandingsTower.svelte`) now understands a multi-class
  field. A new additive per-widget knob **`classDisplay: 'inline' | 'grouped'`
  (default `'inline'`)** selects the layout: **inline** keeps the single
  overall-position list but badges each row with its position within its class
  (e.g. `1/7`); **grouped** splits the field into per-class sections in
  class-registry order (like the grid/results slides), with positions restarting
  within each class. The header now reflects the session — derived from
  `snapshot.mode` (RACE / QUALIFYING / PRACTICE, unknown modes uppercased),
  falling back to the `label` prop when absent. A `?class=<VClass>` URL knob
  narrows the tower to one class (case-insensitive; absent = all), mirroring the
  slides — read by `TowerPage` and `AllView`, with a distinct "No cars in this
  class" empty state. `classDisplay` is surfaced in the `/config` editor for the
  tower widget and round-trips through saved profiles (no `configVersion` bump).
  The on-camera re-cut flash (#68) and reduced-motion gating are preserved in both
  layouts. Each row's timing column now reads its **gap to the leader** (#28, via
  the additive spec-#20 `gap_to_leader` field) — to the overall leader in the inline
  layout and to the class leader in the grouped layout (`LEADER` on top, `—` when
  undetermined) — replacing the former last-lap placeholder.

- **Full results / standings slide (#23).** A full-screen, opaque takeover board
  (`app/src/routes/results/ResultsSlide.svelte` + `ResultsPage.svelte`) on its own
  `/results` route, for showing end- or mid-session results. Every vehicle is
  listed strictly in `position` order with its class chip, driver name, and best
  lap. A `?class=<VClass>` URL knob narrows the board to a single class
  (case-insensitive; absent = all classes), mirroring the `?show=` / `?hide=`
  convention. Explicit idle states — "Waiting for results…" with no snapshot, and
  a distinct "No cars in this class" when a class filter matches nothing — so the
  board never blanks.

- **Starting-order / grid slide (#24).** A full-screen, opaque takeover board
  (`app/src/routes/grid/GridSlide.svelte` + `GridPage.svelte`) on its own `/grid`
  route, for showing the pre-race starting grid. Cars are grouped per class (in
  class-registry order) and laid out in a conventional staggered two-column grid,
  strictly in `position` order within each class, each cell showing its class bar,
  grid position, and driver. A `?class=<VClass>` URL knob narrows the board to a
  single class (case-insensitive; absent = all classes grouped), mirroring the
  `?show=` / `?hide=` convention. Explicit idle states — "Waiting for grid…" with
  no snapshot, and a distinct "No cars in this class" when a class filter matches
  nothing — so the board never blanks.

### Changed

- **Reference mock producer auto-cycles the session phases (#66, dev tooling).** The
  zero-dependency mock producer's `simulate` mode
  (`producers/mock/simulate.js` / `server.js`) no longer emits one endless green-flag
  race; it now loops through a full session — **qualifying → grid → race → results** —
  so a single live mock exercises the whole overlay set. Each phase classifies
  `position` on its own terms (qualifying by best lap, grid frozen to the qualifying
  result, race by distance, results frozen to the final order), the director keeps
  cutting the on-camera `subject` throughout so the lower-thirds fire in every phase,
  and qualifying surfaces `notable.class_best_lap` false→true edges. Every tick of
  every phase stays spec-v1 valid (`schemaVersion:"1"`; no schema change — `mode` is a
  free string). Phase durations are env-configurable (`QUALI_SECONDS`, `GRID_SECONDS`,
  `RACE_SECONDS`, `RESULTS_SECONDS`); transitions are logged to stdout;
  `validate-simulator` now asserts every phase is visited and validated. Producer-only;
  no app or spec change. See `producers/mock/README.md`.

- **Re-cut reveal for lower-thirds and the standings tower (#64).** When the camera
  cuts to a new on-camera driver while a lower-third is already up, the plate now
  replays the full skewed bar-wipe — the old driver's plate plays its exit and the
  new driver's plays its entrance — instead of silently swapping the name in place.
  The driver name-tag (#21) keys its shell on the on-camera `slot_id`; the
  qualifying/sector timing bar (#22) keys on the displayed card identity so both a
  camera cut and a fresh class-best flash re-reveal (the class-best flash still
  freezes the earning driver). The standings tower's on-camera highlight now sweeps
  an on-brand mint shine — a raked bar-wipe, not the original box-shadow glow (#73) —
  across the newly-selected row. Reduced-motion viewers keep an instant swap.

- **Logo / sponsor carousel switches with the bar-wipe reveal (#82).** The logo
  rotation widget (`app/src/routes/logos/LogoRotation.svelte`) no longer cross-fades
  between sponsors — it now uses the same skewed bar-wipe vocabulary as the
  lower-thirds and tower re-cut: the outgoing logo wipes **out** under a raked mint
  shine bar, then the incoming one wipes **in**. The reveal is confined to the logo
  box — not the full slot, so the shine never sweeps empty space beside a smaller
  mark — and its bar sweeps the full width; the wrapper translates only (never skews)
  so a brand mark is never sheared (#85). Reduced-motion viewers keep a plain fade
  with no shine.

- **Reference mock producer emits realistic lap times (#76, dev tooling).** The
  mock's simulated lap times now derive from per-class pace baselines plus relative
  per-driver noise instead of uniform placeholder values, so the timing columns and
  gap-to-leader readouts exercise plausible data. Producer-only; no app or spec
  change.

### Fixed

- **Lower-third exit and tower highlight now animate under real motion (#68).** Two
  shipped animations never fired for viewers with `prefers-reduced-motion:
  no-preference`. (1) The lower-third's skewed bar-wipe **exit** was skipped — the
  plate just vanished — because the shell's `out:` transition was local while the
  plate is torn down by the parent widget's `{#if}` / `{#key}` block, and a local
  out does not play on ancestor teardown; it is now `out:…|global`, so a plain hide
  wipes out and a driver change plays wipe-out → wipe-in. (2) The standings tower's
  on-camera **glow-in never replayed** when the highlight moved to a new driver,
  because it relied on a CSS animation restarting when a persistent, re-sorted row
  merely gained `.row--oncam`; the reveal now plays on a fresh, subject-keyed flash
  overlay rendered only for the on-camera row, so it replays on every switch.
  Reduced-motion behavior is unchanged (instant, no motion). New tests exercise the
  real-motion (`no-preference`) path, which the suite's global reduced-motion stub
  had previously left unexercised.

- **Lower-third shine bar sweeps on exit, not just entrance (#71).** The skewed mint
  shine that sweeps across a lower-third on entrance now also sweeps on the exit
  wipe-out; previously the plate's content wiped out but the bar stayed parked at its
  entrance end-frame (a `both`-fill animation is not restarted under the same name),
  so the exit read as a plain wipe. A distinct exit keyframe restarts the sweep.

- **Battle box: intensifying border wraps the whole widget and is gated to racing
  modes (#80, #81).** The proximity-driven intensifying border now frames the entire
  battle box instead of an inner element, and no longer renders in known non-racing
  sessions (qualifying / practice / grid / results), where "fighting for position"
  has no meaning — a denylist, so custom/unknown race modes still show it and a
  blank/absent mode shows nothing.

## [0.3.0] - 2026-07-03

### Added

- **Skewed bar-wipe reveal for the lower-thirds.** Both lower-third widgets — the
  driver identity name-tag (#21) and the qualifying/sector timing bar (#22) — now
  share a presentational shell (`app/src/lib/LowerThirdShell.svelte`) that owns the
  smoked-glass plate frame, an angled mint shine bar, and a clipped content wrapper.
  On a camera cut the plate skew-slides in and the content wipes in behind the raked
  bar (~0.5s); on hide the content wipes out under the bar and the emptied plate
  skews off (~0.6s, a Svelte `out:` transition). Each widget renders its own inner
  layout through the shell, so all fire/dwell/hide and #22's class-best flash logic
  is unchanged. Honors `prefers-reduced-motion`: reduced-motion viewers get a plain
  quick fade in and an instant unmount (no lingering node).

- **Spec v1.x — producer notability + target-lap fields (additive, no
  `schemaVersion` bump).** A minor revision of spec v1 adds OPTIONAL, additive
  per-vehicle fields the producer computes and the overlay renders (dumb overlay,
  smart producer): `vehicles[].notable` — an open object of producer-set booleans
  (`class_best_lap`, `session_best_lap`, `personal_best_lap`) — plus
  `vehicles[].target_lap` (the reference "time to beat", seconds) and optional
  `delta_to_target`. These gate #22's class-best flash. Because `schemaVersion` is
  reserved for breaking changes and `schema.json` sets `additionalProperties: true`
  at every level, the version string stays `"1"`: old consumers ignore the fields,
  new consumers tolerate their absence. Documented in `spec/v1/schema.json` and
  `spec/v1/SPEC.md`; new fixtures `spec/v1/fixtures/race-class-best.json` and
  `qualifying-target.json`; the reference mock producer (`producers/mock/simulate.js`)
  now emits them. See `docs/decisions/0002-lower-third-widgets.md`.
- **Driver lower-third widget (#21)** — a broadcast-style identity name-tag for the
  on-camera driver (`subject`): driver name, position, and class chip, rendered from
  the resolved `vehicles[]` entry. It has its own `/driver` Browser Source route and
  composes into `/all` as the new `driver` widget. Unlike the always-on tower/battle
  widgets it is **subject-driven and edge-triggered** — it fires on a camera cut
  rather than rendering continuously:
  - **Trigger modes** (per-widget config): `dwell` (default) shows the card on each
    subject change then auto-hides after `dwellSeconds` (default 6) even if the camera
    stays; a new cut re-fires and **resets the dwell in place** (no hide→show flicker).
    `persistent` shows whenever the subject is valid and hides when it isn't (no timer).
  - **Fire-once on connect** (`showOnConnect`, default true) so opening the source
    shows the current driver briefly; **edge-triggered** so an unchanged subject
    repeated every snapshot never re-fires; `A → null → A` re-fires as a genuine cut.
  - **Subject resolution**: valid (slot_id resolves to a vehicle → full card),
    degraded (name only when the slot is unresolved), idle (no subject → renders
    nothing). The overlay reacts only to producer state changes and its own dwell
    timer — it computes nothing about the race.
  - The fire/dwell/hide logic lives in a **reusable, unit-tested trigger module**
    (`app/src/lib/lowerThirdTrigger.js`) that the qualifying/sector lower-third (#22)
    will reuse. Config adds per-widget `trigger` / `dwellSeconds` / `showOnConnect`
    (defaulted, additive — no `configVersion` bump), surfaced in the `/config` editor
    for lower-third widgets.
- **Qualifying / sector lower-third widget (#22)** — a broadcast timing bar for the
  on-camera driver (`subject`): best & last lap, per-sector times (S1/S2/S3), and —
  when the producer provides them — `target_lap` / `delta_to_target`, rendered from
  the resolved `vehicles[]` entry. It has its own `/qualifying` Browser Source route
  and composes into `/all` as the new `qualifying` widget (offset above the driver
  name-tag so the two bottom lower-thirds don't overlap).
  - **Mode-gating (Decision C):** by default the bar only shows/fires on a camera cut
    when `mode ∈ {qualifying, practice}` (per-widget config `modes`); in other modes a
    plain cut does not fire.
  - **Class-best flash (Decision C extension):** independent of `modes`, when the
    **producer** flips the subject's `notable.class_best_lap` flag false→true, the bar
    flashes the "fastest lap" moment for a dwell (config `fireOnClassBest`, default on).
    Per the dumb-overlay principle the overlay **only tracks whether that producer flag
    changed vs. the previous snapshot** — it never scans lap times to compute a class
    best — and it does not fire for a pre-existing flag on the baseline snapshot.
  - **Reuses the #21 `lowerThirdTrigger`** (dwell / persistent / showOnConnect) via a
    composite trigger key that changes on a mode-eligible cut OR a fresh class-best
    edge; #21's module behavior and tests are unchanged. Config adds per-widget `modes`
    and `fireOnClassBest` (defaulted, additive — no `configVersion` bump), surfaced in
    the `/config` editor for the qualifying widget.
- **Mock producer — prompt emit on camera cuts.** The reference simulator now
  sub-steps and emits a `state` snapshot promptly on a `subject` change (within one
  sub-step, ≤ ~150 ms) instead of only on the fixed cadence, honoring the spec's
  non-normative latency SHOULD so the lower-thirds fire crisply against the live mock.
  Total sim-time per real second and the director's (now time-based) on-camera dwell
  are unchanged. New fixtures `spec/v1/fixtures/race-pre-class-best.json`,
  `qualifying-sector-a.json`, and `qualifying-no-timing.json`.

### Changed

- The lower-third plate chrome (background, blur, border, radius, shadow,
  `overflow:hidden`) moved out of `DriverLowerThird.svelte` /
  `QualifyingLowerThird.svelte` into the shared `LowerThirdShell`; the widgets now
  own only their inner card layout. No visual or behavioral change to the cards
  themselves.

## [0.2.0] - 2026-07-03

### Added

- **Per-widget "hide when idle"** — a widget can be configured to drop out of the
  overlay while it has nothing meaningful to show, instead of rendering an idle
  placeholder. Opt-in per widget (`config.widgets.<key>.hideWhenIdle`, default off)
  and only offered for widgets that define an idle predicate: the **battle box**
  (hidden in clear air — no car ahead or behind the on-camera driver) and the
  **logo rotation** (hidden when no images are configured). The spec stays a pure
  data feed — this is a consumer/config presentation choice, driven by the same
  `relationship` data the battle box already renders from.
- **Delete profiles** — the companion server now supports `DELETE /api/profiles/<name>`,
  and the `/config` editor has a Delete button that removes the named profile from
  the server (with a confirm).
- **Configurable canvas size** — the overlay config now carries a `canvas` size
  (`{ w, h }`, default 1920×1080). The `/config` editor exposes a Canvas Size
  control (width/height + 1920×1080 / 1280×720 presets), the `/all` render scales
  the configured canvas to the Browser Source, and widgets re-clamp onto a smaller
  canvas. Lets you tighten the canvas so `/all` isn't a mostly-empty 1920-wide area.
- **One-command dev stack** — `make dev` runs the app, the reference mock producer,
  and the companion server together under one prefixed log (Ctrl+C stops all of
  them); `make help` lists every target, with `dev-app` / `dev-mock` / `dev-server`
  to run a piece on its own. Backed by a zero-dependency launcher
  (`scripts/dev.mjs`).
- **Config UI — the overlay editor at `/config` (#34, part 2 of 2)** — a WYSIWYG
  editor to arrange the overlay without touching code or CSS, completing epic #19.
  A live 1920×1080 preview (the real `/all` render) with **drag-to-move and
  resize handles** per widget; a panel to toggle visibility and set exact
  geometry/z-order; **logo management** (upload via the companion server, add/
  reorder/remove rotation images, set per-slot duration + order); a producer-URL
  field; and **named profiles** — save/load through the server, with a generated
  OBS Browser Source URL to copy. Degrades to client-only authoring (**export
  `config.json`**) when no server is running. Config **round-trips**: save a
  profile → reload it → an identical `/all` render (covered by a behavioral test).
- **Companion server — `battlecast serve` (#34, part 1 of 2)** — an optional,
  zero-dependency Node server (built-in `http`, Node ≥ 22, same stack as
  `producers/mock`) that serves the built overlay app with **SPA fallback** (so
  `/tower`, `/battle`, `/all`, `/logos`, `/config` all resolve) plus a small
  **config + asset API**: `GET/PUT/POST /api/profiles[/<name>]` persists layout
  profiles as `data/profiles/<name>.json`, and `GET/POST/DELETE /api/logos[/<file>]`
  + `GET /logos/<file>` store and serve uploaded logo images under `data/logos/`.
  This is the write/serve side of the overlay-config contract (counterpart to the
  #16 read side). Binds to `localhost` by default; uploads are validated (allowed
  image types only, ≤ 5 MiB, sanitized filenames) and profile names are restricted
  to prevent path traversal. Served logo assets carry `nosniff` + a locked-down CSP,
  so an uploaded SVG can't execute as active content (it still renders via `<img>`).
  The render path still works as a pure static deploy —
  the server is optional. The config-UI editor (`/config`) lands in the next part.
- **Logo / sponsor rotation widget (#33)** — a new widget that cycles a set of
  branding images on a per-slot timer with a fade, driven entirely by the overlay
  config's `logoRotation` block (`{ images, perSlotSeconds, order }`, where `order`
  is `sequential` or `shuffle`) — nothing is hardcoded. Matches rF2's native timed
  sponsor carousel (a gap in LMU). It has its own `/logos` Browser Source route and
  composes into `/all` as the `logos` widget. Renders an explicit idle state when no
  images are configured. Images load by URL (`/logos/<file>`), backed by the
  companion server or a static folder (#34).
- **Configurable `/all` layout (#16)** — the `/all` overlay now honors a per-profile
  layout config instead of a hardcoded side-by-side arrangement. A new
  `loadConfig()` loader (`app/src/lib/overlayConfig.js`) resolves the layout with
  precedence **explicit URL params → fetched profile JSON (`?profile=<name>` →
  `/api/profiles/<name>`, falling back to `/config/<name>.json`) → built-in
  default**, so existing `/all` users are unbroken. This is the read side of the
  overlay-config contract pinned by the #32 decision — the source of truth for the
  `configVersion: "1"` shape (per-widget `{visible, x, y, w, h, z}` geometry on a
  fixed 1920×1080 canvas, `logoRotation`, `producer`, `theme`) that #33 and #34
  build against. Widgets can be positioned, sized, hidden, and z-ordered; `?show=`/
  `?hide=` URL params toggle a widget without editing the profile.

### Fixed

- **`/all` (and `/config`) rendered offset and boxed-in on wide windows.** The
  Vite scaffold styles the `#app` mount as a centered, max-width, side-bordered
  column, which pushed the overlay ~400px right (off the right edge, with the
  border drawn as a visible box) on any window wider than the column. Real routes
  now neutralize that constraint and render full-bleed; overlay routes stay
  transparent. This is the actual cause of the "weirdly wide" `/all`.
- **`/config` editor polish.** The Load-profile dropdown is always visible (disabled
  with a reason when there are no saved profiles), so you can pick a profile to load
  as easily as you save one. Panel inputs no longer overflow past the right edge
  (border-box sizing + non-blowout flex/grid children). Widget drag boxes now match
  what renders: widgets fill their configured slot width, and the default widget
  widths match each component's intrinsic size (tower 380px, battle 440px) instead of
  a 640px box that dwarfed the battle widget. Server-side logos can be deleted from
  the server (not just removed from the rotation). Clicking the OBS Browser Source
  URL copies it to the clipboard.
- **Companion server no longer collides with rF2.** The default port moved from
  `5397` to **`7397`**. rFactor 2 runs its own control panel on `5397`, so on a real
  broadcast machine `battlecast serve` failed to bind it (`EACCES`) — the very
  reason the config UI often had no server to talk to. `7397` keeps the sim `_397`
  mnemonic (rF2 `5397`, LMU `6397`) but sits above both. Override with `--port` /
  `PORT` as before. (If you saved an OBS Browser Source URL with `:5397`, update the
  port.)
- **`/config` Save and logo upload now work in dev.** Vite dev now proxies `/api`
  and `/logos/` to the companion server, so the editor reaches the config/asset API
  on `localhost:5173` instead of leaving **Save** and **Upload** permanently
  disabled. Both controls now also carry a tooltip explaining they need the
  companion server (run `make dev`) when it isn't reachable. The bare `/logos`
  overlay route is unaffected — only `/logos/<file>` asset requests are proxied.
