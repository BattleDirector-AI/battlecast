<script>
  // The Schedule slide (widgets.md rules 142–150, ADR 0044): the season's rounds from the profile's
  // `slides` section. The broadcaster selects the next round; the rounds before it are done. The
  // slide never reads the clock or the date text. It has no entrance or exit of its own (rule 147).
  /** @type {{ slides: { series: string, logo: string, schedule: { date: string, track: string }[],
   *   scheduleNext: number, scheduleHeading: string } }} */
  let { slides } = $props()

  /** The most rounds in one column (rule 146). */
  const COLUMN_ROUNDS = 12
  const MARKERS = { done: 'DONE', next: 'NEXT', upcoming: '' }

  // A logo that fails to load is removed (rule 126). The flag is keyed on the URL, so a live
  // reload that gives a different URL tries again.
  let failedLogo = $state(null)
  const logo = $derived(slides?.logo && slides.logo !== failedLogo ? slides.logo : '')
  const series = $derived(slides?.series ?? '')
  const rounds = $derived(slides?.schedule ?? [])

  function stateOf(number) {
    if (number < slides.scheduleNext) return 'done'
    return number === slides.scheduleNext ? 'next' : 'upcoming'
  }
</script>

<div class="schedule" data-testid="schedule-slide">
  {#if logo}
    <img class="schedule__logo" data-testid="schedule-logo" src={logo} alt="" onerror={() => (failedLogo = logo)} />
  {/if}
  {#if series}
    <div class="schedule__series" data-testid="schedule-series">{series}</div>
  {/if}
  {#if rounds.length}
    <div class="schedule__heading" data-testid="schedule-heading">{slides.scheduleHeading}</div>
    <ol
      class="schedule__list"
      data-testid="schedule-list"
      data-columns={rounds.length > COLUMN_ROUNDS ? 2 : 1}
      style:--schedule-rows={Math.min(rounds.length, COLUMN_ROUNDS)}
    >
      {#each rounds as round, i (i)}
        {@const state = stateOf(i + 1)}
        <li class="schedule__row" data-testid="schedule-round" data-state={state}>
          <span class="schedule__number" data-testid="schedule-number">{i + 1}</span>
          <span class="schedule__date" data-testid="schedule-date">{round.date}</span>
          <span class="schedule__track" data-testid="schedule-track">{round.track}</span>
          <span class="schedule__marker" data-testid="schedule-marker">{MARKERS[state]}</span>
        </li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  /* Opaque studio board, as the other takeover slides: it fills the page. */
  .schedule {
    box-sizing: border-box;
    width: 100%;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--bc-space-5);
    background: var(--bc-board);
    color: var(--bc-text);
    padding: var(--bc-inset-safe);
    font-family: var(--bc-font-ui);
    text-align: center;
    text-transform: uppercase;
  }

  /* Aspect kept, never enlarged past its own size. Small, because the list needs the room. */
  .schedule__logo {
    display: block;
    max-height: 15vh;
    max-width: 60vw;
    width: auto;
    height: auto;
    object-fit: contain;
  }

  /* The title size of /grid and /results. Long text wraps; nothing is cut. */
  .schedule__series {
    max-width: 100%;
    font-family: var(--bc-font-display);
    font-size: var(--bc-size-name);
    font-weight: var(--bc-weight-name);
    letter-spacing: var(--bc-track-title);
    overflow-wrap: anywhere;
  }

  .schedule__heading {
    max-width: 100%;
    font-size: var(--bc-size-label);
    font-weight: var(--bc-weight-label);
    letter-spacing: var(--bc-track-label);
    color: var(--bc-text-3);
    overflow-wrap: anywhere;
  }

  /* Each column of rounds is four tracks (number, date, track, marker) that its rows share, so the
     cells stay in line whatever their text is, an empty cell included. */
  .schedule__list {
    display: grid;
    grid-auto-flow: column;
    grid-template-rows: repeat(var(--schedule-rows), auto);
    grid-template-columns: repeat(4, auto);
    column-gap: var(--bc-space-5);
    max-width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
    text-align: left;
  }
  .schedule__list[data-columns='2'] {
    grid-template-columns: repeat(8, auto);
  }

  .schedule__row {
    grid-column: span 4;
    display: grid;
    /* For a browser with no subgrid (OBS 30 and older): the same fixed split in every row. */
    grid-template-columns: 2ch minmax(0, 1fr) minmax(0, 2fr) 5ch;
    grid-template-columns: subgrid;
    align-items: center;
    column-gap: var(--bc-space-5);
    min-height: var(--bc-row-standard);
    padding-inline: var(--bc-space-3);
    overflow-wrap: anywhere;
  }
  .schedule__row[data-state='done'] {
    color: var(--bc-text-3);
  }
  .schedule__row[data-state='next'] {
    box-shadow: inset 0 0 0 1px var(--bc-text-3);
  }

  /* A number and a marker never break inside. */
  .schedule__number {
    font-family: var(--bc-font-mono);
    text-align: right;
    overflow-wrap: normal;
  }
  .schedule__track {
    font-family: var(--bc-font-display);
    font-size: var(--bc-size-name);
    font-weight: var(--bc-weight-name);
  }
  .schedule__marker {
    font-size: var(--bc-size-label);
    font-weight: var(--bc-weight-label);
    letter-spacing: var(--bc-track-label);
    overflow-wrap: normal;
  }
  .schedule__row[data-state='next'] .schedule__marker {
    color: var(--bc-accent);
  }

  /* Look presets (overlay-config rule 60, widgets.md rules 149–150). Paint only: no rule here
     sizes or positions a box. */
  :global([data-theme='vintage70']) .schedule,
  :global([data-theme='vintage80']) .schedule {
    background: var(--bc-plate-solid);
  }

  /* 70s: the red rule under the series name, a teal heading, and a white marker, so the red marks
     nothing else. */
  :global([data-theme='vintage70']) .schedule__series {
    box-shadow: inset 0 -4px 0 var(--bc-accent);
  }
  :global([data-theme='vintage70']) .schedule__heading {
    color: var(--bc-subhead);
  }
  :global([data-theme='vintage70']) .schedule__row[data-state='next'] .schedule__marker {
    color: var(--bc-text-2);
  }

  /* 80s: the series name on the red Scoreboard plate, and a white heading. */
  :global([data-theme='vintage80']) .schedule__series {
    background: var(--bc-header);
    box-shadow: 0 0 0 6px var(--bc-header);
    color: var(--bc-text-2);
  }
  :global([data-theme='vintage80']) .schedule__heading {
    color: var(--bc-text-2);
  }
</style>
