<script>
  // The Countdown slide (widgets.md rules 131–141, ADR 0042): a full-screen pre-race card that
  // shows the profile's `slides` logo and series name and a live countdown to `slides.start`, a
  // local date and time. At the start a starting line replaces the timer and stays. It renders
  // profile data only, and it has no entrance or exit of its own (rule 138).
  import { parseStart, remainingSeconds, formatCountdown } from '../../lib/countdown.js'
  import { DEFAULT_STARTED_TEXT } from '../../lib/overlayConfig.js'

  /** @type {{ slides: { series: string, logo: string, start: string, startedText: string } }} */
  let { slides } = $props()

  // A logo that fails to load is removed (rule 126). The flag is keyed on the URL, so a live
  // reload that gives a different URL tries again.
  let failedLogo = $state(null)
  const logo = $derived(slides?.logo && slides.logo !== failedLogo ? slides.logo : '')
  const series = $derived(slides?.series ?? '')
  const startMs = $derived(parseStart(slides?.start)?.getTime() ?? null)

  // Whole seconds left (rule 134), or null for no start. Never a stored count: each change reads
  // the clock again (rule 136).
  let remaining = $state(null)

  $effect(() => {
    const at = startMs
    remaining = null
    if (at === null) return
    let timer
    const update = () => {
      const now = Date.now()
      // A local, so the effect never reads the state it writes.
      const left = remainingSeconds(at, now)
      remaining = left
      // The next whole-second boundary of the remaining time; nothing once the start is reached.
      if (left > 0) timer = setTimeout(update, (at - now) % 1000 || 1000)
    }
    update()
    return () => clearTimeout(timer)
  })
</script>

<div class="countdown" data-testid="countdown-slide">
  {#if logo}
    <img class="countdown__logo" data-testid="countdown-logo" src={logo} alt="" onerror={() => (failedLogo = logo)} />
  {/if}
  {#if series}
    <div class="countdown__series" data-testid="countdown-series">{series}</div>
  {/if}
  {#if remaining !== null}
    {#if remaining > 0}
      <div class="countdown__timer" data-testid="countdown-timer">{formatCountdown(remaining)}</div>
    {:else}
      <div class="countdown__started" data-testid="countdown-started">{slides?.startedText || DEFAULT_STARTED_TEXT}</div>
    {/if}
  {/if}
</div>

<style>
  /* Opaque studio board, as the Event slide: it fills the page. */
  .countdown {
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

  /* Aspect kept, never enlarged past its own size. */
  .countdown__logo {
    display: block;
    max-height: 40vh;
    max-width: 60vw;
    width: auto;
    height: auto;
    object-fit: contain;
  }

  /* The title size of /grid and /results. Long text wraps; nothing is cut. */
  .countdown__series {
    max-width: 100%;
    font-family: var(--bc-font-display);
    font-size: var(--bc-size-name);
    font-weight: var(--bc-weight-name);
    letter-spacing: var(--bc-track-title);
    overflow-wrap: anywhere;
  }

  /* Tabular figures, so the width holds from second to second (ADR 0042, decision 10). */
  .countdown__timer {
    max-width: 100%;
    font-family: var(--bc-font-mono);
    font-weight: var(--bc-weight-num);
    font-variant-numeric: tabular-nums;
    font-size: calc(var(--bc-size-name) * 3);
    line-height: 1.1;
    overflow-wrap: anywhere;
  }

  /* The timer's size, so the change at zero keeps the layout. */
  .countdown__started {
    max-width: 100%;
    font-family: var(--bc-font-display);
    font-weight: var(--bc-weight-name);
    font-size: calc(var(--bc-size-name) * 3);
    line-height: 1.1;
    overflow-wrap: anywhere;
  }

  /* Look presets (overlay-config rule 60, widgets.md rules 140–141). Paint only: no rule here
     sizes or positions a box. The timer and the starting line keep the base look. */
  :global([data-theme='vintage70']) .countdown,
  :global([data-theme='vintage80']) .countdown {
    background: var(--bc-plate-solid);
  }

  /* 70s: the red rule under the series name. */
  :global([data-theme='vintage70']) .countdown__series {
    box-shadow: inset 0 -4px 0 var(--bc-accent);
  }

  /* 80s: the series name on the red Scoreboard plate. */
  :global([data-theme='vintage80']) .countdown__series {
    background: var(--bc-header);
    box-shadow: 0 0 0 6px var(--bc-header);
    color: var(--bc-text-2);
  }
</style>
