<script>
  // The Intro slide (widgets.md rules 151–158, ADR 0045): the broadcast crew from the profile's
  // `slides` section, one row for each person in the typed order. It has no entrance or exit of
  // its own (rule 155).
  /** @type {{ slides: { series: string, logo: string, crew: { role: string, name: string }[],
   *   crewHeading: string } }} */
  let { slides } = $props()

  // A logo that fails to load is removed (rule 126). The flag is keyed on the URL, so a live
  // reload that gives a different URL tries again.
  let failedLogo = $state(null)
  const logo = $derived(slides?.logo && slides.logo !== failedLogo ? slides.logo : '')
  const series = $derived(slides?.series ?? '')
  const crew = $derived(slides?.crew ?? [])
</script>

<div class="intro" data-testid="intro-slide">
  {#if logo}
    <img class="intro__logo" data-testid="intro-logo" src={logo} alt="" onerror={() => (failedLogo = logo)} />
  {/if}
  {#if series}
    <div class="intro__series" data-testid="intro-series">{series}</div>
  {/if}
  {#if crew.length}
    <div class="intro__heading" data-testid="intro-heading">{slides.crewHeading}</div>
    <ul class="intro__crew" data-testid="intro-crew">
      {#each crew as person, i (i)}
        <li class="intro__person" data-testid="intro-person">
          <span class="intro__role" data-testid="intro-role">{person.role}</span>
          <span class="intro__name" data-testid="intro-name">{person.name}</span>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  /* Opaque studio board, as the other takeover slides: it fills the page. */
  .intro {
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

  /* Aspect kept, never enlarged past its own size. Small, because the crew needs the room. */
  .intro__logo {
    display: block;
    max-height: 15vh;
    max-width: 60vw;
    width: auto;
    height: auto;
    object-fit: contain;
  }

  /* The title size of /grid and /results. Long text wraps; nothing is cut. */
  .intro__series {
    max-width: 100%;
    font-family: var(--bc-font-display);
    font-size: var(--bc-size-name);
    font-weight: var(--bc-weight-name);
    letter-spacing: var(--bc-track-title);
    overflow-wrap: anywhere;
  }

  .intro__heading {
    max-width: 100%;
    font-size: var(--bc-size-label);
    font-weight: var(--bc-weight-label);
    letter-spacing: var(--bc-track-label);
    color: var(--bc-text-3);
    overflow-wrap: anywhere;
  }

  /* Two equal halves in every row, so the names share a left edge at the centre of the page. */
  .intro__crew {
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .intro__person {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: center;
    column-gap: var(--bc-space-5);
    min-height: var(--bc-row-standard);
    overflow-wrap: anywhere;
  }
  .intro__role {
    color: var(--bc-text-3);
    text-align: right;
  }
  .intro__name {
    font-family: var(--bc-font-display);
    font-size: var(--bc-size-name);
    font-weight: var(--bc-weight-name);
    text-align: left;
  }

  /* Look presets (overlay-config rule 60, widgets.md rules 157–158). Paint only: no rule here
     sizes or positions a box. */
  :global([data-theme='vintage70']) .intro,
  :global([data-theme='vintage80']) .intro {
    background: var(--bc-plate-solid);
  }

  /* 70s: the red rule under the series name, and a teal heading. */
  :global([data-theme='vintage70']) .intro__series {
    box-shadow: inset 0 -4px 0 var(--bc-accent);
  }
  :global([data-theme='vintage70']) .intro__heading {
    color: var(--bc-subhead);
  }

  /* 80s: the series name on the red Scoreboard plate, and a white heading. */
  :global([data-theme='vintage80']) .intro__series {
    background: var(--bc-header);
    box-shadow: 0 0 0 6px var(--bc-header);
    color: var(--bc-text-2);
  }
  :global([data-theme='vintage80']) .intro__heading {
    color: var(--bc-text-2);
  }
</style>
