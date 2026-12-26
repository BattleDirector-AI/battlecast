# Overlay Configuration

The layout/visibility/rotation/motion/theme contract that render pages read and the `/config` UI writes.
Decision record: `docs/decisions/0001-overlay-config-and-asset-persistence.md`; implementation in
`how/renderer.md`.

## Behavioral Rules

### Contract & versioning

1. Config carries its own **`configVersion`** (`"1"`), numbered independently of the spec
   `schemaVersion` and the app release version.
2. Config additions are **additive + defaulted** — new per-widget knobs are normalized onto every
   widget and do not bump `configVersion`. Every existing profile keeps loading and keeps its
   saved geometry and saved values. A new knob's default may change how an existing profile
   looks (rule 42's short names do), but never its saved geometry or the meaning of a value it
   already holds. The same goes for a changed default value of an existing field, such as the
   tower's default `w` (rule 45): it reaches only profiles that do not store that field. A
   profile that stores `w: 380` keeps rendering its tower 380 wide. A stored geometry value that
   rule 6 does not read as a number (`x: ''`, `w: true`) is not saved geometry: that field takes
   the widget's default, like a field the profile does not store.
3. **Split read from write:** render pages only *read* config over HTTP; the `/config` UI is the
   only writer. The render path is identical whether config/assets come from the companion server or
   a static host.

### Loading & precedence

4. Config resolution follows precedence **explicit URL params → fetched profile JSON → built-in
   default**. Nothing provided ⇒ default layout, so existing `/all` users are never broken.
5. `?profile=<name>` fetches server mode (`/api/profiles/<name>`) first, then static mode
   (`/config/<name>.json`). A missing/malformed profile **logs a warning and falls back to default**
   — best-effort, never blank, never thrown (mirrors the spec's tolerance ethos).
6. Normalization coerces any partial/malformed config into the full shape: every widget gets a
   boolean `visible`, finite geometry, and all defaulted knobs. A widget's `x`, `y`, `w`, `h` and
   `z` are each read as a **valid number**: a finite number, or a non-blank string that JavaScript
   `Number()` turns into a finite number (so surrounding whitespace, a sign, a decimal point, an
   exponent, and a `0x` hex prefix are accepted: `' 1500 '`, `'-12'`, `'1e3'`, `'0x10'`), stored
   as that number (`'1500'` becomes `1500`). A sign and a `0x` prefix do not combine: `'-0x10'`
   and `'+0x10'` are not valid numbers. Everything else is not a valid number and MUST NOT be
   read as one: a blank or whitespace-only string (it is not 0), a string that is not wholly a
   number (`'abc'`, `' 12abc'`, `'380px'`), `'Infinity'`, `null`, a boolean (`true` is not 1), an
   array (`[5]` is not 5), an object, a missing value. Such a field takes the widget's default
   instead; an unknown widget key's default for each of the five is 0.
   **Unknown widget keys from a newer profile are preserved** (forward-compat), defaulting hidden.
7. `?show=` / `?hide=` comma lists are the **highest-precedence** visibility override, applied after
   normalization so they win over both profile and default.
8. Producer SSE URL for `/all` is picked as `?src=` → profile `producer.src` → default
   (`http://localhost:8080/events`).

### Geometry

9. Geometry is **absolute px against a fixed canvas** (default 1920×1080, LMU's supported
   resolution; configurable per profile via `config.canvas`, min edge 320). `canvas.w` and
   `canvas.h` are each read as a valid number (rule 6); one that is not takes its default edge
   (`w` 1920, `h` 1080), so a blank, `true` or `[1280]` is not an edge of 0, 1 or 1280. A valid
   number is rounded to the nearest integer and then raised to the 320 minimum (`'1280'` becomes
   1280, `-5` becomes 320). A `canvas` that is not an object takes 1920×1080. The render page scales
   the canvas uniformly to the viewport, so a broadcaster gets the same layout at any Browser Source
   size. Widgets paint in ascending `z` order.
45. **Default tower and battle-box geometry.** The built-in default tower is 400 wide
    (`w: 400` at `x: 24`), and the standalone `/tower` route's `--bc-tower-width` token is
    `400px`, so the tower is the same width on both entry points out of the box. The default
    battle box sits at `x: 448` (its `w` stays 440), keeping the same 24px gap to the right of
    the default tower, so no two default widgets in the top band overlap: tower 24–424,
    battle box 448–888, Race Control 900–1260. The editor's keep-on-canvas clamp applies to the
    new default as to any geometry: on a canvas narrower than 424 it moves or narrows the
    tower to fit. Decision record: `docs/decisions/0020-tower-table-columns.md`.

### Motion

10. The overlay animates by default; `reducedMotion` (profile, default false) turns transitions
    down. Resolution precedence: `?motion=` URL param → `reducedMotion` config → default full. The
    resolved mode is written once to `<html data-motion="full"|"reduced">`, the single source both
    CSS (`:root[data-motion=…]`) and JS read. The OS `prefers-reduced-motion` media query is NOT
    consulted (OBS/CEF reports `reduce` and would otherwise hard-cut every transition).

### Per-widget knob applicability

11. Normalization puts most knobs on every widget, so all widgets have the same shape. A knob that
    the table says one widget carries is on that widget only. Only some widgets **read** each knob:

    | Knob | Read by | Meaning |
    |---|---|---|
    | `visible`, `x/y/w/h/z` | all | geometry + visibility |
    | `plateAlpha` | plated widgets | background-plate opacity (0.82 default; the plate only, not text/borders) |
    | `textScale` | text-rendering widgets (all but logos) | text size in percent, 100 to 200 in steps of 5 (rules 39–41) |
    | `hideWhenIdle` | supporting widgets (battle, logos, driver, qualifying) | auto-hide when idle |
    | `idleGraceSeconds` | battle | exit grace before an ended battle goes idle (rule 36) |
    | `hideDuringReplay` | battle | hide the battle box while `mode` is a replay (rule 72, `widgets.md` rule 122). Only the `battle` widget carries it |
    | `trigger`, `dwellSeconds`, `showOnConnect` | lower-thirds (driver, qualifying) | fire/dwell timing |
    | `dwellSeconds` | updates | how long each race update card stays up (rule 50) |
    | `dwellSeconds`, `lines` | info | how long each info line stays up, and the broadcaster's own lines (rule 52; `lines` is carried by the `info` widget only) |
    | `weatherCard` | info | whether the weather card joins the info panel's rotation (rule 57; carried by the `info` widget only) |
    | `tempUnit` | weather, info | `c` (default) / `f` temperature display unit (rule 54) |
    | `modes`, `fireOnClassBest` | qualifying | mode-gating + class-best flash |
    | `classDisplay` | tower | inline vs grouped multi-class layout |
    | `towerMetrics` | tower | `{interval,pit,tire,fuel,lapFlash}` toggles (interval and lapFlash on, rest off by default; rule 38) |
    | `maxRows`, `cycle` | tower | overflow row cap + pinned-rows/cycling-window config (see `tower-overflow.md`) |
    | `speedUnit`, `driverInfo`, `waitForLowerThird` | onboard | unit, identity fields, hand-off |

46. **`dwellSeconds`** (lower-thirds; default `6`) is how long a `dwell`-trigger lower-third shows
    once it fires (widgets rule 16). It is read as a valid number (rule 6). A valid number greater
    than 0 is stored as that number (`'7.5'` becomes 7.5); anything else — not a valid number, 0,
    or negative — takes the default. So a blank, `null`, `true` or `[5]` is not a dwell of 0, 1 or
    5 seconds. The race update box's and the info panel's `dwellSeconds` have their own default
    and range (rules 50, 52).

12. **Tower overflow config** (`maxRows`, `cycle`; only the tower reads them). `maxRows`: `"auto"`
    (fit the configured height) or an integer cap. `cycle`: `enabled` (default true), `perPageSeconds`
    (default 8, floored at 4), `pinTop` (default 3), `pinScope` (`"overall"` default | `"class"`),
    `pinSubject` (default true). Additive + defaulted, so existing profiles render identically until a
    field exceeds what the tower can show. Behavior is specified in `what/tower-overflow.md`.
    These two knobs configure the tower on **both** entry points — the widget inside
    `/all` and the standalone `/tower` Browser Source, which derives its slot height from its own
    viewport (`tower-overflow.md` rules 18–20).

13. **URL-only knobs** (not stored in a profile) layer on top of the loaded config per Browser
    Source: `?class=<vehicle_class>` is a **cross-route field filter** read by `/tower`, `/all`,
    `/grid`, and `/results` (narrows the rendered field to one class); `?metrics=` on the standalone
    `/tower` route selects which `towerMetrics` are on (comma list; the analogue of `?unit=mph` on
    `/onboard`); `?show=`/`?hide=` (rule 7) and `?motion=` (rule 10) as above.

14. **Editor control surface.** The `/config` editor exposes controls for the per-widget knobs a
    broadcaster tunes — geometry, visibility, and each widget's own settings (as it already does for
    the tower's `classDisplay`/`towerMetrics`, the lower-third triggers, and the on-board HUD unit).
    This **includes the tower's overflow settings** — `maxRows` and the `cycle` pinned-rows/window
    knobs — so cycling is configured through the UI, not only by hand-editing the profile JSON.

15. **Per-widget plate opacity.** `plateAlpha` (`[0,1]`, default `0.82`) sets the opacity of a
    widget's background **plate** — the translucent panel behind its content — **not** the whole
    widget: text, borders, and bars stay full-strength (deliberately not element `opacity`, which
    would dim everything and hurt legibility). Default `0.82` so existing profiles render
    identically; a broadcaster lowers it for a more see-through plate over busy footage. Read by the
    widgets that render a background plate.

23. **Plate opacity is tunable from the editor.** The `/config` editor gives a plate-opacity
    control in the widget row (rule 14) for each widget that renders a background plate. So a
    broadcaster can make a plate more transparent over busy footage (rule 15). This needs no edit
    of the profile JSON and no round trip through Export and Import. The **plate-rendering
    widgets** are the ten widgets that paint a plate token:
    - `tower` and `battle` (panel and header bar),
    - `driver`, `qualifying`, `updates`, `info` and `replay` (the shared lower-third card),
    - `racecontrol`, `onboard` and `weather` (header-bar plate).

    `logos` puts its images directly over the video, with no panel behind them. So it gets no
    control, as the editor gives `hideWhenIdle` only to widgets that can be idle. The control
    covers the full range `[0,1]` in steps of `0.01`, and it starts at the default `0.82`. It
    shows its current value as text next to it, with two decimals, as the step has. The control
    has its own help copy (rule 16), and the coverage tests require it (rule 19).

24. **Withholding the control does not change the config.** `plateAlpha` stays
    normalized onto every widget (rule 11) whether or not the editor offers a control for it. A
    profile carrying a hand-authored `plateAlpha` for a non-plate widget keeps that value through a
    load → edit → save cycle: the editor never rewrites a knob it declines to show, and rule 6's
    forward-compat guarantee is unaffected.

### Battle box exit grace

36. **`idleGraceSeconds`** (battle; default `5`) is how long the battle box holds an ended battle
    before it goes idle (`widgets.md` rules 37–39). Normalization keeps a finite number clamped to
    `[0, 30]` and replaces anything else (absent, null, a string, `NaN`) with the default `5`; `0`
    turns the hold off. It is read from the loaded profile by both `/all` and the standalone
    `/battle` route.
37. **The editor exposes it in the battle row** — rule 14's control surface — as a number input
    (`0`–`30`, step `1`) showing the current value, offered for `battle` only. Per rule 16 it carries
    its own help copy, and per rule 19 the coverage tests then require it. Like `plateAlpha`
    (rule 24), withholding the control from the other widgets never rewrites a stored value.

### Battle box during a replay

72. **`hideDuringReplay`** (battle, default `false`) hides the battle box while `mode` is a replay
    (`widgets.md` rule 122).
    1. Normalization keeps a boolean. It replaces all other values with `false`. So `"true"`, `1`,
       `null` and an absent key all give `false`.
    2. The `battle` widget carries the key. No other widget has a `hideDuringReplay` key after
       normalization, and an unknown widget key also has none.
    3. `/all` and the standalone `/battle` route read the key from the loaded profile. A live
       reload applies a change at once (rule 22).
    4. The editor's `battle` row (rule 14) has a **Hide during replay** checkbox
       (`data-testid="hide-replay-battle"`). The checkbox is immediately after the
       `exit grace secs` field. It shows a check only when the stored value is `true`, so it shows no
       check by default. Checking it writes `true`. Clearing it writes `false`. The editor
       gives the checkbox to the `battle` row only.
    5. The checkbox has its own help behind an ⓘ (`data-testid="help-hide-replay-battle"`, rules
       16 and 19). The help text is: "Hide the battle box while your producer shows a replay. The
       box comes back when the replay ends. Off by default: the box then stays up during a replay
       and shows the live gaps."
    6. Save writes the value of the checkbox. The preview's sample snapshot is not a replay
       (rule 71 gives the replay mode to the `replay` widget only). So the preview battle box
       shows with the setting on or off.

### Race update box

50. **Race update box defaults.** The `updates` widget (`widgets.md` rules 69–75) defaults to
    `visible: true` at `x: 1376`, `y: 24`, `w: 520`, `h: 120`, `z: 8`, clear of every other default
    widget (Race Control ends at `x` 1260). Its `dwellSeconds` is how long each update card stays
    up, default `8`. It is read as a valid number (rule 6): a valid number from `2` to `60`
    inclusive is stored as that number (`'7.5'` becomes 7.5), and anything else — not a valid
    number, or a number below 2 or above 60 — takes `8`. So a blank, `null`, `true`, `0`, `1` or
    `90` gives 8. The `info` widget's `dwellSeconds` follows the same default and range
    (rule 52); rule 46's default and range apply to every other widget's `dwellSeconds`. Both
    `/all` and the standalone `/updates` route read it from the loaded profile. A profile saved
    before the widget existed has no `updates` entry and gets these defaults, and
    `configVersion` stays `"1"` (rule 2).
51. **The editor's `updates` row** is part of rule 14's control surface. The row shows the
    widget's title and summary (rule 17) and offers geometry, visibility, plate opacity
    (rule 23), text size (rule 40), and a **dwell secs** number input
    (`data-testid="dwell-updates"`, min `2`, max `60`, step `0.5`, so the spinner reaches
    half-second values such as 7.5 that rule 50 keeps) showing the stored value. The
    dwell input carries its own help copy behind an ⓘ (`data-testid="help-dwell-updates"`) that
    describes update cards, not camera cuts (rules 16, 19). It is a typed number field
    (rule 44): a committed value outside `[2, 60]` is refused and the stored value is kept
    (rule 44b). The row offers no trigger, show-on-connect, or hide-when-idle control. The
    editor's preview sample snapshot carries race events and the preview box takes no baseline
    (`widgets.md` rule 71), so the preview shows update cards while the broadcaster places the
    widget. The sample cards play through once, each for the dwell, and then the box stays
    empty for the rest of the editing session, as the lower-thirds already do in the preview;
    the widget's slot and drag box stay in place.

### Info panel

52. **Info panel defaults and lines.** The `info` widget (`widgets.md` rules 76–82) defaults to
    `visible: true` at `x: 1200`, `y: 816`, `w: 696`, `h: 72`, `z: 9`: bottom right, above the
    logo slot (which starts at `y` 900) and right of the on-board HUD (which ends at `x` 1160),
    so it overlaps no other default widget, hidden ones included. Its `dwellSeconds` is how long
    each line stays up, with rule 50's default and range: a valid number from `2` to `60`
    inclusive is stored as that number, and anything else takes `8`. Its **`lines`** is the
    broadcaster's own list of lines (default `[]`), normalized in this order:
    - a `lines` that is not an array gives `[]`;
    - each entry, in array order, that is not a string is dropped; a string is trimmed, then cut
      to its first 120 characters (JavaScript string length) and trimmed again;
    - an entry that is then blank is dropped, and so is one equal to a line already kept;
    - once 10 lines are kept, the remaining entries are dropped.

    So `[' Follow us @battlecast ', '', 42, 'Follow us @battlecast']` gives
    `['Follow us @battlecast']`. Unlike every other knob, `lines` (like `weatherCard`, rule 57)
    is carried by the `info` widget only: no other widget, including an unknown widget key
    (rule 6), has a `lines` key after normalization. Both `/all` and the standalone `/info` route read `dwellSeconds` and `lines`
    from the loaded profile. A profile saved before the widget existed has no `info` entry and
    gets these defaults, and `configVersion` stays `"1"` (rule 2).
53. **The editor's `info` row** is part of rule 14's control surface. The row shows the
    widget's title and summary (rule 17); the summary says that the panel hides itself when it
    has nothing to show (rule 21: an empty panel would otherwise look broken). The row offers
    geometry, visibility, plate opacity (rule 23), text size (rule 40), a **dwell secs** number
    input (`data-testid="dwell-info"`, min `2`, max `60`, step `0.5`) showing the stored value,
    with its own help copy behind an ⓘ (`data-testid="help-dwell-info"`) that describes info
    lines, not camera cuts or update cards, and an **info lines** list with its own help copy
    behind an ⓘ (`data-testid="help-info-lines"`; rules 16, 19). The dwell input is a typed
    number field (rule 44): a committed value outside `[2, 60]` is refused and the stored value
    is kept (rule 44b). The info lines list holds:
    - one text input per stored line, in stored order (`data-testid="info-line-<i>"`, `<i>`
      counting from 0, `maxlength` 120), showing the line, each with a remove button
      (`data-testid="info-line-remove-<i>"`);
    - a new-line text input (`data-testid="info-line-new"`, `maxlength` 120) and an **Add**
      button (`data-testid="info-line-add"`).

    **Add** appends the new-line input's text, trimmed, to the end of `lines` and clears the
    input. When the trimmed text is blank or equal to a stored line, Add writes nothing and the
    input keeps its text. While 10 lines are stored, the Add button is disabled. **Editing a
    stored line** commits as rule 44's typed fields do, on Enter or when focus leaves the input,
    and keystrokes before the commit change nothing. The committed text is trimmed and replaces
    that line in place. A committed text that is blank, or equal to another stored line, is
    refused: the stored line is kept and the input shows it again. **Remove** deletes that line,
    and the lines after it move up one place. Every change to `lines` reaches the live preview
    at once and is what Save writes. The row offers no trigger, show-on-connect, or
    hide-when-idle control. The editor's preview sample snapshot carries an `event`, so the
    preview shows the header while the broadcaster places the widget. It carries sample
    `info_lines` only while the `info` widget's `lines` is empty: as soon as the broadcaster has
    a line of their own, the sample lines leave the preview snapshot, so the preview rotates the
    broadcaster's lines alone and a first added line shows in the preview at once (as a changed
    line list, `widgets.md` rule 80), unless the weather card (`widgets.md` rule 88, rule 57) is
    the entry on screen: the preview's sample `session.weather` (rule 56) stays in the snapshot
    whatever the `lines`, so the card is still in the new list, keeps the rest of its dwell, and
    the new line follows it (`widgets.md` rules 80, 88). Removing the last line brings the sample
    lines back.

### Event slide content

The profile's `slides` section holds the slide content that the broadcaster types. The Event
slide (`widgets.md` rules 123–130), the Countdown slide (`widgets.md` rules 131–141), the
Schedule slide (`widgets.md` rules 142–150) and the Intro slide (`widgets.md` rules 151–158) show
it.
The section is one place for the content of the event slides, so each event slide reads the same
series name and logo. The producer's `event` object (`protocol-contract.md` rule 23) is a
different thing. No rule in this section reads it. Decision records:
`docs/decisions/0041-event-slide-shared-slides-section.md`,
`docs/decisions/0042-countdown-slide-local-start-and-zero.md`,
`docs/decisions/0044-schedule-slide-picked-next-round.md`,
`docs/decisions/0045-intro-slide-one-line-per-person.md`.

73. **`slides`** is one profile section at the top level of the profile, not a widget and not a
    per-widget knob. Its default has these keys:
    - `series`, `round`, `track`, `logo` and `start` are `''`.
    - `startedText` is `'STARTING NOW'`.
    - `schedule` is `[]`, `scheduleNext` is `1` and `scheduleHeading` is `'SCHEDULE'`.
    - `crew` is `[]` and `crewHeading` is `'BROADCAST TEAM'`.

    Normalization does these steps:
    1. A `slides` that is absent, null, an array, or not an object gives the default.
    2. `series`, `round` and `track` are each text. A string is trimmed, then cut to its first 80
       characters (JavaScript string length), then trimmed again. A value that is not a string
       gives `''`. So `'  GT World Cup  '` gives `'GT World Cup'`, and `3` gives `''`.
    3. `logo` is the URL of an image. A string is trimmed. A value that is not a string gives
       `''`. Normalization does not check that the URL loads.
    4. Normalization keeps every key of an object `slides` that the other steps do not name.
       It keeps the value unchanged. It drops `__proto__`, `constructor` and `prototype`. So a
       profile that a later version saved keeps its other slide content through a load, an edit
       and a save.
    5. `start` is the race start of the Countdown slide: a date and a time with no time zone. A
       string is trimmed. Normalization keeps it only when both of these are true:
       - It has the form `YYYY-MM-DDTHH:MM`: four digits, `-`, two digits, `-`, two digits, the
         capital letter `T`, two digits, `:`, two digits.
       - It names a real date and time. The month is `01` to `12`. The day is a day that the month
         has in that year. The hour is `00` to `23`. The minute is `00` to `59`.

       Every other value gives `''`, which means no start. So `' 2026-11-20T19:00 '` gives
       `'2026-11-20T19:00'`. These give `''`: `'2026-02-30T19:00'`, `'2026-11-20T19:00Z'`,
       `'2026-11-20T19:00:00'`, `'2026-11-20 19:00'`, `'tomorrow'` and the number
       `1795201200000`. Normalization does not compare the start with the clock. A start in the
       past stays.
    6. `startedText` is the text that the Countdown slide shows at the start. It is text, as in
       step 2. When step 2 gives `''`, it gives the default `'STARTING NOW'`. So `'  Lights out  '`
       gives `'Lights out'`, and `'   '`, `''`, `null` and `5` give `'STARTING NOW'`.
    7. `schedule` is the list of rounds of the Schedule slide. A value that is not an array gives
       `[]`. Each round becomes `{ date, track }`, and each of the two is text, as in step 2.
       Normalization drops these entries: an entry that is not an object, and a round with an
       empty `date` and an empty `track`. Then it keeps the first 24 rounds. The date is text, so
       `'14–15 Nov'` is a date.
    8. `scheduleNext` is the number of the next round, counted from 1 in the list that step 7
       gives. Let N be the number of rounds in that list. A valid number (rule 6) that is a whole
       number from 1 to N + 1 stays. A whole number more than N + 1 gives N + 1. Every other value
       gives `1`. The value N + 1 means that all rounds are done.
    9. `scheduleHeading` is the heading of the Schedule slide. It is text, as in step 2. When step 2
       gives `''`, it gives the default `'SCHEDULE'`.
    10. `crew` is the list of people of the Intro slide. A value that is not an array gives `[]`.
        Each person becomes `{ role, name }`, and each of the two is text, as in step 2.
        Normalization drops an entry that is not an object, and a person with an empty `name`. Then
        it keeps the first 12 people.
    11. `crewHeading` is the heading of the Intro slide. It is text, as in step 2. When step 2 gives
        `''`, it gives the default `'BROADCAST TEAM'`.

    Normalizing `slides` changes no other part of the profile. A profile without `slides` renders
    at its saved geometry, and `configVersion` stays `"1"` (rule 2). The standalone `/event`,
    `/countdown`, `/schedule` and `/intro` routes read `slides` from the loaded profile. Each of them also writes
    `data-motion` (rule 10) and `data-theme` (rule 59) from the URL and its profile, as the other
    render pages do. A live reload (rule 22) applies a changed `slides`, motion or preset at once.
74. **The editor's Event section** is part of rule 14's control surface. It is a section of its
    own (`data-testid="event-section"`), in no widget row, with the heading **Event**. The heading
    carries help behind an ⓘ (`data-testid="help-event"`). The section holds these controls, in
    this order:
    1. **series name**, a text input (`data-testid="event-series"`, `maxlength` 80),
    2. **round**, a text input (`data-testid="event-round"`, `maxlength` 80),
    3. **track**, a text input (`data-testid="event-track"`, `maxlength` 80),
    4. **series logo**, a select (`data-testid="event-logo"`, rule 75),
    5. **upload logo**, a file input (`data-testid="event-logo-upload"`, rule 75).

    Each text input shows the stored value. A text input commits on Enter or when focus leaves
    it, as rule 44's typed fields do. Keystrokes before the commit change nothing. The commit
    writes the text normalized as rule 73 says, and the input then shows the stored value. So
    `'  Endurance Cup  '` commits as `'Endurance Cup'`. A blank commit writes `''`, which clears
    the field. Save writes the stored `slides`. The editor never changes another key of `slides`
    (rule 73, step 4). Each control has its own help
    behind an ⓘ: `help-event-series`, `help-event-round`, `help-event-track`, `help-event-logo` and
    `help-event-logo-upload` (rules 16, 19). The `/config` preview does not show the Event slide.
    So the help behind `help-event` says these things (rule 21):
    - The Event slide is its own Browser Source, at `/event` with the profile's `?profile=`.
    - It fills the screen on a solid board.
    - The editor preview does not show it.
    - An empty field shows nothing on the slide, and with all fields empty the slide is a blank
      board.
75. **The series logo uses the logo store.** The logo images are the images on the companion
    server (`companion-server.md` rule 5), the same images that the Logo rotation section uses.
    The Event slide has no store of its own.
    - **The select.** The first option is **none**, with the value `''`. Then there is one option
      for each image on the server, in the server's list order. Its text is the file name and its
      value is the image URL. The stored `logo` can be a URL that no server image has. Then the
      select also has an option for the stored URL, after the server images, with the URL as its
      text. So a profile from a static host keeps its logo. The select shows the stored value.
      Choosing an option writes its value to `slides.logo`. It does not change `logoRotation`.
    - **The upload.** The file input takes one image. It uploads the file to the server as the Logo
      rotation upload does. When the upload succeeds, the editor writes the URL of the new image to
      `slides.logo`. The editor also adds the image to the select. The upload does not add the
      image to `logoRotation`. When the upload fails, `slides.logo` does not change, and the status
      line gives the error. The help behind `help-event-logo-upload` says two things. The image
      goes to the companion server with the other logos. The upload does not add the image to the
      logo rotation.
    - **A deleted image.** The Logo rotation section can delete an image from the server. When
      the deleted image has the URL that `slides.logo` holds, the editor sets `slides.logo` to
      `''`. The select then shows **none**. A deleted image with a different URL does not change
      `slides.logo`.
    - **No server.** While no companion server answers, the file input is disabled. The select
      has no server images. It has the **none** option and, when `logo` is not empty, the option
      for the stored URL.

### Countdown slide content

The Countdown slide (`widgets.md` rules 131–141) reads `slides.series`, `slides.logo`,
`slides.start` and `slides.startedText` (rule 73). The broadcaster types the series name and the
logo in the Event section (rules 74–75). The Countdown section holds only the two Countdown keys.
Decision record: `docs/decisions/0042-countdown-slide-local-start-and-zero.md`.

77. **The editor's Countdown section** is part of rule 14's control surface. It is a section of its
    own (`data-testid="countdown-section"`), in no widget row, with the heading **Countdown**. It
    comes directly after the Event section. The heading carries help behind an ⓘ
    (`data-testid="help-countdown"`). The section holds these controls, in this order:
    1. **race start**, a date and time input (`<input type="datetime-local">`,
       `data-testid="countdown-start"`, `step` 60),
    2. **clear**, a button (`data-testid="countdown-start-clear"`) directly after the race start
       input,
    3. **starting text**, a text input (`data-testid="countdown-started-text"`, `maxlength` 80).

    The section has no control for the series name or the logo.
    - **The race start.** The input shows the stored `start`. An empty `start` shows an empty
      input. The input commits on its `change` event, but only when the input has no bad input
      (`validity.badInput` is false). The commit writes the value normalized as rule 73, step 5,
      says.
    - **A partly typed start changes nothing.** While a part of the date or the time is empty, the
      browser gives the value `''` and sets `validity.badInput`. The editor does not commit then.
      So the stored `start` stays until the broadcaster completes the date and the time.
    - **Clear.** The **clear** button writes `''` to `start`. The input then shows an empty value,
      and the slide shows no clock. The button is disabled while `start` is `''`. An input that the
      broadcaster empties completely also commits `''`.
    - **The starting text.** The input shows the stored `startedText`. It commits on Enter or when
      focus leaves it, as the Event section's text inputs do (rule 74). Keystrokes before the
      commit change nothing. The commit writes the text normalized as rule 73, step 6, says. So a
      blank commit writes `'STARTING NOW'`, and the input then shows `STARTING NOW`.
    - Save writes the stored `slides`. The section never changes another key of `slides`.
    - Each control has its own help behind an ⓘ: `help-countdown-start`,
      `help-countdown-start-clear` and `help-countdown-started-text` (rules 16, 19).

    The `/config` preview does not show the Countdown slide. So the help behind `help-countdown`
    says these things (rule 21):
    - The Countdown slide is its own Browser Source, at `/countdown` with the profile's
      `?profile=`.
    - It fills the screen on a solid board. The editor preview does not show it.
    - It shows the series name and the logo from the Event section.
    - With no race start, the slide shows no timer.
    - At the start, the starting text replaces the timer. The text stays while the start is in the
      past. Only a new start removes it.

    The help behind `help-countdown-start` says these things:
    - The time is the local time of the PC that runs the Browser Source.
    - A reload of the Browser Source does not restart the countdown.
    - A start in the past shows the starting text.

### Schedule slide content

The Schedule slide (`widgets.md` rules 142–150) reads `slides.series`, `slides.logo`,
`slides.schedule`, `slides.scheduleNext` and `slides.scheduleHeading` (rule 73). The broadcaster
types the series name and the logo in the Event section (rules 74–75). The Schedule section holds
only the three Schedule keys. Decision record:
`docs/decisions/0044-schedule-slide-picked-next-round.md`.

80. **The editor's Schedule section** is part of rule 14's control surface. It is a section of its
    own (`data-testid="schedule-section"`), in no widget row, with the heading **Schedule**. It
    comes directly after the Countdown section. The heading carries help behind an ⓘ
    (`data-testid="help-schedule"`). The section holds these controls, in this order:
    1. **heading**, a text input (`data-testid="schedule-heading"`, `maxlength` 80),
    2. for each round, a row with a **date** input (`data-testid="schedule-date-{i}"`), a **track**
       input (`data-testid="schedule-track-{i}"`) and a **remove** button
       (`data-testid="schedule-remove-{i}"`). `{i}` is the place of the round, counted from 0,
    3. the new round: a date input (`data-testid="schedule-new-date"`), a track input
       (`data-testid="schedule-new-track"`) and an **Add** button (`data-testid="schedule-add"`),
    4. **next round**, a select (`data-testid="schedule-next"`).

    The date and track inputs are text inputs with a `maxlength` of 80. The section has no control
    for the series name or the logo.
    - **Text inputs.** The heading and the inputs of each stored round show the stored text. They
      commit on Enter or when focus leaves them, as the Event section's text inputs do (rule 74).
      The commit writes the text normalized as rule 73 says. So a blank heading commits as
      `'SCHEDULE'`.
    - **Add.** The button adds a round with the two new texts to the end of the list. It then
      empties the two inputs. When both texts are blank, it adds nothing. Enter in one of the two
      inputs does the same as the button. The button is disabled while the list has 24 rounds.
    - **A blank round.** A commit that makes the date and the track of a stored round both empty
      changes nothing. The input then shows the stored text again. To remove a round, the
      broadcaster uses the button.
    - **Remove.** The button removes its round, and the rounds after it move one place earlier.
    - **The next round.** The select has one option for each round, with the round number as its
      value. Its text is the round number, then the date and the track that are not empty, with
      ` · ` between the parts. Example: `2 · 14–15 Nov · Monza`. After the rounds there is the option
      **All rounds done**, with the value N + 1. The select shows the stored `scheduleNext`, and a
      choice writes it. The select is disabled while there are no rounds.
    - **The next round stays the same round.** When the broadcaster removes a round before the next
      round, the editor subtracts 1 from `scheduleNext`. When the broadcaster removes the next
      round, the round after it becomes the next round. When there is no round after it, all rounds
      are done. When all rounds are done, they stay done after a removal. A new round after them
      becomes the next round.
    - Save writes the stored `slides`. The section never changes another key of `slides`.
    - Each control has its own help behind an ⓘ: `help-schedule-heading`, `help-schedule-rounds`
      for the rows and the new round, and `help-schedule-next` (rules 16, 19).

    The `/config` preview does not show the Schedule slide. So the help behind `help-schedule` says
    these things (rule 21):
    - The Schedule slide is its own Browser Source, at `/schedule` with the profile's `?profile=`.
    - It fills the screen on a solid board. The editor preview does not show it.
    - It shows the series name and the logo from the Event section.
    - With no rounds, the slide shows no heading and no list.

    The help behind `help-schedule-next` says these things:
    - The rounds before the next round show as done.
    - The slide does not read the dates. The broadcaster must change the next round after each
      event.

### Intro slide content

The Intro slide (`widgets.md` rules 151–158) reads `slides.series`, `slides.logo`, `slides.crew` and
`slides.crewHeading` (rule 73). The broadcaster types the series name and the logo in the Event
section (rules 74–75). The Intro section holds only the two Intro keys. Decision record:
`docs/decisions/0045-intro-slide-one-line-per-person.md`.

81. **The editor's Intro section** is part of rule 14's control surface. It is a section of its own
    (`data-testid="intro-section"`), in no widget row, with the heading **Intro**. It comes directly
    after the Schedule section. The heading carries help behind an ⓘ (`data-testid="help-intro"`).
    The section holds these controls, in this order:
    1. **heading**, a text input (`data-testid="intro-heading"`, `maxlength` 80),
    2. for each person, a row with a **role** input (`data-testid="intro-role-{i}"`), a **name**
       input (`data-testid="intro-name-{i}"`) and a **remove** button
       (`data-testid="intro-remove-{i}"`). `{i}` is the place of the person, counted from 0,
    3. the new person: a role input (`data-testid="intro-new-role"`), a name input
       (`data-testid="intro-new-name"`) and an **Add** button (`data-testid="intro-add"`).

    The role and name inputs are text inputs with a `maxlength` of 80. The section has no control
    for the series name or the logo.
    - **Text inputs.** The heading and the inputs of each stored person show the stored text. They
      commit on Enter or when focus leaves them, as the Event section's text inputs do (rule 74).
      The commit writes the text normalized as rule 73 says. So a blank heading commits as
      `'BROADCAST TEAM'`, and a blank role commits as `''`.
    - **A blank name.** A commit that makes the name of a stored person empty changes nothing. The
      input then shows the stored name again. To remove a person, the broadcaster uses the button.
    - **Add.** The button adds a person with the two new texts to the end of the list. It then
      empties the two inputs. When the new name is blank, it adds nothing and keeps the two texts.
      Enter in one of the two inputs does the same as the button. The button is disabled while the
      list has 12 people.
    - **Remove.** The button removes its person, and the people after that person move one place
      earlier.
    - Save writes the stored `slides`. The section never changes another key of `slides`.
    - The controls have help behind an ⓘ: `help-intro-heading` for the heading, and
      `help-intro-crew` for the rows and the new person (rules 16, 19).

    The `/config` preview does not show the Intro slide. So the help behind `help-intro` says these
    things (rule 21):
    - The Intro slide is its own Browser Source, at `/intro` with the profile's `?profile=`.
    - It fills the screen on a solid board. The editor preview does not show it.
    - It shows the series name and the logo from the Event section.
    - With no people, the slide shows no heading and no names.

### Weather

54. **`tempUnit`** (default `c`) is the temperature display unit: `c` for °C, `f` for °F
    (`widgets.md` rule 84). Normalization keeps exactly the string `c` or `f` and replaces
    anything else with `c`: absent, null, another case such as `F`, a padded string, `celsius`,
    or a value of another type. It is normalized onto every widget for a uniform shape, as
    `speedUnit` is, and the `weather` and `info` widgets read it, each its own. `/all`, the
    standalone `/weather` route and the standalone `/info` route read it from the loaded
    profile; with no profile, or a profile without the key, it is `c`. There is no URL knob for
    it, and `configVersion` stays `"1"` (rule 2).
55. **Weather box defaults.** The `weather` widget (`widgets.md` rules 83–87) defaults to
    `visible: true` at `x: 900`, `y: 80`, `w: 360`, `h: 44`, `z: 10`: top centre, directly under
    Race Control (which ends at `y` 68) and right of the battle box (which ends at `x` 888), so
    it overlaps no other default widget, hidden ones included. A profile saved before the widget
    existed has no `weather` entry and gets these defaults, and `configVersion` stays `"1"`.
56. **The editor's `weather` row** is part of rule 14's control surface. The row shows the
    widget's title and summary (rule 17); the summary says that the box shows only what the
    producer sends and draws nothing without weather (rule 21). The row offers geometry,
    visibility, plate opacity (rule 23), text size (rule 40), and a **Temperature in °F**
    checkbox (`data-testid="temp-f-weather"`), checked exactly when the stored `tempUnit` is
    `f`, which writes `f` when checked and `c` when cleared, with its own help copy behind an ⓘ
    (`data-testid="help-temp-f-weather"`; rules 16, 19). The row offers no trigger,
    show-on-connect, or hide-when-idle control. The editor's preview sample snapshot always
    carries a `session.weather`, whatever the `info` widget's `lines` (rule 53), so the preview
    shows the box while the broadcaster places it.
57. **The info panel's weather card setting.** The `info` widget's **`weatherCard`** (default
    `false`) turns the weather card (`widgets.md` rule 88) on or off. Off by default because the
    weather box (rule 55) is visible by default: with both on, `/all` would show the weather
    twice, and an info panel with no event and no lines would become a weather-only strip.
    Normalization keeps a boolean and replaces anything else with `false`. Like `lines`, it is carried by the `info`
    widget only: no other widget, including an unknown widget key, has a `weatherCard` key after
    normalization. Both `/all` and the standalone `/info` route read it from the loaded profile.
    The editor's `info` row (rule 53) adds a **Weather card** checkbox
    (`data-testid="weather-card-info"`, checked exactly when `weatherCard` is true, so
    unchecked by default) and a
    **Temperature in °F** checkbox (`data-testid="temp-f-info"`, as in rule 56), each with its
    own help copy behind an ⓘ (`data-testid="help-weather-card-info"`,
    `data-testid="help-temp-f-info"`). The card help says that the card shows only while the
    producer sends weather. Every change reaches the live preview at once and is what Save
    writes.

### Replay badge

70. **Replay badge defaults.** The `replay` widget (`widgets.md` rules 117–121) has these defaults:
    `visible: true`, `x: 1656`, `y: 168`, `w: 240`, `h: 56`, `z: 11`. This puts it in the top
    right corner, under the race update box, which ends at `y` 144. Its right edge aligns with
    the right edge of the race update box. It overlaps no other default widget, hidden ones
    included. Its handle label (rule 65) sits above it, at `y` 144 to 168, so the label overlaps
    no widget either. A profile saved before the widget existed has no `replay` entry. That
    profile gets these defaults, and `configVersion` stays `"1"`.

71. **The editor's `replay` row** is part of the control surface of rule 14. The row shows the
    widget's title and summary (rule 17). The summary says that the badge shows only while the
    producer says that a replay is on screen, and that it draws nothing at other times (rule 21).
    The row gives geometry, visibility, plate opacity (rule 23) and text size (rule 40). It gives
    no trigger, dwell or hide-when-idle control. In the editor preview, the badge always
    shows, whatever the `mode` of the preview sample. So the broadcaster can see the badge while
    they place it.

### Tower lap-time flash toggle

38. **`towerMetrics.lapFlash`** (default `true`) turns the tower's lap-time flash
    (`widgets.md` rules 40–42) on or off. Normalization keeps a boolean and replaces anything else
    with the default, like the other `towerMetrics` toggles. The editor offers it in the tower's
    "tower metrics shown" group beside the other toggles, labelled **lap flash** (not the raw key),
    with its own help copy (rules 16, 19). On
    the standalone `/tower` route `?metrics=` matches toggle names case-insensitively, so
    `?metrics=interval,lapflash` turns it on and a `?metrics=` list that names a known toggle but
    omits it turns it off (an invalid list is ignored; rule 49);
    with no `?metrics=` the loaded profile's `lapFlash` applies (default on; rule 49).
49. **The standalone `/tower` route takes its metrics from the loaded profile, and `?metrics=`
    overrides them as a whole.** With no `?metrics=` the route turns on exactly the toggles the
    profile's tower `towerMetrics` turns on (`interval`, `pit`, `tire`, `fuel`, `lapFlash`); `/all`
    does the same for the same profile (the tower route reads the profile once, when it loads).
    With no profile that is the default (`interval` and `lapFlash` on, `pit`, `tire`, `fuel`
    off); a `?profile=` that fails to load counts as no profile. A `?metrics=` that names at
    least one known toggle is the complete list: each of the five toggles is on if and only if
    the list names it, and the profile's `towerMetrics` contributes nothing, so a profile toggle
    the list omits is off and one the list names is on whatever the profile says. A `?metrics=`
    that is empty, blank, or names no known toggle (`?metrics=bogus`, `?metrics=,`) is ignored
    and the route behaves as if it were absent. Unknown names in a list that also names a known
    toggle are ignored. `/all` has no `?metrics=` knob.

### Per-widget text size

39. **`textScale`** is the text size of one widget, in percent. It is a whole number from 100 to
    200, in steps of 5. The default is 100. Normalization changes the stored value as follows:
    - A valid number as rule 6 says goes to the nearest step of 5. This includes a string that
      rule 6 converts to a valid number. A
      value halfway between two steps goes to the higher step. Then a value less than 100
      becomes 100, and a value more than 200 becomes 200. For example, `'137'` becomes 135,
      `137.5` becomes 140, `40` becomes 100 and `250` becomes 200.
    - The three older text sizes become numbers: `normal` becomes 100, `large` becomes 115 and
      `larger` becomes 130.
    - Any other value becomes 100. This includes `true`, `null`, an object and a string that is
      not a number.
39a. **`/all` makes the text and the rows of one widget bigger.** In this rule, the scale is
    `textScale` ÷ 100. The row factor is the scale ÷ 1.3, but it is never less than 1. In `/all`,
    the slot of a widget with a `textScale` other than 100 gets new values for two sets of tokens:
    - Each type-size token (`--bc-size-*`, `app/src/design/tokens/typography.css`) is its base
      value × the scale.
    - Each row-height token (`--bc-row-standard`, `--bc-row-compact`, `--bc-row-grouped`,
      `--bc-group-header` and `--bc-widget-header`, `app/src/design/tokens/spacing.css`) is its
      base value × the row factor.

    Each value is rounded to 2 decimal places. For example, at 200 `--bc-size-name` is `44px` and
    `--bc-row-standard` is `67.69px`. At 130 and less, the rows keep their base height. Above 130,
    the rows get taller with the text. At 130 and less, the slot gets no row-height token values.
    No other token changes: the spacing, the plate and the
    geometry of the widget stay the same. The tokens of the other widgets do not change. At 100,
    the slot gets no token values, so the widget is the same as in a profile without
    `textScale`. As for `plateAlpha`, only `/all` uses `textScale`. Standalone routes show the
    widget at 100.
39b. **Text stays in its widget at all sizes.** Give a widget the geometry that rule 41 makes
    from its 100 geometry. Then, at each value from 100 to 200, no text of the widget is cut off
    by its row or its slot. Text that is cut off at 100 is the only exception. Decision record:
    `docs/decisions/0043-text-size-slider.md`.
40. **The editor shows `textScale` in the widget row** (rule 14) as a slider from 100 to 200, in
    steps of 5. Next to the slider, the editor shows the value as a percent, for example `130%`.
    These text-rendering widgets have the slider: `tower`, `battle`, `driver`, `qualifying`,
    `racecontrol`, `onboard`, `updates`, `info`, `weather` and `replay`. `logos` shows no text and
    has no slider. The slider has help copy (rule 16), and the coverage tests require it (rule
    19). The help copy says these things:
    - The range is from 100% to 200%.
    - A bigger text size makes the widget wider.
    - Above 130%, a bigger text size also makes the widget taller.
    - The widget can move to stay on the canvas.

    As for `plateAlpha` (rule 24), the editor does not change a stored value when it does not show
    the control. While the broadcaster moves the slider, the editor applies each value at once
    (rule 44a), and each value is one rule 41 change.
41. **A change of text size in the editor resizes the widget from its 100 geometry.** When a
    widget changes from 100 to a different value, the editor records its `x`, `y`, `w` and `h` on
    the widget as `textScaleOrigin: { x, y, w, h }`. At a value other than 100, the editor sets
    the geometry from that origin:
    - `x` and `y` are the `x` and `y` of the origin.
    - `w` is the `w` of the origin × the scale (rule 39a), rounded to a whole pixel.
    - `h` is the `h` of the origin × the row factor (rule 39a), rounded to a whole pixel.

    A widget can be at a value other than 100 with no origin, for example after a hand edit of
    the profile. Then the editor first makes an origin from the stored geometry: `x`, `y`, `w` ÷
    the scale and `h` ÷ the row factor, rounded.
    The editor always calculates from the origin, and never from the previous value. Thus
    rounding errors do not add up. Then the usual keep-on-canvas clamp of the editor applies. It
    can move `x` or `y`, and it can make `w` or `h` the size of the canvas. For example, the
    default tower is 400 × 900 at `y` 24 on a 1920 × 1080 canvas. It is 460 × 900 at 115 and
    520 × 900 at 130. At 200 the calculation gives 800 × 1385. The clamp then makes `h` 1080 and
    moves `y` to 0. A return to
    100 puts back the `x`, `y`, `w` and `h` of the origin exactly, and removes `textScaleOrigin`.
    The clamp at the other size has no effect on this. The clamp changes the restored geometry
    only when the canvas became smaller after the editor recorded the origin.
41a. **A geometry edit at a size other than 100 moves the origin.** While a widget is not at 100,
    the broadcaster can change its geometry by a drag or by typing. Each change moves the origin
    as follows:
    - A new `x` sets the `x` of the origin to the new `x`.
    - A new `y` sets the `y` of the origin to the new `y`.
    - A new `w` sets the `w` of the origin to the new `w` ÷ the scale, rounded.
    - A new `h` sets the `h` of the origin to the new `h` ÷ the row factor, rounded.

    The new value is the value that the editor stores after the keep-on-canvas clamp. A part of
    the origin moves only when the broadcaster changes that part and the stored value changes.
    When the clamp keeps the stored value the same, that part of the origin does not move. For example, a
    vertical drag does not move the `x` of the origin. A drag of zero pixels moves no part. A
    change of height only does not move the `w` of the origin. When the keep-on-canvas clamp
    moves `x` because of a new `w`, the `x` of the origin does not move. When the clamp moves `y`
    because of a new `h`, the `y` of the origin does not move.
41b. **The origin is data for the editor only.** The profile keeps `textScaleOrigin` when the
    broadcaster saves it, so the return to 100 is exact after a reload. Normalization keeps the
    origin only on a widget from the list in rule 40 with a `textScale` other than 100. It never
    keeps it on `logos` or on a widget key that it does not know. It keeps `x`, `y`, `w` and `h`,
    and no other part. Each part is valid when it is a valid number as rule 6 says. Normalization
    stores each part as a number, with the same conversion as the geometry of a widget. An origin
    without `y` or `h` gets the `y` or `h` of the widget. For example, `{ x: '1500', w: ' 380 ' }`
    on a widget with `y` 40 and `h` 600 becomes `{ x: 1500, y: 40, w: 380, h: 600 }`. When a part
    is not valid, normalization removes the full origin. A missing `y` or `h` is not a part that
    is not valid. A `y` or `h` with the value `null` is not missing, and it is not valid. The renderer never reads the origin. A widget shows at its stored `x`, `y`, `w`
    and `h`, at all values of `textScale`. Decision records:
    `docs/decisions/0015-per-widget-text-size.md` and `docs/decisions/0043-text-size-slider.md`.
41c. **A preview drag or resize is one edit, from its start to the current pointer position.**
    Rule 41a compares the geometry at each pointer step with the geometry when the pointer went
    down. It never compares with the previous step. It starts from the origin that the widget had
    when the pointer went down. Thus a drag that goes back to its start ends with the origin that
    it had at the start. This is also true for a resize that goes back to its start size. After
    such a drag, a return to 100 puts the widget where it was before the drag. A drag that ends at
    a different position is one rule 41a edit, from the start of the drag to its end. The path of
    the pointer between these two points has no effect. A release of the pointer ends the edit.
    The next drag compares with the position where that drag ended.
41d. **A drag ends on release, on cancel, when no button is held, when the window loses focus,
    on a change of text size, and when the config is replaced.** A preview drag or resize starts
    when the pointer goes down on a handle. It stays live until the first of these events:
    - The broadcaster releases the pointer (`pointerup`).
    - The browser cancels the pointer (`pointercancel`). For example, the browser can take a touch
      or pen gesture. A cancel ends the drag as a release does. The widget keeps the geometry and
      the origin of the last pointer step.
    - The pointer of the drag moves with no button held. For example, the release or the cancel
      can occur outside the window and not arrive. This ends the drag as a cancel does. The widget
      keeps the geometry and the origin of the last pointer step. The move without a button
      changes no geometry.
    - The window loses focus (`blur`). This ends the drag as a cancel does. This is also true when
      the pointer is still held, for example after alt-tab or a notification from the operating
      system. The held pointer then changes nothing until the broadcaster presses it again.
    - The broadcaster changes the text size (rule 41) of a widget. This can be the dragged widget
      or a different widget.
    - The editor replaces its full config, as a profile load does when the loaded profile
      arrives. This is true when the drag started before the load request and when it started
      during the load. A load that fails or finds no profile replaces nothing, and the drag stays
      live.

    After a drag ends, a pointer movement changes nothing. A new drag (rule 41c) starts only when
    the pointer goes down on a handle again. It starts from the widget as it is then. Thus a
    change of text size or a profile load keeps the geometry and the `textScaleOrigin` that it
    made. No later pointer step writes the geometry or the origin of the drag start over them. All
    other edits do not end a live drag. The drag is one rule 41c edit from its start. Thus the
    next pointer step sets the dragged parts from the drag start. For a move, these parts are `x`
    and `y`. For a resize, they are `w` and `h`. When the broadcaster types a value in one of
    these parts while the pointer is held, the next pointer step replaces it.
41e. **A drag follows the one pointer that started it.** A preview drag or resize belongs to the
    pointer (by `pointerId`) whose press on a handle started it. Only that pointer's movement
    places the widget, and a release or cancel ends the drag (rule 41d) only when it is that
    pointer's: another pointer's `pointermove` changes nothing, and another pointer's `pointerup`
    or `pointercancel` leaves the drag live. While a drag is live, a press on any handle — the same
    widget's or another's, move or resize, by any pointer — is ignored: it starts no drag and
    changes nothing about the live one, which keeps placing its widget from where it began (rule
    41c). Once the drag has ended, a pointer that was already down when it ended drives nothing;
    only a fresh press on a handle starts the next drag.

    Preview dragging is built for a mouse. A touch on a handle — or a pen, on a browser that
    scrolls or zooms with one — starts a drag like any other pointer, and its steps place the
    widget until the browser takes the gesture for scrolling or zooming and cancels the pointer.
    That ends the drag as rule 41d says: the widget keeps the geometry of the last pointer step
    before the cancel, and later movement changes nothing. So dragging or resizing the preview by
    touch does not work; by touch, a widget's geometry is edited through its typed `x`, `y`, `w`
    and `h` fields (rule 44).

### Typed number fields in the editor

44. **A typed number applies when it is committed, not on each keystroke.** The editor's typed
    number fields are: each widget's `x`, `y`, `w`, `h` and `z`; the battle row's exit grace secs
    (`idleGraceSeconds`); a lower-third row's, the `updates` row's and the `info` row's dwell secs (`dwellSeconds`); the tower row's seconds
    per page and pin top N (`cycle.perPageSeconds`, `cycle.pinTop`); the canvas width and height;
    and the logo rotation's per-slot seconds (`logoRotation.perSlotSeconds`). A value typed into one
    of them is committed in two ways, and is applied then, once. **Enter** commits on its own
    keydown, whatever the browser does with `change` for it; Shift+Enter (or Enter with any other
    modifier) commits the same way, and an Enter that ends an IME composition belongs to the
    composition and commits nothing. **Focus leaving the field** (the field's `change` event)
    commits whatever the field holds. A field commits a value once: a `change` or blur that follows
    an Enter, with no keystroke in between, finds the value already committed and writes nothing
    further, so Enter then leaving the field is one edit (rule 44c). Before the commit the keystrokes change nothing: the config, the live
    preview, and what Save or Export writes all keep the last committed value, and the field shows
    exactly the text being typed — the editor never rewrites it mid-entry. Clicking Save or Export
    moves focus off the field, so a value still being typed is committed before it is saved. Typing
    `1900` into `w` and backspacing to `190` before committing applies `w = 190`, and the
    keep-on-canvas clamp never sees `1900`, so `x` does not move.
44a. **Steps and sliders apply at once.** A step with the spinner buttons of a number field is a
    commit. A step with the Up or Down arrow key is also a commit. Each step applies when the
    broadcaster makes it. This is true in all browsers that the editor runs in, also when a
    browser does not send `change` for a step with a key. Typing after a step is usual typing
    again. The plate-opacity slider (rule 23) and the text-size slider (rule 40) are not typed
    fields. Each slider applies its value continuously while it moves. `maxRows` is a text field.
    It applies on commit, and it has its own rule for a blank value (rule 12). These inputs are
    not number fields, and rule 44 does not apply to them:
    - the profile name,
    - the producer URL,
    - the class-color fields,
    - the info lines. An info line commits as rule 53 says.
44b. **A commit is clamped or refused, never reset to a default, and the field then shows what is
    stored.** A committed number that the knob's normalization would **clamp** is stored clamped:
    the keep-on-canvas clamp for `x`/`y`/`w`/`h` (at least 16 px, inside the canvas), `[0, 30]` for
    exit grace (rule 36), the 320 px minimum for a canvas edge (rule 9), and a non-whole `pinTop`
    rounded down to a whole number (rule 12). A committed number that normalization would
    **replace with the default** — a lower-third dwell or a seconds per page not above `0`, an
    `updates` or `info` dwell outside `[2, 60]` (rules 50, 52), a `pinTop` below `0` — is refused like a blank: the stored value is kept. `z` and per-slot seconds keep the
    number as entered. After every commit the field shows the value now stored, so an out-of-range
    entry visibly becomes its clamped value or reverts to the kept one. Committing a **blank**
    field — cleared, or holding text the browser cannot read as a number, which a number input
    reports as blank — writes nothing: the stored value is kept (never `0`, never reset to a
    default) and the field shows it again. **Escape** discards the
    uncommitted text: the field shows the stored value again, nothing is written, and leaving the
    field afterwards commits nothing.
44c. **A commit is one rule 41a edit.** At a text size other than 100, a typed `x`, `y`, `w` or
    `h` moves `textScaleOrigin` only when the broadcaster commits it. Rule 41a then compares the
    committed value with the value stored before the commit. A keystroke that is not committed
    never moves the origin or the stored geometry. A blank field or a field that the broadcaster
    cancels with Escape moves nothing. An Enter and then a `change` or a blur is one commit, and
    thus one rule 41a edit. Rule 44b applies to all commits. An Enter on a blank or refused value
    keeps the stored value, as a blur does.

### Driver name style

42. **`theme.nameStyle`** (default `short`) is one overlay-wide setting, not a per-widget knob,
    that selects how every widget shows driver names (`widgets.md` rules 111–116): `short`
    (`E.JAC`, rule 47's short form) or `full` (`E. Jacobs`, rule 48's full form). Normalization
    keeps exactly the string `short` or `full`. Anything else in `theme.nameStyle` (absent, null,
    another case such as `Full`, a padded string such as `' full '`, any other string, or a value
    of another type) is replaced by the profile's `widgets.tower.nameStyle` when that is exactly
    `short` or `full`, and otherwise by `short`. So a profile saved when the style was a tower
    setting keeps its tower's style, now for every widget, and a valid `theme.nameStyle` wins
    over the tower's. It is not normalized onto widgets: a normalized widget carries no
    `nameStyle` key, so a profile saved from the editor stores the style once, in `theme`.
    Normalizing it never changes `theme.classColors` (rule 32), `theme.classTags` (rule 47) or
    `theme.preset` (rule 58). A profile with no `theme`, a `theme` that is not an object, or no
    valid value in either place renders `short`. `/all` reads it, and so does every standalone
    route that loads a profile and shows a name: `/tower`, `/battle`, `/driver`, `/qualifying`,
    `/updates`, `/grid` and `/results`. The standalone `/onboard` route loads no profile and
    renders `short`. There is no URL knob for it. A profile without it renders at its saved
    geometry, and `configVersion` stays `"1"` (rule 2). Decision records:
    `docs/decisions/0018-tower-driver-name-style.md`,
    `docs/decisions/0038-profile-wide-driver-name-style.md`.
43. **The editor shows the name style once for the full overlay**, as part of the controls of
    rule 14. The control is a select with the label **driver names** (`data-testid="name-style"`).
    It is not in a widget row, and no widget row has a name-style control. The select has two
    options, `short` and `full`, in that order. It shows the current value. When the broadcaster
    selects an option, the editor writes that value to `theme.nameStyle`. The live preview then
    shows all widgets with it, and Save writes it into the profile. The name style changes no
    geometry and no other setting. This includes `theme.classColors`, `theme.classTags` and
    `theme.preset`. A change of text size (rule 41) changes the geometry, but a change of name
    style does not change `x`, `w` or a different field.

    As rule 16 says, the select has help copy behind an ⓘ (`data-testid="help-name-style"`). The
    help copy says these things:
    - The setting applies to the driver names in all widgets.
    - `short` shows a code, for example `E.JAC`, and the widgets keep their set size.
    - `full` shows the initial and the last name, for example `E. Jacobs`. It never cuts a name
      short.
    - With `full`, a widget becomes wider than its set width to show a long name. It can go past
      its box, over the widgets near it, and past the edge of the canvas or the Browser Source.
      Without this note, such growth can look like a bug (rule 21).

    As rule 19 says, the coverage tests require this help copy. With each style, the drag and
    resize boxes of the preview show the stored `x` and `w` of each widget. A widget can be wider
    than its `w` (`widgets.md` rules 48 and 114–116). Then it shows past its box. A drag or a
    resize changes only `x` and `w`.

### Class color overrides

32. **`theme.classColors`** (default `{}`) maps a class-name key — normalized the same way
    `classMeta.js` normalizes `vehicle_class` (trim, lowercase) — to a 6-digit hex color
    (`#rrggbb`; case-insensitive on input, no shorthand 3-digit form, no alpha channel).
    Normalization drops any entry whose key is blank after trimming or whose value is not a
    well-formed 6-digit hex string; a dropped entry is not replaced or coerced — the class it named
    simply has no override, exactly as if the entry had never been added. Also drops any
    prototype-polluting key (`__proto__`, `constructor`, `prototype`), the same defense already
    applied to `widgets` keys (rule 6's normalization). The map is unbounded and freeform — nothing
    constrains its keys to a fixed or curated set of class names. `widgets.md` rule 32 specifies how
    a resolved entry applies to rendering.

33. **The `/config` editor exposes a Class Colors section** — rule 14's control surface, keyed by
    class name rather than by widget. A broadcaster adds a row (a class-name field plus a color
    picker) for any class string, edits or removes an existing row, and sees the change reflected in
    the live preview as soon as the picker reports a color — it is not a typed number field, so
    rule 44's commit-on-Enter-or-blur does not apply to it. There is no pre-seeded or
    fixed list of rows: every row is one the broadcaster has explicitly added, and an empty map
    renders no rows. Removing a row's override returns that class to rule 31's default. Per rule 16
    the section carries its own summary and the color-picker control carries a `configHelp.js` entry
    and an ⓘ (rules 17-19).

### Class tags

47. **`theme.classTags`** (default `auto`) is one overlay-wide setting, not a per-widget knob,
    that decides with the producer's `session.multiclass` whether class tags show
    (`widgets.md` rules 60–64): `auto` follows the producer, `show` always shows them, `hide`
    always hides them, with any producer, including one that never sends `multiclass`.
    Normalization keeps exactly the string `auto`, `show`, or `hide` and replaces anything else
    with `auto`: absent, null, another case such as `Hide`, a padded string such as `' hide '`,
    any other string, or a value of another type (`false` is not `hide`). A profile with no
    `theme`, or a `theme` without the key, renders `auto`, and normalizing never changes
    `theme.classColors` (rule 32). It is not normalized onto widgets. `/all` reads it, and so
    does every standalone route that loads a profile: `/tower`, `/battle`, `/driver`,
    `/qualifying`, `/grid`, and `/results`. The standalone `/onboard` route loads no profile
    and renders `auto`. There is no URL knob for it, and `configVersion` stays `"1"` (rule 2).
    Decision record: `docs/decisions/0022-single-class-tags.md`.
48. **The editor exposes it once for the whole overlay**, as part of rule 14's control surface:
    a select labelled **class tags** (`data-testid="class-tags"`), in no widget row, with exactly
    three options, `auto`, `show`, and `hide`, in that order, showing the current value.
    Choosing an option writes that value to `theme.classTags`, the live preview re-renders with
    it, and Save writes it into the profile. It changes no geometry and no other setting,
    `theme.classColors` included. Per rule 16 it carries help copy behind an ⓘ
    (`data-testid="help-class-tags"`), which says plainly that `auto` follows the producer: it
    hides the tags when the producer reports a single-class session and shows them when the
    producer does not say. It says that `show` and `hide` override the producer, and that the
    editor preview's sample feed does not say, so at `auto` the preview shows the tags (rule
    21: a preview that keeps its tags at `auto` would otherwise look like a broken setting).

### Theme preset

58. **`theme.preset`** (default `modern`) is one overlay-wide setting, not a per-widget knob,
    that picks the overlay's look: `modern` (the look described by the design tokens),
    `vintage70` (1970s US network television) or `vintage80` (1980s F1 timing page).
    Normalization keeps exactly the string `modern`, `vintage70` or `vintage80` and replaces
    anything else with `modern`: absent, null, another case such as `Vintage70`, a padded string
    such as `' vintage80 '`, any other string such as `vintage` or `retro`, or a value of another
    type. A profile with no `theme`, a `theme` that is not an object, or a `theme` without the key
    renders `modern`. Normalizing `theme.preset` never changes `theme.classColors` (rule 32) or
    `theme.classTags` (rule 47), and it is not normalized onto widgets. `configVersion` stays
    `"1"` (rule 2). Decision record: `docs/decisions/0026-theme-presets.md`.
59. **Resolution and the root attribute.** A render page resolves the theme in this order: the
    `?theme=` URL parameter, then the profile's `theme.preset`, then `modern`.
    - The page reads a `?theme=` value with the whitespace at the two ends removed, and with no
      difference between upper and lower case. So `?theme=Vintage80` is `vintage80`. When the
      value is not one of the three names, the page ignores it, and the profile or the default
      decides.
    - The page writes the resolved preset to
      `<html data-theme="modern"|"vintage70"|"vintage80">`. The attribute is always present on a
      render page, `modern` included.
    - Every render page writes the attribute: `/all`, and the standalone `/tower`, `/battle`,
      `/driver`, `/qualifying`, `/grid`, `/results`, `/event`, `/countdown`, `/schedule`,
      `/intro`, `/logos`, `/updates`, `/info`,
      `/weather`, `/racecontrol` and `/replay`. Each page uses the URL and its profile on the first load, and
      again on each live reload (rule 22). A changed preset applies at once, with no transition.
    - A preset from the profile applies when the profile has loaded. Until then, a page without
      `?theme=` shows the `modern` look, as `data-motion` waits for the profile (rule 10).
    - `/onboard` loads no profile, so it renders the `?theme=` value or `modern`.
    - The `/config` editor is not a render page. Its document root never has `vintage70` or
      `vintage80`, whatever the profile or a `?theme=` parameter says. Rule 62 covers its
      preview.
60. **A preset changes the look only.** Under every preset each widget shows the same content
    (rows, fields, text, values, order) at the same times (triggers, dwell, cycling, hide-when-idle,
    exit grace) at the same geometry (position, size, row heights, widget dimensions) as under
    `modern`; switching preset on a live page changes none of these, with two exceptions, both
    because a preset changes the typeface. First, a `full`-name-style tower's fit width
    (`widgets.md` rule 48) is measured in the row-name font, which is the preset's typeface, so a
    full-name tower may be a different width under each preset, and switching preset is a reset
    of the fit width under rule 48 (the tower measures again in the new preset). Second, a box
    sized to its own text (for example the on-board HUD plate, the Race Control strip, the
    weather box, or a chip or tag that hugs its label) paints at the size its text takes in the
    preset's typeface and font style, up to its slot's width, past which its text is cut as it
    is under `modern`. Two kinds of text are the exception and are never cut: the info panel's
    header, which widens the panel past its slot to hold it (`widgets.md` rule 78a), and a
    driver's name, which widens its widget past its slot to hold it, together with the room the
    reference short form takes (`widgets.md` rules 112–116). So a panel holding a long header,
    or a widget holding a name or reserving short-form room, may take a different width and
    place under each preset. The text's font size,
    weight, letter spacing and case are the same as under `modern`, and so are the box's widget
    slot, its alignment in the slot (centred or anchored to an edge) and every set length (row
    heights, fixed widths, paddings, gaps, bar and rule thicknesses), so the box grows or
    shrinks only by its typeface and font style. Inside
    a box of set width (a tower row), the box keeps its set width while each text-sized cell
    takes the size its text needs; how much of the row shows is the widget's own overflow rule. A preset changes paint only:
    colours, typefaces, font style, text shadow or outline, and plate colour and treatment. Class
    colours (rule 32, `widgets.md` rule 32) and the colours that carry meaning (battle intensity,
    lap-time flash, position change, live) are the same in every preset. Transitions are the same
    in every preset unless a widget's own `widgets.md` rule gives a preset a different transition,
    and `data-motion` (rule 10) applies under every preset: reduced motion is reduced in each. Under
    `vintage70` and `vintage80` every widget renders at least the preset's base look, carried by the
    shared design tokens: the preset's palette and typefaces, its text shadow or outline on all
    text that does not set its own shadow, and square, unblurred plates. Text that sets its own
    glow (the on-camera name in the battle box and both lower-thirds) keeps that glow until its
    widget's own rule gives it the preset's treatment. The base-look values are listed in the decision record.
61. **Every typeface a preset uses is bundled.** The faces `modern` (Saira Condensed, Saira,
    JetBrains Mono), `vintage70` (Barlow, Barlow Condensed) and `vintage80` (VT323, Oswald) name
    are served by battlecast itself, from the same origin as the overlay, so an OBS machine with
    no internet connection renders each preset's own typeface, not a fallback. No page battlecast
    serves, the `/config` editor included, loads a typeface or a font stylesheet from another
    origin. Each bundled family ships with its licence file beside its font files, in the source
    tree and in the built app. The `modern` faces render Latin, Latin Extended and Vietnamese
    text in all three families, and Greek and Cyrillic (Cyrillic Extended included) in JetBrains
    Mono. A `modern` overlay does not download the vintage faces. Decision record:
    `docs/decisions/0028-self-hosted-modern-fonts.md`.
62. **The editor exposes it once for the whole overlay**, as part of rule 14's control surface: a
    select labelled **theme** (`data-testid="theme-preset"`), in no widget row, with exactly three
    options in this order, shown to the broadcaster as **Modern**, **Vintage 70s** and **Vintage
    80s** (values `modern`, `vintage70`, `vintage80`), showing the current value. Choosing an
    option writes that value to `theme.preset`, the live preview re-renders in that preset (the
    preview stage, `data-testid="preview-stage"`, carries `data-theme` set to the chosen value), and
    Save writes it into the profile. It changes no geometry and no other setting, `theme.classColors`
    and `theme.classTags` included. The editor's own panel stays in the `modern` look whatever is
    chosen; only the preview changes. Per rule 16 it carries help copy behind an ⓘ
    (`data-testid="help-theme-preset"`) saying what each look is, that it changes how the overlay
    looks and not what it shows, and that a `?theme=` parameter overrides it per Browser Source; per
    rule 21 it says that the editor panel itself stays in the modern look and that class colours
    are the same in every look (either would otherwise read as a setting that did not take).
63. **The preview renders every widget in the chosen preset.** Under every preset, each widget
    the `/config` preview draws (every key in `widgets`, while it is visible) takes the look its
    render page takes under that preset: the base look (rule 60) and the widget's own `widgets.md`
    preset rules, with the same content, timing and geometry. A widget takes the preset from the
    nearest ancestor carrying `data-theme`; in the preview that ancestor is the preview stage,
    no element between the stage and a widget carries `data-theme`, and no widget's preset
    styling or preset-dependent behaviour reads the document root's attribute alone (which in the
    editor never names a vintage preset, rule 59). Choosing a preset re-renders the preview in it
    at once, with no transition, and does in the preview whatever switching preset on a live
    render page does (rule 60: a `full`-name tower measures its fit width again). The preview adds
    no preset styling of its own: how a widget's text reads under a preset is that widget's rule.
64. **The drag handles are editor chrome and keep the editor's look.** The preview's handles sit
    inside the themed stage but take nothing from the preset: under every preset each handle's
    dashed outline and tint, its resize corner, and its key label (the widget key, `tower`,
    `battle` and so on, shown in capitals) render exactly as under `modern`. The key label keeps
    the editor's typeface, upright, with no text shadow or outline, in its own dark-on-teal
    colours, so it reads the same over every look and is never taken for overlay graphics.
65. **A handle's key label sits outside its widget, above the top-left corner.** The key label
    (rule 64) never covers its own widget's content, except at the canvas top edge. The label is
    one line, exactly 24 canvas px tall with its text at 22 canvas px, and as wide as its text plus
    its side padding. The widget box is the rectangle the widget's stored `x`, `y`, `w`, `h`
    describe, which is the handle's outer edge, dashed outline included. Where the label sits
    depends on the stored `y` alone:
    - **Above**, when `y` is 24 or more. The label's bottom edge lies on the box's top edge, with
      no gap, and its left edge lies on the box's left edge. It covers no part of the box, the
      outline included.
    - **Inside**, when `y` is less than 24. This is "at the top edge of the canvas": there are not
      24 canvas px above the box for the label to fit in without being cut off by the canvas edge.
      The label's top-left corner then lies on the box's top-left corner, and the label covers a
      24 px strip at the top-left of its own widget.

    The placement follows `y` at every moment, mid-drag included. A pointer step that moves the
    widget from `y` 24 to 23 moves the label inside at that step, and a step back to 24 moves it
    above again. Nothing else changes the placement: not `x`, `w`, `h`, `z`, the text-size
    preset, the theme preset, or the preview's size. A label wider than its widget runs past the
    box's right edge, and a label whose box ends at the canvas's right edge is cut off there.

    The 24 px and 22 px are canvas pixels. The label is drawn inside the scaled preview canvas,
    so it scales with the preview exactly as the widgets do (at the preview's 0.6 cap it is
    14.4 screen px tall). In the default layout every visible widget's `y` is 24 or more, so
    every default label sits above.

    An above label lies over whatever is in the 24 px strip above its box, which can be part of a
    neighbouring widget. In the default layout there are exactly three such overlaps:
    `weather`'s label lies over the bottom of `racecontrol`, `qualifying`'s over `tower`, and
    `driver`'s over the bottom of `qualifying` and over `tower`. The labels paint in one label
    layer above every handle and every widget, so no handle's tint, outline or resize corner
    ever paints over a label. Within that layer, where two labels overlap, the one whose widget
    has the higher `z` paints on top.
66. **The key label moves its own widget, with one look in every state.** Wherever the label
    sits, a press on it starts a move drag of its own widget, exactly as a press on the handle's
    box does (rules 41c–41e). Because the label layer is above every handle (rule 65), this holds
    over the whole label, even where the label lies over another widget's handle: a press there
    moves the label's widget, never the one beneath. The label is never a resize target and never
    passes a press through to what lies under it. Hovering, pressing or dragging a handle or its
    label changes nothing about the label's colours, size, opacity or text. During a drag, the
    label moves with its widget and changes placement only as rule 65 says. The editor has no
    selected-handle state, and the label has none.

### Editor help content

16. **Every control the editor renders MUST be explained in the UI itself.** A broadcaster reaches
    `/config` from a downloaded binary with no repo, no README and no prior context; a knob whose
    only documentation is a spec file or a commit message is undocumented. Help copy is written for
    that reader — no protocol or codebase identifiers (`slot_id`, `interval_ahead`, `notable`), no
    issue numbers, no spec rule references.

17. **Two levels, chosen by what the reader is asking.**
    - *What is this widget?* — each widget carries a human **title** and a one-paragraph **summary**
      of what it puts on screen, rendered **always visible** in its editor row. This is the question
      a new broadcaster has before any individual knob, so it must not be hidden behind an
      interaction.
    - *What does this control change?* — each control carries help behind an **ⓘ** affordance,
      revealed on demand. Hidden by default because the panel is dense; discoverable because the ⓘ
      is visible even when the text is not (a native `title=` tooltip is not sufficient — it signals
      nothing until hover).

18. **Help content is data, not markup.** All copy lives in one module (`app/src/lib/configHelp.js`)
    keyed by widget and by logical field name, and the editor renders from it. This keeps the copy
    reviewable in one place and makes coverage testable.

19. **Coverage cannot drift.** Tests assert that the help maps exactly match the config surface the
    editor iterates (`WIDGET_KEYS`, `TOWER_METRIC_FIELDS`, `DRIVER_INFO_FIELDS`) with no missing and
    no orphan entries, and that every rendered widget control resolves to an ⓘ. Adding a knob without
    help is therefore a **failing test**, not a silent omission.

20. **Asking for help never changes a setting.** Help affordances sit inside `<label>` elements, so
    the ⓘ MUST cancel its click rather than let the label activate the control beside it — asking
    what "Reduced motion" does must not switch reduced motion on. The popover dismisses on `Escape`
    and on a click outside, and anchors itself inside the viewport rather than overflowing the panel.

21. **Behaviors that look like faults MUST be explained** where the broadcaster meets them.
    Without the explanation, each one looks like a broken overlay, not a deliberate rule. The
    behaviors are:
    - The tower hides pit, tire wear and fuel in qualifying and practice (`widgets.md` rule 8).
    - The lower-thirds hide themselves between camera cuts (rules 13-19).
    - A tower in `full` name style grows wider than its set width. The edge of the canvas or the
      Browser Source can then cut it (rule 43, `widgets.md` rule 48).
    - The info panel draws nothing while it has no event and no lines to show (rule 53,
      `widgets.md` rule 78).
    - The weather box draws nothing while the producer sends no weather (rule 56, `widgets.md`
      rule 85).
    - The replay badge draws nothing outside a replay (rule 71, `widgets.md` rule 118).

### Unsaved changes and the open profile

A render page shows only a saved profile (rule 4). These rules make the editor show what is not
saved yet. They also make the editor open the profile that the broadcaster works on.

67. **The editor marks unsaved changes.** The saved state is a record of a config and a profile
    name. The editor sets the saved state at these times:
    1. when the editor opens: the default layout under the profile name that rule 69 selects,
    2. when a save to the companion server succeeds: the saved config and name,
    3. when a profile load succeeds: the loaded profile.

    A save or a load that fails does not change the saved state. Export JSON does not change it.
    When the editor deletes the profile that has its current name, the editor clears the saved
    state. When the config and the profile name are the same as the saved state, the editor shows
    `No unsaved changes` next to Save. In all other cases, including no saved state, it shows
    `Unsaved changes`. An edit that the broadcaster changes back to the saved value gives
    `No unsaved changes` again.

76. **Save stays in view.** The editor has a bar at the top of its page. The bar contains the
    profile name, Save, the marker from rule 67 and the companion-server status line (rule 29).
    The bar stays at the top of the window while the broadcaster scrolls the page. The controls
    and their help popovers go behind the bar. The bar does not cover the preview. The bar has the
    same height with and without the note below.

    The profile name in the bar is text. It is the same as the name field in the Profile section,
    and it changes when the broadcaster types in that field. The editor has only one Save.

    While the marker is `Unsaved changes`, the bar also shows the note
    `OBS does not show these changes yet.` While the marker is `No unsaved changes`, the bar does
    not show the note.

78. **The bar shows a cut status text in full.** The status line in the bar shows its text on one
    row. When the text does not fit, the status line cuts it. Then the editor shows the full text
    in a box. The box floats over the page. The box does not change the height of the bar and does
    not move the page. The box is not a live region.

    The keyboard can move the focus to the status line. The status line is not a control
    (rule 29). A mouse pointer over the status line opens the box. The box closes when the mouse
    pointer leaves. Focus on the status line opens the box. The box closes when the focus leaves.
    A click with a mouse does not close the box.

    A tap on the status line opens the box. A second tap closes the box, also while the status
    line has the focus. A tap outside the status line closes the box. The Escape key closes the
    box. After Escape, the box stays closed until the mouse pointer or the focus moves off the
    status line and returns. A tap opens the box again. When the status line does not cut its text, the box does not show.

79. **The bar shows an empty profile name.** When the profile name is empty, the bar shows the
    muted text `(no name)` in place of the name. A name of only spaces is empty. While the name is
    empty, Save is disabled. While the name is empty, the bar also shows the hint
    `Type a profile name to save.` The hint does not change the height of the bar. When the
    broadcaster types a name, the editor removes the placeholder and the hint. Save is then
    enabled when the companion server is available.

68. **The editor asks before it goes away with unsaved changes.** While the editor shows
    `Unsaved changes`, it tells the browser to ask the broadcaster before the browser closes,
    reloads, or leaves the editor. The browser shows its own prompt. While the editor shows
    `No unsaved changes`, the browser does not ask. A profile load from the Load list does not ask.
    The load replaces the unsaved changes.

69. **The editor opens the last profile.** When the editor opens, it selects a profile name in
    this order:
    1. the `profile` parameter of the editor URL (`/config?profile=race`),
    2. the stored name: the name of the last successful save or load in the editor in this
       browser,
    3. the name `default`.

    The editor shows the default layout under the selected name. Then it loads that profile from
    the companion server. Until the load answers, the saved state is the default layout under the
    selected name (rule 67), so the editor shows `No unsaved changes`. The result of the load sets
    what the editor shows:

    - **The load succeeds.** The editor shows that profile. The saved state is that profile.
    - **The server does not have the profile.** The editor keeps the default layout and the saved
      state. A render page with this name also shows the default layout (rule 4).
    - **The load fails for a different reason.** The editor keeps the default layout and clears the
      saved state. The companion-server status line names the profile (rule 29).
    - **No companion server answers.** The editor does not load. It keeps the default layout and
      the saved state.

    The load result replaces the config of the editor, as a Load-list load does. It also
    replaces edits that the broadcaster made while the load was in progress. But when a save, a
    Load-list load or a delete starts before the load answers, the editor does not use the result
    of the load. If that save, Load-list load or delete fails, and no save, Load-list load or delete
    succeeded before it, the editor clears the saved state.

    When the browser cannot store the name, the editor skips step 2. A failed save or load does not
    change the stored name. When the editor deletes the profile with the stored name, it also
    deletes the stored name.

### Live reload

22. **Live config reload.** A render page re-reads its profile at runtime and applies a change
    without a manual Browser Source refresh: it re-resolves the config (same precedence as rule 4) on
    a modest interval and, when the result differs, swaps to the new layout **immediately and without
    transition** — a config edit is an operator action, not a broadcast reveal, so animating a
    geometry change mid-show would read as a glitch. A missed or failed poll just delays the change
    (best-effort, like the initial load); the producer feed and widget state are unaffected. Relies on
    the API's `no-cache` headers (`companion-server.md` rule 15) so a poll sees fresh state rather
    than a stale cached copy.

### Producer feed status in the editor

Decision records: `docs/decisions/0006-config-producer-feed-status.md` (the readout),
`docs/decisions/0007-config-feed-reconnect.md` (the two failure states and the Reconnect control).

25. **The editor reports live producer feed status.** `/config` opens its own SSE connection
    against the producer URL currently in the editor, holds it open for the life of the page, and
    renders a **feed-status readout** in the Producer section beside the SSE URL field. The readout
    is in exactly one of four states, and the state is driven **only** by the connection's own
    lifecycle:

    | State | Entered when |
    |---|---|
    | *connecting* | a connection is opened — on mount, on every reopen (rule 27), on every reconnect (rule 30) |
    | *connected* | that connection is established |
    | *retrying* | that connection fails and the transport will re-attempt it unaided |
    | *stopped* | that connection fails and the transport will not re-attempt it |

    Each state's rendered text names its subject (rule 29); the literal strings are pinned in
    `how/config-editor.md`. *Retrying* and *stopped* are both "not connected" on air and their
    rendered text says so; what separates them is that only *retrying* resolves itself, which the
    text also says. *Connecting* is the state on mount.

    Which of the two a failure produces is read from the transport's own state at the moment that
    failure is reported. It is never inferred from elapsed time: rule 26's ban on timers holds
    unchanged, and the readout MUST NOT decay from *retrying* to *stopped* on its own. A transport
    that keeps re-attempting reports each attempt's failure separately, and every one of those
    leaves the readout *retrying* — the state is recomputed from each failure and never latched
    from the first. A success from any state returns the readout to *connected*, so a feed that
    drops while `/config` is open and then heals itself is visible without a reload.

    A URL the connection cannot be opened against at all — a half-typed one that settles past
    rule 27's debounce — is *stopped*, because there is no connection to re-attempt anything; and
    the failure never escapes the editor, which keeps rendering and keeps accepting edits. The
    editor's connection is closed when the page unmounts — an unmounted editor never reconnects and
    never renders.

26. **Feed status is connection state, not data flow.** An open connection that is delivering no
    `state` events MUST still read *connected*. The editor MUST NOT implement stall, timeout, or
    last-snapshot-age detection: `protocol-contract.md` rule 3 forbids assuming a cadence, so a
    paused sim, a replay, and a between-sessions producer are indistinguishable from a hung one.
    Arrival of a `state` event is not a state transition either — the editor discards the snapshot
    (rule 28) — and neither is a snapshot it cannot parse: a malformed payload on a healthy
    connection leaves the readout reading *connected*, because the transport is fine. If a producer
    can detect its own stall it reports it as a payload field, per *dumb overlay, smart producer*.

27. **The connection follows the configured producer URL.** The connection tracks `producer.src` in
    the editor's config wherever that value comes from — a typed edit to the Producer SSE URL field,
    a profile load that replaces the whole config, any other write. When it changes, the current
    connection is closed and one is opened against the new value, debounced identically in every
    case so that a settled change costs one connection, not one per keystroke; the interval is
    pinned in `how/config-editor.md`. Each reopen resets the readout to *connecting*. An **empty or
    whitespace-only** value connects to the default producer URL (`http://localhost:8080/events`),
    matching rule 8's precedence tail, so the readout always describes the URL a Browser Source
    built from this profile would actually use.

28. **The preview never renders live data.** The editor's connection is diagnostic. Snapshots it
    receives are discarded: the live preview keeps rendering the bundled sample fixture in every
    feed state, so every widget stays populated and positionable and the drag/resize target does not
    reflow at feed cadence. There is no live-preview mode and no sample/live toggle.

29. **Each status readout names its own subject.** The editor renders two independent status
    readouts and neither may be phrased so that it could be read as the other. The
    **companion-server** line reports profile and logo persistence, and MUST name that subject in
    both of its resting messages — the one shown when the server answers and the one shown when no
    server does; a bare `Connected.` is specifically prohibited, because on a page whose main job is
    pointing the overlay at a producer it reads as a claim about the race feed. Its other messages
    (save, load, upload, delete, copy outcomes) are unaffected. The **feed** readout is rule 25's:
    it names the producer feed, and it sits in the Producer section beside the URL field rather than
    beside the server line, so neither readout can be mistaken for the other by adjacency. Literal
    wording for both: `how/config-editor.md`.

    Neither readout is a control, so rules 16–19 require no `configHelp.js` entry for them and they
    add no `ⓘ`; the Producer section's existing `producerSrc` help already explains the field they
    sit beside. Feed status is transient UI state — it is **not** written to the config, so the
    profile shape and `configVersion` are unchanged.

30. **A Reconnect control re-arms the readout.** The Producer section renders a **Reconnect**
    control whenever the feed readout is *retrying* or *stopped*, and does not render it while the
    readout is *connecting* or *connected* — in those two states the control is **absent**, not
    merely inert. Its presence is governed by "not connected" and nothing finer: it does not appear
    or vanish as the transport cycles between *retrying* and *stopped*.

    Activating the control closes the current connection and opens a new one against the producer
    URL the editor's config holds at that moment, **immediately**. Rule 27's debounce governs a
    *changed* URL settling and MUST NOT delay an explicit reconnect; a reopen rule 27 already has
    pending is cancelled by the reconnect, so an operator who edits the URL and reconnects without
    waiting gets one connection against the edited value rather than two. The readout resets to
    *connecting* and the control disappears with it. What follows is an ordinary connection: it
    reaches *connected*, *retrying* or *stopped* by rule 25 like any other, the control returns if
    it fails, and a later edit to the URL field still reopens the connection under rule 27.

    Reconnect is a **control**, so — unlike rule 29's readouts — it MUST carry a `configHelp.js`
    entry and an ⓘ (rules 16–19). It writes nothing: `producer.src`, the rest of the profile, the
    OBS Browser Source URL and `configVersion` are all unchanged by pressing it.

### Feed-status accessibility

Decision record: `docs/decisions/0011-feed-status-accessibility.md`.

34. **The feed-status readout is an accessible live region.** `[data-testid="feed-status"]` carries
    `role="status"` at all times, so every transition among rule 25's four states — an explicit
    Reconnect press, or an unprompted drop/recovery with nothing pressed at all — is announced to
    assistive technology as it happens, not only visible to a sighted operator watching the text
    change.

35. **Activating Reconnect moves keyboard focus to the feed-status readout, not to `<body>`.** The
    control (rule 30) unmounts in the same tick its own press resolves the readout out of "not
    connected," and with no explicit target the browser drops focus to `<body>` — losing a
    keyboard operator's position in a long, dense panel. Pressing Reconnect moves focus to
    `[data-testid="feed-status"]` (rule 34) instead, landing the operator back in the section they
    were already working in. This applies **only** to the control's own activation: the same
    unmount happening because the feed recovered on its own, with nothing pressed, MUST NOT move
    focus — an operator working elsewhere on the page must not have focus pulled out from under
    them by a state change they didn't initiate.

### Naming the demo fallback

31. **The Producer section names it when the resolved URL is the bundled demo producer's.** Rule
    27's default and the value `normalizeConfig` bakes into an untouched profile
    (`DEFAULT_CONFIG.producer.src`) are the same literal address, `http://localhost:8080/events` —
    so a freshly created or never-edited profile reads no differently in the URL field than one a
    broadcaster deliberately pointed at their own producer running on that address. Whenever the
    URL the feed connects to (rule 27's resolution — the trimmed field value, or the default when
    the field is empty or whitespace) equals that literal default, the Producer section renders an
    always-visible note identifying it as the bundled demo producer's address, not a configured
    one, and telling the broadcaster to replace it with their own producer's. The note is derived
    purely from the resolved URL — never from whether the field has been edited, has focus, or
    matches its placeholder — so it reappears the instant the field is cleared back to empty and
    disappears the instant it holds anything else. It is not the feed-status readout (rule 25): it
    states which URL is in effect, never whether that URL answers, and per rule 29 it MUST NOT be
    phrased so it could be mistaken for that readout on a panel that already carries one status
    line. Decision record: `docs/decisions/0008-producer-src-default-visibility.md`.

## Configuration Surface

Profile shape: `configVersion`, `name`, `producer.src`, `canvas{w,h}`,
`widgets.<key>{…}`, `logoRotation{images,perSlotSeconds,order}`, `theme{classColors,classTags,preset,nameStyle}`,
`slides{series,round,track,logo}` (rule 73, which keeps any other key), `reducedMotion`.
Widget keys: `tower`, `battle`, `logos`, `driver`,
`qualifying`, `racecontrol`, `onboard`, `updates`, `info`, `weather`, `replay`. Each widget carries the full normalized knob set (geometry +
`plateAlpha` + `hideWhenIdle` + `trigger`/`dwellSeconds`/`showOnConnect` + `modes`/`fireOnClassBest` +
`classDisplay` + `towerMetrics` + `maxRows`/`cycle` + `speedUnit`/`driverInfo`/`waitForLowerThird` +
`tempUnit`), but only the widget noted in the rule-11 table actually reads each. The `info`
widget also carries `lines` and `weatherCard`, which no other widget has (rules 52, 57). The
`battle` widget also carries `hideDuringReplay`, which no other widget has (rule 72).

URL-only knobs (per Browser Source, not stored in a profile): `?src=`, `?profile=`, `?show=`,
`?hide=`, `?motion=`, `?theme=`, `?class=` (cross-route field filter), `?unit=mph` (standalone `/onboard`),
`?metrics=` (standalone `/tower`).

## Constraints

- Config/assets are a battlecast-app concern, **orthogonal to `spec/v1`** — changing config must not
  touch the producer contract or the compliance harness.
- Additive-only: never make an existing knob required or change its default in a way that alters a
  saved profile's rendered layout without a `configVersion` bump.
