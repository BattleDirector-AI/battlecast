# Decision: the Intro slide shows one line for each person

**Issue:** #466 (event slides epic #30) · **Milestone:** 0.19.0
**Status:** Proposed · **Date:** 2026-12-26

Behaviour: `what/widgets.md` rules 151–158, `what/overlay-config.md` rules 73 and 81.
Mechanism: `how/renderer.md`, `how/config-editor.md`.
Builds on: `0041-event-slide-shared-slides-section.md` (the shared `slides` section, the route
idiom, no entrance, one `/config` section per slide) and
`0044-schedule-slide-picked-next-round.md` (the list editor, the heading, the small logo).

## Context

The Intro slide shows the broadcast crew: commentators, director, producer and others. The
broadcaster types each role and name in `/config`. We needed to decide how the slide shows two
people with the same role.

## Decisions

1. **One line for each person, in the typed order.** The owner chose this. Two commentators are two
   lines, and each line shows `Commentator`. The broadcaster sees in the editor exactly what the
   slide shows.
   - Alternative rejected: one role with all its names below it. A small difference in the role
     text (`Commentator`, `Commentators`) splits a group with no message, and the order on the
     slide can differ from the typed order.
2. **The role is text.** There is no fixed list of roles, because each broadcast has its own.
3. **A person needs a name. A role is optional.** A role with no name gives the viewer nothing. So
   the editor does not accept a blank name, and normalization drops a person with no name.
4. **The heading is text with a default.** The owner chose this. The default is `BROADCAST TEAM`. A
   blank heading gives the default, and an empty crew shows no heading (ADR 0044, decisions 4
   and 5).
5. **At most 12 people, in one column.** 12 people fit on a 1920 × 1080 page with a small logo.

## Consequences

- `slides` gains `crew` and `crewHeading`. Both have defaults, so a saved profile needs no
  migration.
- The slide shows no photos and no social media names. The issue asks for roles and names only.
