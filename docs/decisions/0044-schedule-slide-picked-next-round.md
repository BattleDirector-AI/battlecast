# Decision: the broadcaster selects the next round of the Schedule slide

**Issue:** #465 (event slides epic #30) · **Milestone:** 0.19.0
**Status:** Proposed · **Date:** 2026-12-26

Behaviour: `what/widgets.md` rules 142–150, `what/overlay-config.md` rules 73 and 80.
Mechanism: `how/renderer.md`, `how/config-editor.md`.
Builds on: `0041-event-slide-shared-slides-section.md` (the shared `slides` section, the route
idiom, no entrance, one `/config` section per slide).

## Context

The Schedule slide lists the rounds of the season: the date, the track, and which round is next or
done. The broadcaster types the rounds in `/config`. We needed to decide how a round becomes next or
done, and what a date is.

## Decisions

1. **The broadcaster selects the next round. The rounds before it are done.** The owner chose this.
   One stored number, `slides.scheduleNext`, gives the state of every row. The broadcaster can
   change it directly after a race, and nothing changes by itself on air.
   - Alternative rejected: the state comes from the dates. Today's round stays "next" until
     midnight, also after the race ended. A round of two days needs two dates.
   - Alternative rejected: the dates decide, with a manual override. It adds a control that the
     broadcaster must remember to reset.
   - Alternative rejected: a done mark on each round. It permits a done round after the next round,
     and it needs one more action for each event.
   - Consequence accepted: the broadcaster must change the next round after each event. The help
     says so.
2. **One more than the number of rounds means that all rounds are done.** The slide needs this
   state after the last race. A second flag could disagree with the number.
3. **The date is text.** The slide does not calculate with it. So `14–15 Nov`, `TBA` and a date in
   any language all work. Alternative rejected: a date input. It cannot hold these values.
4. **The heading is text with a default.** The owner chose this. The default is `SCHEDULE`. A blank
   heading gives the default, as the Countdown's starting text does (ADR 0042, decision 7).
5. **No heading without rounds.** A heading above an empty list looks broken on air. So a profile
   with no rounds shows the logo and the series name only (ADR 0041, decision 11).
6. **At most 24 rounds, in two columns above 12.** 24 rounds fit on a 1920 × 1080 page with a small
   logo. Longer seasons are rare. Alternative rejected: pages that change by themselves. A viewer
   can miss a page, and the slide would need a timer.
7. **The logo is smaller than on the other slides.** It is at most 15% of the page height, because
   the list needs the room.
8. **The editor has no control that moves a round.** The broadcaster can type a new date and a new
   track in a row. Info lines work the same way.

## Consequences

- `slides` gains `schedule`, `scheduleNext` and `scheduleHeading`. All three have defaults, so a
  saved profile needs no migration.
- The Event slide and the Schedule slide do not read each other (ADR 0041, decision 6).
