<script>
  /* Config UI (#34, part 2) — the WYSIWYG overlay editor at `/config`. The single
   * writer of the overlay-config contract: arrange/size/toggle widgets on a live
   * preview, manage the logo carousel, pick the producer, and save/load named
   * profiles via the companion server — no code or CSS editing. Degrades to
   * client-only authoring (export a config.json) when no server is running. */
  import { onMount, flushSync, tick } from 'svelte'
  import AllView from '../all/AllView.svelte'
  import {
    DEFAULT_CONFIG,
    WIDGET_KEYS,
    DRIVER_INFO_FIELDS,
    TOWER_METRIC_FIELDS,
    normalizeConfig,
    isLowerThird,
    rendersPlate,
    rendersText,
    TEXT_SCALE_MIN,
    TEXT_SCALE_MAX,
    TEXT_SCALE_STEP,
    normalizeGraceSeconds,
    RANGED_DWELL_MIN,
    RANGED_DWELL_MAX,
    normalizeInfoLine,
    INFO_LINES_MAX,
    INFO_LINE_MAX_LENGTH,
    NAME_STYLES,
    normalizeSlidesText,
    SLIDES_TEXT_MAX_LENGTH,
    SCHEDULE_MAX,
    CREW_MAX,
  } from '../../lib/overlayConfig.js'
  import { widgetSupportsAutoHide } from '../../lib/widgetIdle.js'
  import HelpTip from '../../lib/HelpTip.svelte'
  import { CLASS_TAGS_VALUES } from '../../lib/classTags.js'
  import { THEME_PRESETS } from '../../lib/theme.js'
  import {
    WIDGET_HELP,
    FIELD_HELP,
    TOWER_METRIC_HELP,
    DRIVER_INFO_HELP,
  } from '../../lib/configHelp.js'
  import * as editor from '../../lib/configEditor.js'
  import * as api from '../../lib/configApi.js'
  import { connect as connectFeed, DEFAULT_SRC } from '../../lib/sseClient.js'
  import baseSnapshot from '../../../../spec/v1/fixtures/race-close-battle.json'
  import raceEventsFixture from '../../../../spec/v1/fixtures/race-events.json'
  import eventInfoFixture from '../../../../spec/v1/fixtures/event-info.json'
  import weatherFixture from '../../../../spec/v1/fixtures/race-weather.json'

  // Preview snapshot. `race-close-battle.json` is the canonical NO-telemetry fixture (so
  // it must NOT gain a `subject.telemetry` block — the compliance harness and an AllLayout
  // idle test rely on that), but the editor preview needs the on-board HUD to actually
  // render so a broadcaster can see its speed readout — and the km/h vs mph toggle — take
  // effect. So augment a COPY here with representative live inputs; the shared fixture is
  // untouched.
  const sampleSnapshot = {
    ...baseSnapshot,
    // Augment a COPY with the additive fields so the preview exercises the widgets that
    // read them: the on-camera vehicle gets identity fields (for the HUD's driver-info
    // toggles) and every vehicle gets the richer-tower metrics (interval / pit / tire /
    // fuel) so toggling those tower controls shows representative data.
    vehicles: baseSnapshot.vehicles.map((v, i) => {
      const prev = baseSnapshot.vehicles[i - 1]
      const withMetrics = {
        ...v,
        interval_ahead:
          i === 0 ? null : Math.round((v.gap_to_leader - prev.gap_to_leader) * 1000) / 1000,
        pit_stops: [1, 1, 2, 1][i] ?? 1,
        in_pit: i === 3,
        tire_compound: ['M', 'M', 'S', 'H'][i] ?? 'M',
        tire_wear: [0.34, 0.28, 0.62, 0.12][i] ?? 0.3,
        fuel: [0.61, 0.58, 0.44, 0.73][i] ?? 0.5,
      }
      return v.slot_id === baseSnapshot.subject.slot_id
        ? { ...withMetrics, car_number: '1', make: 'Red Bull', model: 'RB20' }
        : withMetrics
    }),
    subject: {
      ...baseSnapshot.subject,
      telemetry: { throttle: 0.82, brake: 0, speed: 247, gear: 6 },
    },
    // Sample race events so the preview's race update box has cards to play through
    // (overlay-config rule 51); the preview AllView takes no baseline for them.
    race_events: raceEventsFixture.race_events,
    // A sample event so the preview's info panel has a header (overlay-config rule 53).
    event: eventInfoFixture.event,
    // Sample weather, always present whatever the info widget's lines, so the preview's
    // weather box is filled and the info panel's card has values when it is on (rule 56).
    session: { ...baseSnapshot.session, weather: weatherFixture.session.weather },
  }
  // Sample producer lines join the preview only while the info widget has no lines of its
  // own, so a broadcaster's first line shows in the preview at once (rule 53). Both snapshots
  // are built once; the preview switches only when `lines` flips between empty and not, not on
  // every config edit (a drag's pointer steps included).
  const sampleWithInfoLines = { ...sampleSnapshot, info_lines: eventInfoFixture.info_lines }
  const hasOwnInfoLines = $derived((config.widgets.info?.lines?.length ?? 0) > 0)
  const previewSnapshot = $derived(hasOwnInfoLines ? sampleSnapshot : sampleWithInfoLines)

  // localStorage key for the last saved or loaded profile name (rule 69 step 2).
  const STORED_NAME_KEY = 'battlecast.config.profile'
  let config = $state(normalizeConfig(DEFAULT_CONFIG))
  let profileName = $state(initialProfileName())
  let profiles = $state([])
  let serverLogos = $state([])
  let serverUp = $state(false)
  // Names its subject (rule 29): this line is the PROFILE SERVER, never the race feed.
  let status = $state('No profile server — changes can be exported as config.json.')
  let previewScale = $state(0.4)
  let previewWrap = $state(null)
  let copied = $state(false)

  const canvas = $derived(config.canvas)
  // Key labels sit in one layer above every handle (overlay-config rule 65): one more than the
  // highest handle's `100 + z`.
  const labelLayerZ = $derived.by(() => {
    const zs = WIDGET_KEYS.filter((k) => config.widgets[k]?.visible).map((k) => config.widgets[k].z)
    return 101 + (zs.length ? Math.max(...zs) : 0)
  })
  // A label above its widget needs this much canvas over the box; less, and it sits inside (rule 65).
  const LABEL_H = 24
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const obsUrl = $derived(
    editor.buildObsUrl({ origin, profileName, producerSrc: config.producer?.src || '' }),
  )

  // ---- unsaved changes and the open profile (rules 67-69) -------------------
  // The saved state is one string for a config and a name, or `null` for no saved state.
  function serializeState(cfg, name) {
    return JSON.stringify({ config: $state.snapshot(cfg), name })
  }
  let savedState = $state(serializeState(config, profileName))
  const unsaved = $derived(savedState === null || savedState !== serializeState(config, profileName))
  function markSaved() {
    savedState = serializeState(config, profileName)
  }
  // Blocked storage throws on the read of `window.localStorage` itself, so every access is guarded.
  function readStoredName() {
    try {
      return window.localStorage.getItem(STORED_NAME_KEY) || null
    } catch {
      return null
    }
  }
  function writeStoredName(name) {
    try {
      window.localStorage.setItem(STORED_NAME_KEY, name)
    } catch {
      // Storage blocked: rule 69 step 2 is skipped next time.
    }
  }
  function forgetStoredName(name) {
    try {
      if (window.localStorage.getItem(STORED_NAME_KEY) === name) {
        window.localStorage.removeItem(STORED_NAME_KEY)
      }
    } catch {
      // Storage blocked: nothing is stored.
    }
  }
  function initialProfileName() {
    if (typeof window === 'undefined') return 'default'
    const fromUrl = new URLSearchParams(window.location.search).get('profile')?.trim()
    return fromUrl || readStoredName() || 'default'
  }
  function onBeforeUnload(event) {
    if (!unsaved) return
    event.preventDefault()
    event.returnValue = ''
  }
  let destroyed = false
  // Counts saves, Load-list loads and deletes. A later one of these stops the opening load.
  let profileActions = 0
  // Counts the profile lists that a save or delete wrote (see refreshFromServer).
  let listWrites = 0
  // True until the saved state matches the server: the opening load answered, or a newer
  // action succeeded. A failed action that stopped the opening load leaves the saved state
  // unknown, so it clears it (no saved state).
  let openingUnresolved = true
  function actionSucceeded() {
    openingUnresolved = false
  }
  function actionFailed() {
    if (openingUnresolved) savedState = null
  }

  onMount(() => {
    // Until the opening load answers, the default layout under the selected name is saved.
    markSaved()
    refreshFromServer()
    openFeed(feedUrl)
    feedStarted = true
    fitPreview()
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', fitPreview)
      window.addEventListener('beforeunload', onBeforeUnload)
    }
    return () => {
      destroyed = true
      // The feed goes first: it is the one thing here that outlives the DOM if left alone.
      // Both the live connection AND a debounce still counting down — an edit that had not
      // settled by unmount must not open a connection from an editor that no longer exists.
      clearTimeout(feedDebounceTimer)
      closeFeed()
      if (typeof window === 'undefined') return
      window.removeEventListener('resize', fitPreview)
      window.removeEventListener('beforeunload', onBeforeUnload)
      // Also drop any in-flight drag listeners so unmounting mid-drag can't leak them.
      endDrag()
      clearTimeout(copyResetTimer)
    }
  })

  async function refreshFromServer() {
    serverUp = await api.serverAvailable()
    if (!serverUp) {
      openingUnresolved = false
      return
    }
    status = 'Profile server connected.'
    // Read the count now: a save or delete is possible from here on, also while the lists load.
    const actionsBefore = profileActions
    try {
      const listsBefore = listWrites
      const list = await api.listProfiles()
      // A save or delete that wrote a list while this one loaded wrote a newer list.
      if (listWrites === listsBefore) profiles = list
      serverLogos = await api.listLogos()
    } catch (err) {
      status = `Server error: ${err.message}`
    }
    await openProfile(profileName, actionsBefore)
  }

  // The opening load (rule 69). Its result replaces the config, edits made meanwhile included.
  async function openProfile(name, actionsBefore) {
    const superseded = () => destroyed || profileActions !== actionsBefore
    let loaded
    try {
      loaded = await api.getProfile(name)
    } catch (err) {
      if (superseded()) return
      openingUnresolved = false
      savedState = null
      status = `Could not load profile "${name}": ${err.message}`
      return
    }
    if (superseded()) return
    openingUnresolved = false
    if (!loaded) return // not on the server: keep the default layout, saved
    config = normalizeConfig(loaded)
    endDrag()
    profileName = name
    markSaved()
    writeStoredName(name)
  }

  // ---- producer feed status (rules 25-30) ----------------------------------
  // The editor holds its own SSE connection open purely to report whether the race feed is
  // reaching this machine. Snapshots are DISCARDED — the preview stays on the sample fixture
  // (rule 28) — and the readout is the transport's lifecycle and nothing else: no stall
  // detection, no last-snapshot age, no timer (rule 26). Two independent readouts share this
  // page and must not be conflated: this one is the race feed, `status` is the profile server.
  const FEED_DEBOUNCE_MS = 500
  const FEED_TEXT = {
    connecting: 'Producer feed: connecting…',
    connected: 'Producer feed: connected',
    retrying: 'Producer feed: not connected — retrying…',
    stopped: 'Producer feed: not connected',
  }
  /** `EventSource.CLOSED` — read as a number so it needs no global at module scope. */
  const TRANSPORT_CLOSED = 2

  let feedStatus = $state('connecting')
  let feedDisconnect = null
  let feedDebounceTimer = null
  let feedStarted = false
  /** The URL the current connection was opened against — plain, so it never re-triggers. */
  let openedFeedUrl = null
  // Rule 35: Reconnect's own focus target. `bind:this` so the element persists across the
  // status change (the span itself never unmounts — only the button beside it does).
  let feedStatusEl = $state(null)

  // Read from the CONFIG, not from the input event: a profile load replaces the whole config,
  // `producer.src` included, and must move the connection exactly as a typed edit does (rule 27).
  // Empty or whitespace falls back to the default, so the readout describes the URL a Browser
  // Source built from this profile would actually use (rule 8's precedence tail).
  const feedUrl = $derived(String(config.producer?.src ?? '').trim() || DEFAULT_SRC)

  // Rule 31: named regardless of HOW the field got here — a blank field falling back to the
  // default, or a profile (fresh, or saved before this rule existed) that already carries the
  // literal default string. A value comparison, not an "was this ever edited" flag.
  const usingDefaultProducer = $derived(feedUrl === DEFAULT_SRC)

  function closeFeed() {
    if (feedDisconnect) feedDisconnect()
    feedDisconnect = null
  }

  function openFeed(url) {
    closeFeed()
    feedStatus = 'connecting'
    openedFeedUrl = url
    try {
      feedDisconnect = connectFeed(url, () => {}, {
        onOpen: () => (feedStatus = 'connected'),
        // WHICH failure this is comes from the transport's own state at the moment it reports
        // one, never from elapsed time (rule 26 bans that outright, ageing 'retrying' into
        // 'stopped' included). CLOSED is the browser having abandoned the connection — a host
        // that answered with something that is not an event stream; anything else is an attempt
        // it will make again unaided. Recomputed on every failure rather than latched on the
        // first, because a retrying transport reports each attempt separately (rule 25).
        onError: (event) => {
          feedStatus = event?.target?.readyState === TRANSPORT_CLOSED ? 'stopped' : 'retrying'
        },
      })
    } catch (err) {
      // The browser refuses to open some URLs — `http://` with no host throws from the
      // EventSource constructor synchronously, before any listener is attached, so the failure
      // arrives as an exception rather than an `error` event. A half-typed URL that settles past
      // the debounce is exactly that. It is a failed connection like any other: report it and
      // keep the editor editable, don't let it escape mount or an input handler (rule 25).
      console.warn('[battlecast] could not open the producer feed:', err)
      feedDisconnect = null
      // 'stopped', not 'retrying': nothing was constructed, so there is no connection in
      // existence to re-attempt anything (rule 25).
      feedStatus = 'stopped'
    }
  }

  // Rule 30's gate: "not connected" and nothing finer, so the control does not appear and vanish
  // as the transport cycles between its two failures. Absent in the other two states, not inert.
  const feedNotConnected = $derived(feedStatus === 'retrying' || feedStatus === 'stopped')

  function reconnectFeed() {
    // Immediate: rule 27's debounce absorbs a burst of keystrokes, and a button press is neither
    // a burst nor ambiguous — half a second of nothing would read as a broken button. It also
    // drops a reopen that debounce still has pending, so the natural "fix the URL, then
    // reconnect" costs one connection against the corrected value rather than two (rule 30).
    clearTimeout(feedDebounceTimer)
    feedDebounceTimer = null
    // `openFeed` records `openedFeedUrl`, so a later edit still reopens under rule 27.
    openFeed(feedUrl)
    // Rule 35: this control's own activation unmounts it in the same tick (feedNotConnected
    // flips false), which would otherwise drop focus to <body>. Only THIS call site moves
    // focus — openFeed() itself is also reached by the debounced URL-edit path and an
    // unprompted recovery, neither of which may steal focus from the operator.
    // flushSync() commits `feedStatus = 'connecting'` to the DOM BEFORE focus moves — without
    // it the readout still reads its pre-press text at the moment focus lands, so a screen
    // reader announces the stale value and only gets "connecting…" a beat later from a
    // separate live-region mutation, instead of one coherent announcement.
    flushSync()
    feedStatusEl?.focus()
  }

  $effect(() => {
    const url = feedUrl // tracked first, so a later change re-runs this even when we bail below
    if (!feedStarted) return // onMount owns the first connection
    // Cancel any pending reopen BEFORE the equality bail, not after. An edit that is reverted
    // inside the debounce window lands here with `url === openedFeedUrl` and nothing to do — but
    // a timer armed for the abandoned URL is still counting down, and bailing first would let it
    // fire, close the good connection, and leave the editor talking to a URL the config no longer
    // holds. Nothing would ever correct it: `feedUrl` is back where it started, so this effect
    // never runs again (rule 27).
    clearTimeout(feedDebounceTimer)
    if (url === openedFeedUrl) return
    // Debounced so a typed URL costs one connection, not one per keystroke.
    feedDebounceTimer = setTimeout(() => openFeed(url), FEED_DEBOUNCE_MS)
  })

  function fitPreview() {
    const avail = previewWrap?.clientWidth || 800
    previewScale = Math.max(0.1, Math.min(avail / canvas.w, 0.6))
  }
  // Re-fit whenever the canvas width changes (e.g. the user edits canvas size).
  $effect(() => {
    void canvas.w
    fitPreview()
  })

  // ---- drag / resize on the live preview -----------------------------------
  let drag = null
  function startDrag(event, key, mode) {
    event.preventDefault()
    // A drag belongs to the pointer that started it; a press while one is live is ignored (rule 41e).
    if (drag) return
    const w = config.widgets[key]
    drag = {
      key,
      mode,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      orig: { ...w },
    }
    window.addEventListener('pointermove', onDrag)
    window.addEventListener('pointerup', onPointerEnd)
    window.addEventListener('pointercancel', onPointerEnd)
    window.addEventListener('blur', endDrag)
  }
  function onDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return
    // The pointer is no longer pressed, so its end event was lost: end the drag instead of placing.
    if (event.buttons === 0) return endDrag()
    const dx = Math.round((event.clientX - drag.startX) / previewScale)
    const dy = Math.round((event.clientY - drag.startY) / previewScale)
    if (drag.mode === 'move') {
      config = editor.moveWidget(config, drag.key, drag.orig.x + dx, drag.orig.y + dy, drag.orig)
    } else {
      config = editor.resizeWidget(config, drag.key, drag.orig.w + dx, drag.orig.h + dy, drag.orig)
    }
  }
  // Only the drag's own pointer ends it (overlay-config rule 41e).
  function onPointerEnd(event) {
    if (drag && event.pointerId === drag.pointerId) endDrag()
  }
  // Ends any live drag unconditionally: a preset change or profile load (rule 41d), or unmount.
  function endDrag() {
    drag = null
    window.removeEventListener('pointermove', onDrag)
    window.removeEventListener('pointerup', onPointerEnd)
    window.removeEventListener('pointercancel', onPointerEnd)
    window.removeEventListener('blur', endDrag)
  }

  // ---- typed number fields (overlay-config rules 44-44c) ----------------------
  // Attached to every `type="number"` input: a typed value applies only when committed —
  // Enter (not mid-IME) or the `change` focus leaving fires — never per keystroke. An
  // Up/Down step commits on the `input` the browser fires after applying it, since Firefox
  // holds `change` for a keyboard step until blur. `apply(n)` writes a committed number,
  // clamping or refusing it (rule 44b); `stored()` reads what the config holds now. After
  // every commit, refusal or Escape the field is rewritten to the stored value itself: the
  // one-way `value={…}` skips the DOM write when the bound number did not change.
  function numberField(apply, stored) {
    return (el) => {
      let stepping = false
      const shown = () => String(stored() ?? '')
      const commit = () => {
        // Already showing what is stored: the change or blur after an Enter or an Escape is
        // not a second commit (rule 44c). Guards future setters that are not safe to repeat.
        if (el.value === shown()) return
        // A number input reports unreadable text as '', and Number('') is 0: blank first.
        const n = Number(el.value)
        if (el.value !== '' && Number.isFinite(n)) apply(n)
        el.value = shown()
      }
      const onkeydown = (e) => {
        // Any other key ends a step, so typing after it is ordinary typing (rule 44a).
        stepping = e.key === 'ArrowUp' || e.key === 'ArrowDown'
        if (e.key === 'Enter' && !e.isComposing) commit()
        else if (e.key === 'Escape') el.value = shown()
      }
      // A step at min/max fires no `input`; the key's release or a blur ends it, so a later paste is not one.
      const onkeyup = () => (stepping = false)
      const oninput = () => {
        if (!stepping) return
        stepping = false
        commit()
      }
      el.addEventListener('change', commit)
      el.addEventListener('keydown', onkeydown)
      el.addEventListener('keyup', onkeyup)
      el.addEventListener('blur', onkeyup)
      el.addEventListener('input', oninput)
      return () => {
        el.removeEventListener('change', commit)
        el.removeEventListener('keydown', onkeydown)
        el.removeEventListener('keyup', onkeyup)
        el.removeEventListener('blur', onkeyup)
        el.removeEventListener('input', oninput)
      }
    }
  }

  // ---- info panel lines (overlay-config rules 52-53) ---------------------------
  // The new-line input is local UI state until Add (as the Class Colors fields are). A stored
  // line's input commits like a typed number field: Enter (not mid-IME) or `change`, never per
  // keystroke; a refused commit, or Escape, shows the stored line again. The editor helpers
  // refuse a blank or duplicate line and an 11th.
  let newInfoLine = $state('')
  const infoLines = () => config.widgets.info?.lines ?? []
  function addInfoLine() {
    const before = infoLines().length
    config = editor.addInfoLine(config, newInfoLine)
    if (infoLines().length > before) newInfoLine = ''
  }
  const removeInfoLine = (index) => (config = editor.removeInfoLine(config, index))
  function infoLineField(index) {
    return (el) => {
      const shown = () => infoLines()[index] ?? ''
      const commit = () => {
        // A change that normalizes to the stored line (whitespace only) writes nothing, so it
        // does not mark the profile edited.
        if (normalizeInfoLine(el.value) === shown()) {
          el.value = shown()
          return
        }
        config = editor.setInfoLine(config, index, el.value)
        el.value = shown()
      }
      const onkeydown = (e) => {
        if (e.key === 'Enter' && !e.isComposing) commit()
        else if (e.key === 'Escape') el.value = shown()
      }
      el.addEventListener('change', commit)
      el.addEventListener('keydown', onkeydown)
      return () => {
        el.removeEventListener('change', commit)
        el.removeEventListener('keydown', onkeydown)
      }
    }
  }

  // ---- the Event section (overlay-config rules 73-75) -------------------------
  // Each text input commits like an info line: Enter (not mid-IME) or `change`, never per
  // keystroke; Escape, or a commit that normalizes to the stored text, shows the stored text.
  const slidesTextField = (field) =>
    slidesTextInput(
      () => config.slides[field] ?? '',
      (text) => (config = editor.setSlidesField(config, field, text)),
    )
  /** The commit behaviour of one `slides` text input: `shown` reads its stored text, `store`
   *  writes a changed text. */
  function slidesTextInput(shown, store) {
    return (el) => {
      const commit = () => {
        if (normalizeSlidesText(el.value) !== shown()) store(el.value)
        el.value = shown()
      }
      const onkeydown = (e) => {
        if (e.key === 'Enter' && !e.isComposing) commit()
        else if (e.key === 'Escape') el.value = shown()
      }
      el.addEventListener('change', commit)
      el.addEventListener('keydown', onkeydown)
      return () => {
        el.removeEventListener('change', commit)
        el.removeEventListener('keydown', onkeydown)
      }
    }
  }

  // ---- the Schedule section (overlay-config rule 80) --------------------------
  let newRoundDate = $state('')
  let newRoundTrack = $state('')
  const scheduleField = (index, field) =>
    slidesTextInput(
      () => config.slides.schedule[index]?.[field] ?? '',
      (text) => (config = editor.setScheduleRound(config, index, field, text)),
    )
  function addScheduleRound() {
    const before = config.slides.schedule.length
    const next = editor.addScheduleRound(config, { date: newRoundDate, track: newRoundTrack })
    if (next.slides.schedule.length === before) return
    config = next
    newRoundDate = ''
    newRoundTrack = ''
  }
  function addScheduleRoundOnEnter(e) {
    if (e.key === 'Enter' && !e.isComposing) addScheduleRound()
  }
  const roundLabel = (round, i) => [i + 1, round.date, round.track].filter(Boolean).join(' · ')

  // ---- the Intro section (overlay-config rule 81) -----------------------------
  let newCrewRole = $state('')
  let newCrewName = $state('')
  const crewField = (index, field) =>
    slidesTextInput(
      () => config.slides.crew[index]?.[field] ?? '',
      (text) => (config = editor.setCrewMember(config, index, field, text)),
    )
  function addCrewMember() {
    const before = config.slides.crew.length
    const next = editor.addCrewMember(config, { role: newCrewRole, name: newCrewName })
    if (next.slides.crew.length === before) return
    config = next
    newCrewRole = ''
    newCrewName = ''
  }
  function addCrewMemberOnEnter(e) {
    if (e.key === 'Enter' && !e.isComposing) addCrewMember()
  }

  const setSlidesLogo = (url) => (config = editor.setSlidesField(config, 'logo', url))
  // The stored series logo keeps its own option when no server image has its URL (rule 75), so a
  // profile from a static host keeps its logo.
  const storedLogoMissing = $derived(
    !!config.slides.logo && !serverLogos.some((logo) => logo.url === config.slides.logo),
  )

  // The series-logo upload goes to the same store as the rotation upload, but sets only
  // `slides.logo`: it never adds the image to `logoRotation` (rule 75, ADR 0041).
  async function onEventLogoUpload(event) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    if (!serverUp) {
      status = 'Upload needs the companion server. Start `battlecast serve`.'
      return
    }
    try {
      const { name, url } = await api.uploadLogo(file)
      setSlidesLogo(url)
      // A good upload replaces an older error on the status line (#471).
      status = `Uploaded "${name}".`
      try {
        serverLogos = await api.listLogos()
      } catch (err) {
        status = `Server error: ${err.message}`
      }
    } catch (err) {
      status = `Upload failed: ${err.message}`
    } finally {
      input.value = ''
    }
  }

  // ---- canvas ---------------------------------------------------------------
  const setCanvas = (patch) => (config = editor.setCanvas(config, patch))

  // ---- widget field editing -------------------------------------------------
  const setField = (key, field, value) => (config = editor.setWidgetField(config, key, field, value))
  const setVisible = (key, visible) => (config = editor.setWidgetVisible(config, key, visible))
  // Tower metric toggles are labelled by their key, except the lap flash, which is a
  // behaviour rather than a column and whose camelCase key is no label (overlay-config 38).
  const METRIC_LABEL = { lapFlash: { text: 'lap flash', help: 'the lap flash' } }
  const setHideWhenIdle = (key, hide) => (config = editor.setWidgetHideWhenIdle(config, key, hide))
  // #188 / #480: the text size in percent; also resizes the widget (overlay-config rule 41).
  // A change of text size ends any live drag first, so no later pointer step writes the
  // drag-start geometry and origin over it (rule 41d).
  const setTextScale = (key, size) => {
    endDrag()
    config = editor.setWidgetTextScale(config, key, size)
  }
  // Lower-third trigger knobs (only surfaced for lower-third widgets).
  const setTrigger = (key, value) => (config = editor.setWidgetField(config, key, 'trigger', value))
  const setDwellSeconds = (key, value) =>
    (config = editor.setWidgetField(config, key, 'dwellSeconds', Number(value)))
  // #22 qualifying-only knobs. `modes` are the session modes the timing bar dwells
  // on every camera cut; `fireOnClassBest` toggles the producer-flag class-best flash.
  const MODE_OPTIONS = ['practice', 'qualifying', 'race']
  const setMode = (key, mode, checked) => {
    const current = (config.widgets[key]?.modes || []).filter((m) => m !== mode)
    if (checked) current.push(mode)
    config = editor.setWidgetField(config, key, 'modes', current)
  }
  const setFireOnClassBest = (key, checked) =>
    (config = editor.setWidgetField(config, key, 'fireOnClassBest', !!checked))
  // #28 tower-only: how the standings tower lays out a multi-class field — a single
  // overall-order list with class-position badges (`inline`) or per-class sections
  // with positions restarting per class (`grouped`).
  const setClassDisplay = (key, value) =>
    (config = editor.setWidgetField(config, key, 'classDisplay', value))
  // Richer-tower (slice 3 of #20): which additive per-vehicle metrics the standings
  // tower surfaces — interval column + pit / tire / fuel indicators, each toggled
  // independently. Only the tower reads `towerMetrics`; the producer must supply the
  // underlying fields.
  const setTowerMetric = (key, field, checked) => {
    const current = { ...(config.widgets[key]?.towerMetrics || {}), [field]: !!checked }
    config = editor.setWidgetField(config, key, 'towerMetrics', current)
  }
  // ADR 0003 tower-only: overflow row cap + pinned-rows/cycling window. `maxRows` is
  // 'auto' (fit the slot height) or an integer cap; blank/garbage/<1 falls back to 'auto'.
  const setMaxRows = (key, raw) => {
    const t = String(raw ?? '').trim().toLowerCase()
    const n = Number(t)
    const value = t === 'auto' || t === '' || !(Number.isFinite(n) && n >= 1) ? 'auto' : Math.floor(n)
    config = editor.setWidgetField(config, key, 'maxRows', value)
  }
  // `cycle` is a nested object; spread the current shape and set one field (like towerMetrics).
  const setCycleField = (key, field, value) => {
    const current = { ...(config.widgets[key]?.cycle || {}), [field]: value }
    config = editor.setWidgetField(config, key, 'cycle', current)
  }
  // #26 on-board HUD-only: the display unit for the speed readout. The producer emits
  // canonical km/h; checking the box displays mph (the widget converts). Unchecked = km/h.
  const setSpeedUnit = (key, useMph) =>
    (config = editor.setWidgetField(config, key, 'speedUnit', useMph ? 'mph' : 'kmh'))
  // #208: the temperature unit (weather box, info panel; overlay-config rule 54) and the info
  // panel's weather card (rule 57).
  const setTempUnit = (key, useF) => (config = editor.setWidgetField(config, key, 'tempUnit', useF ? 'f' : 'c'))
  const setWeatherCard = (on) => (config = editor.setWidgetField(config, 'info', 'weatherCard', on))
  // #26 on-board HUD-only: which driver/vehicle identity fields the HUD shows, and
  // whether it holds off while the driver lower-third plays its "now on camera" card.
  const setDriverInfo = (key, field, checked) => {
    const current = { ...(config.widgets[key]?.driverInfo || {}), [field]: !!checked }
    config = editor.setWidgetField(config, key, 'driverInfo', current)
  }
  const setWaitForLowerThird = (key, checked) =>
    (config = editor.setWidgetField(config, key, 'waitForLowerThird', !!checked))

  // ---- logo management ------------------------------------------------------
  async function onUpload(event) {
    // Capture the input up front: `event.currentTarget` is null after the first
    // `await` (it only lives for the synchronous dispatch).
    const input = event.currentTarget
    const files = Array.from(input.files || [])
    if (!files.length) return
    if (!serverUp) {
      status = 'Upload needs the companion server. Start `battlecast serve`.'
      return
    }
    try {
      // A good upload replaces an older error on the status line, but not a failure from this
      // same batch (#471).
      const uploaded = []
      let failed = false
      for (const file of files) {
        try {
          const { name, url } = await api.uploadLogo(file)
          config = editor.addLogoImage(config, url)
          uploaded.push(name)
        } catch (err) {
          failed = true
          status = `Upload failed: ${err.message}`
        }
      }
      if (!failed) status = uploaded.length === 1 ? `Uploaded "${uploaded[0]}".` : `Uploaded ${uploaded.length} logos.`
      serverLogos = await api.listLogos()
    } catch (err) {
      status = `Server error: ${err.message}`
    } finally {
      input.value = ''
    }
  }
  const addLogoToRotation = (url) => (config = editor.addLogoImage(config, url))
  const removeFromRotation = (url) => (config = editor.removeLogoImage(config, url))
  const moveRotation = (i, delta) => (config = editor.moveLogoImage(config, i, delta))
  const setRotation = (patch) => (config = editor.setLogoRotation(config, patch))

  // ---- class color overrides (#197, rules 32-33, ADR 0010) -------------------
  // Freeform: no seeded/curated rows. The "new entry" fields are local UI state,
  // not part of the config, until Add is pressed.
  let newClassColorName = $state('')
  let newClassColorHex = $state('#ffffff')
  const setClassColor = (name, hex) => (config = editor.setClassColor(config, name, hex))
  const removeClassColor = (name) => (config = editor.removeClassColor(config, name))
  const setClassTags = (value) => (config = editor.setClassTags(config, value))
  const setThemePreset = (value) => (config = editor.setThemePreset(config, value))
  // Overlay-wide driver name style (overlay-config rule 43): writes `theme.nameStyle` and
  // nothing else — unlike a text-size preset, it never touches any widget's `x` / `w`.
  const setNameStyle = (value) => (config = editor.setNameStyle(config, value))
  // Labels for the overlay-wide look (overlay-config rule 62), in THEME_PRESETS order.
  const THEME_LABELS = { modern: 'Modern', vintage70: 'Vintage 70s', vintage80: 'Vintage 80s' }
  function addClassColor() {
    if (!newClassColorName.trim()) return
    setClassColor(newClassColorName, newClassColorHex)
    newClassColorName = ''
    newClassColorHex = '#ffffff'
  }

  // Delete a logo from the server entirely (not just this rotation), then drop it
  // from the rotation and the series logo too so we don't point at a now-missing asset.
  async function deleteServerLogo(logo) {
    if (!serverUp) return
    if (typeof window !== 'undefined' && !window.confirm(`Delete "${logo.name}" from the server?`)) return
    try {
      await api.deleteLogo(logo.name)
      config = editor.removeLogoImage(config, logo.url)
      // The series logo must not name the deleted file either (rule 75).
      if (config.slides.logo === logo.url) setSlidesLogo('')
      serverLogos = await api.listLogos()
      status = `Deleted "${logo.name}".`
    } catch (err) {
      status = `Delete failed: ${err.message}`
    }
  }

  // ---- save bar: cut status text and empty name (rules 78, 79) --------------
  const nameEmpty = $derived(profileName.trim() === '')
  let statusEl = $state()
  let fullOpen = $state(false)
  let escClosed = false // after Escape the box stays closed until the pointer or focus re-enters
  let lastPointer = '' // pointer type of the press in progress; a tap is a touch press plus a click
  const isCut = () => !!statusEl && statusEl.scrollWidth > statusEl.clientWidth
  const openFull = () => {
    if (!escClosed && isCut()) fullOpen = true
  }
  function statusPointerEnter(e) {
    if (e.pointerType !== 'touch') openFull()
  }
  function statusPointerLeave(e) {
    if (e.pointerType === 'touch') return
    escClosed = false
    fullOpen = false
  }
  function statusFocus() {
    if (lastPointer !== 'touch') openFull() // a tap sends focus first, then its click toggles
  }
  function statusBlur() {
    escClosed = false
    fullOpen = false
  }
  function statusClick() {
    if (lastPointer === 'touch') {
      escClosed = false
      fullOpen = fullOpen ? false : isCut()
    }
    lastPointer = ''
  }
  function windowPointerDown(e) {
    lastPointer = e.pointerType
    if (fullOpen && !e.target.closest?.('[data-testid="status"], [data-testid="status-full"]')) fullOpen = false
  }
  // A new status text that fits closes a box that was open for the old, cut one.
  $effect(() => {
    void status
    if (fullOpen) tick().then(() => { if (!isCut()) fullOpen = false })
  })
  function windowKeyDown(e) {
    lastPointer = '' // a key press is not a touch: the next focus is the keyboard's
    if (e.key === 'Escape' && fullOpen) {
      fullOpen = false
      escClosed = true
    }
  }

  // ---- profiles -------------------------------------------------------------
  async function saveProfile() {
    if (nameEmpty) return
    if (!serverUp) {
      status = 'No server — use Export to download config.json instead.'
      return
    }
    profileActions++
    const name = profileName
    const sent = serializeState(config, name)
    try {
      await api.saveProfile(name, { ...config, name })
      savedState = sent
      actionSucceeded()
      writeStoredName(name)
    } catch (err) {
      actionFailed()
      status = `Save failed: ${err.message}`
      return
    }
    // The save is done: a failed list refresh does not make it a failed save.
    try {
      profiles = await api.listProfiles()
      listWrites++
      status = `Saved profile "${name}".`
    } catch (err) {
      status = `Saved profile "${name}". The profile list did not refresh: ${err.message}`
    }
  }
  async function loadProfile(name) {
    if (!name) return
    profileActions++
    try {
      const loaded = await api.getProfile(name)
      if (!loaded) {
        actionFailed()
        status = `Profile "${name}" not found.`
        return
      }
      config = normalizeConfig(loaded)
      // The whole config was replaced: a live drag's drag-start copy is stale (rule 41d).
      endDrag()
      profileName = name
      markSaved()
      actionSucceeded()
      writeStoredName(name)
      status = `Loaded profile "${name}".`
    } catch (err) {
      actionFailed()
      status = `Load failed: ${err.message}`
    }
  }
  async function deleteProfile() {
    const name = profileName
    if (!serverUp || !name) return
    if (typeof window !== 'undefined' && !window.confirm(`Delete profile "${name}"?`)) return
    profileActions++
    let deleted
    try {
      deleted = await api.deleteProfile(name)
      if (profileName === name) savedState = null
      actionSucceeded()
      forgetStoredName(name)
    } catch (err) {
      actionFailed()
      status = `Delete failed: ${err.message}`
      return
    }
    // The delete is done: a failed list refresh does not make it a failed delete.
    const done = deleted ? `Deleted profile "${name}".` : `Profile "${name}" was not on the server.`
    try {
      profiles = await api.listProfiles()
      listWrites++
      status = done
    } catch (err) {
      status = `${done} The profile list did not refresh: ${err.message}`
    }
  }

  function exportJson() {
    if (typeof document === 'undefined') return
    const blob = new Blob([JSON.stringify({ ...config, name: profileName }, null, 2)], {
      type: 'application/json',
    })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${profileName || 'config'}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  // ---- OBS URL copy ---------------------------------------------------------
  let copyResetTimer = null
  async function copyObsUrl() {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(obsUrl)
      } else if (typeof document !== 'undefined') {
        // Fallback for non-secure contexts where the async Clipboard API is absent.
        const ta = document.createElement('textarea')
        ta.value = obsUrl
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        ta.remove()
      }
      copied = true
      clearTimeout(copyResetTimer)
      copyResetTimer = setTimeout(() => (copied = false), 1500)
    } catch (err) {
      status = `Copy failed: ${err.message}`
    }
  }
</script>

<svelte:window onpointerdown={windowPointerDown} onkeydown={windowKeyDown} />

<div class="config">
  <!-- Rule 76: Save stays in view. The bar is sticky, so it must stay a direct child of .config. -->
  <header class="config__bar" data-testid="save-bar">
    <h1>battlecast overlay config</h1>
    <!-- Rule 78: the status line is not a control; it takes focus only so the keyboard can read a cut text. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <span
      class="config__status"
      data-testid="status"
      class:config__status--up={serverUp}
      role="status"
      tabindex="0"
      bind:this={statusEl}
      onpointerenter={statusPointerEnter}
      onpointerleave={statusPointerLeave}
      onfocus={statusFocus}
      onblur={statusBlur}
      onclick={statusClick}>{status}</span
    >
    {#if fullOpen}<div class="config__status-full" data-testid="status-full" aria-hidden="true">{status}</div>{/if}
    <div class="row config__save" class:config__save--noname={nameEmpty}>
      <span
        class="config__profile"
        class:config__profile--empty={nameEmpty}
        data-testid="save-bar-profile"
        title={nameEmpty ? undefined : profileName}>{nameEmpty ? '(no name)' : profileName}</span
      >
      {#if nameEmpty}<span class="save-note" data-testid="name-hint">Type a profile name to save.</span>{/if}
      {#if unsaved}<span class="save-note" data-testid="unsaved-note">OBS does not show these changes yet.</span>{/if}
      <span class="save-state" class:save-state--unsaved={unsaved} data-testid="save-state"
        >{unsaved ? 'Unsaved changes' : 'No unsaved changes'}</span
      >
      <!-- Title on a wrapper, not the button: browsers suppress tooltips on
           disabled controls, and this hint matters most while disabled. -->
      <span title={serverUp ? undefined : 'Start the companion server (make dev) to save profiles — or use Export JSON'}>
        <button data-testid="save" onclick={saveProfile} disabled={!serverUp || nameEmpty}>Save</button>
      </span>
    </div>
  </header>

  <div class="config__body">
    <!-- Live preview with drag/resize handles -->
    <section class="preview" bind:this={previewWrap}>
      <div
        class="preview__stage"
        data-testid="preview-stage"
        data-theme={config.theme.preset}
        style="width: {canvas.w * previewScale}px; height: {canvas.h * previewScale}px;"
      >
        <div
          class="preview__canvas"
          style="width: {canvas.w}px; height: {canvas.h}px; transform: scale({previewScale});"
        >
          <AllView snapshot={previewSnapshot} {config} preview />

          {#each WIDGET_KEYS as key (key)}
            {#if config.widgets[key]?.visible}
              {@const w = config.widgets[key]}
              <div
                class="handle"
                data-testid="handle-{key}"
                style="left: {w.x}px; top: {w.y}px; width: {w.w}px; height: {w.h}px; z-index: {100 + w.z};"
                onpointerdown={(e) => startDrag(e, key, 'move')}
                role="button"
                tabindex="-1"
                aria-label="move {key}"
              >
                <span
                  class="handle__resize"
                  data-testid="resize-{key}"
                  role="button"
                  tabindex="-1"
                  aria-label="resize {key}"
                  onpointerdown={(e) => {
                    e.stopPropagation()
                    startDrag(e, key, 'resize')
                  }}
                ></span>
              </div>
            {/if}
          {/each}

          <!-- Key labels: their own layer above every handle, so no handle covers or takes a
               press meant for a label (overlay-config rules 65–66). -->
          <div class="handle-labels" data-testid="handle-labels" style="z-index: {labelLayerZ};">
            {#each WIDGET_KEYS as key (key)}
              {#if config.widgets[key]?.visible}
                {@const w = config.widgets[key]}
                {@const above = w.y >= LABEL_H}
                <span
                  class="handle__label"
                  data-testid="label-{key}"
                  data-placement={above ? 'above' : 'inside'}
                  style="left: {w.x}px; top: {above ? w.y - LABEL_H : w.y}px; z-index: {100 + w.z};"
                  onpointerdown={(e) => startDrag(e, key, 'move')}
                  role="button"
                  tabindex="-1"
                >{key}</span>
              {/if}
            {/each}
          </div>
        </div>
      </div>
    </section>

    <!-- Controls -->
    <aside class="panel">
      <section class="panel__group">
        <h2>Profile<HelpTip text={FIELD_HELP.profileName} label="profiles" testid="help-profile" /></h2>
        <label>
          Name
          <input data-testid="profile-name" bind:value={profileName} />
        </label>
        <div class="row">
          <button data-testid="export" onclick={exportJson}>Export JSON</button>
        </div>
        <label>
          Load
          <select
            data-testid="load"
            disabled={!profiles.length}
            onchange={(e) => loadProfile(e.currentTarget.value)}
          >
            <option value="">
              {profiles.length ? '— pick a profile —' : serverUp ? '— no saved profiles —' : '— server not connected —'}
            </option>
            {#each profiles as p (p)}
              <option value={p}>{p}</option>
            {/each}
          </select>
        </label>
        <div class="row">
          <span title={serverUp ? undefined : 'Start the companion server (make dev) to delete profiles'}>
            <button
              class="danger"
              data-testid="delete-profile"
              onclick={deleteProfile}
              disabled={!serverUp || !profiles.includes(profileName)}
            >Delete "{profileName}"</button>
          </span>
        </div>
      </section>

      <section class="panel__group">
        <h2>Canvas size<HelpTip text={FIELD_HELP.canvasSize} label="canvas size" testid="help-canvas" /></h2>
        <p class="hint">Output resolution the layout is designed against (default 1920×1080).</p>
        <div class="row">
          <!-- Commit (Enter/blur), not every keystroke: setCanvas re-clamps every
               widget to the canvas and clamping only shrinks, so committing
               intermediate keystrokes (1 -> 12 -> 128) would collapse widgets before
               the full value is typed. -->
          <label class="num">
            width
            <input
              type="number"
              min="320"
              data-testid="canvas-w"
              value={canvas.w}
              {@attach numberField((n) => setCanvas({ w: n }), () => config.canvas.w)}
            />
          </label>
          <label class="num">
            height
            <input
              type="number"
              min="320"
              data-testid="canvas-h"
              value={canvas.h}
              {@attach numberField((n) => setCanvas({ h: n }), () => config.canvas.h)}
            />
          </label>
        </div>
        <div class="row">
          <button data-testid="canvas-1080" onclick={() => setCanvas({ w: 1920, h: 1080 })}>1920×1080</button>
          <button data-testid="canvas-720" onclick={() => setCanvas({ w: 1280, h: 720 })}>1280×720</button>
        </div>
      </section>

      <section class="panel__group">
        <h2>Motion</h2>
        <!-- The overlay animates by default. OBS's Browser Source (CEF) reports
             reduced-motion, so we do NOT read the render host's setting — check this to
             deliberately turn transitions down. `?motion=reduced` overrides per source. -->
        <label class="checkline">
          <input
            type="checkbox"
            data-testid="reduced-motion"
            checked={config.reducedMotion === true}
            onchange={(e) => (config = { ...config, reducedMotion: e.currentTarget.checked })}
          />
          Reduced motion (turn transitions down)
          <HelpTip text={FIELD_HELP.reducedMotion} label="reduced motion" testid="help-reduced-motion" />
        </label>
      </section>

      <section class="panel__group">
        <h2>Widgets</h2>
        <!-- Widget-level orientation lives in each row's blurb below; this only
             frames the section for someone scanning it for the first time. -->
        <p class="section-note">
          Tick a widget to include it in the combined <code>/all</code> overlay, then drag it in the
          preview or set its position below. Each widget explains what it puts on screen.
        </p>
        {#each WIDGET_KEYS as key (key)}
          {@const w = config.widgets[key]}
          <fieldset class="widget-row">
            <legend>
              <label>
                <input
                  type="checkbox"
                  data-testid="visible-{key}"
                  checked={w.visible}
                  onchange={(e) => setVisible(key, e.currentTarget.checked)}
                />
                {key}
              </label>
              <HelpTip text={FIELD_HELP.visible} label="the {key} visibility toggle" testid="help-visible-{key}" />
            </legend>
            <!-- The widget's human name + what it puts on screen. Always visible
                 (not behind the tip) because "what IS this widget" is the question
                 a new broadcaster has before any individual knob. -->
            <p class="widget-blurb" data-testid="blurb-{key}">
              <strong>{WIDGET_HELP[key].title}</strong>
              {WIDGET_HELP[key].summary}
            </p>
            <div class="grid4">
              {#each ['x', 'y', 'w', 'h'] as field (field)}
                <label class="num">
                  {field}
                  <HelpTip text={FIELD_HELP[field]} label={field} testid="help-{field}-{key}" />
                  <input
                    type="number"
                    data-testid="{field}-{key}"
                    value={w[field]}
                    {@attach numberField(
                      (n) => setField(key, field, n),
                      () => config.widgets[key][field],
                    )}
                  />
                </label>
              {/each}
              <label class="num">
                z
                <HelpTip text={FIELD_HELP.z} label="z" testid="help-z-{key}" />
                <input
                  type="number"
                  data-testid="z-{key}"
                  value={w.z}
                  {@attach numberField((n) => setField(key, 'z', n), () => config.widgets[key].z)}
                />
              </label>
            </div>
            {#if rendersPlate(key)}
              <!-- #145: how see-through this widget's background plate is. Scales the
                   three plate tokens together (AllView's plateVars); the text, bars and
                   borders drawn on top are deliberately untouched - this is the plate,
                   not element opacity. Only the widgets that paint a plate get it. -->
              <label class="checkline plate-row">
                plate opacity
                <HelpTip
                  text={FIELD_HELP.plateAlpha}
                  label="plate opacity"
                  testid="help-plate-alpha-{key}"
                />
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  data-testid="plate-alpha-{key}"
                  value={w.plateAlpha}
                  oninput={(e) => setField(key, 'plateAlpha', Number(e.currentTarget.value))}
                />
                <span class="plate-value" data-testid="plate-alpha-value-{key}"
                  >{Number(w.plateAlpha).toFixed(2)}</span
                >
              </label>
            {/if}
            {#if rendersText(key)}
              <!-- #188 / #480: text size in percent. Each value resizes the widget from its
                   100 geometry (overlay-config rule 41) and applies at once, like the
                   plate-opacity slider (rule 44a). -->
              <label class="checkline text-scale-row">
                text size
                <HelpTip text={FIELD_HELP.textScale} label="text size" testid="help-text-scale-{key}" />
                <input
                  type="range"
                  min={TEXT_SCALE_MIN}
                  max={TEXT_SCALE_MAX}
                  step={TEXT_SCALE_STEP}
                  data-testid="text-scale-{key}"
                  value={w.textScale}
                  oninput={(e) => setTextScale(key, Number(e.currentTarget.value))}
                />
                <span class="text-scale-value" data-testid="text-scale-value-{key}">{w.textScale}%</span>
              </label>
            {/if}
            {#if widgetSupportsAutoHide(key)}
              <label class="checkline">
                <input
                  type="checkbox"
                  data-testid="hide-idle-{key}"
                  checked={w.hideWhenIdle}
                  onchange={(e) => setHideWhenIdle(key, e.currentTarget.checked)}
                />
                Hide when idle
                <HelpTip text={FIELD_HELP.hideWhenIdle} label="hide when idle" testid="help-hide-idle-{key}" />
              </label>
            {/if}
            {#if key === 'battle'}
              <!-- #204: how long an ended battle stays up before the box goes idle, so a
                   producer flickering at its battle threshold doesn't blink the box. -->
              <label class="num">
                exit grace secs
                <HelpTip
                  text={FIELD_HELP.idleGraceSeconds}
                  label="exit grace seconds"
                  testid="help-idle-grace-{key}"
                />
                <input
                  type="number"
                  min="0"
                  max="30"
                  step="1"
                  data-testid="idle-grace-{key}"
                  value={w.idleGraceSeconds}
                  {@attach numberField(
                    (n) => setField(key, 'idleGraceSeconds', normalizeGraceSeconds(n, 0)),
                    () => config.widgets[key].idleGraceSeconds,
                  )}
                />
              </label>
              <!-- #447: hide the battle box while the producer shows a replay (rule 72). -->
              <label class="checkline">
                <input
                  type="checkbox"
                  data-testid="hide-replay-{key}"
                  checked={w.hideDuringReplay === true}
                  onchange={(e) => setField(key, 'hideDuringReplay', e.currentTarget.checked)}
                />
                Hide during replay
                <HelpTip text={FIELD_HELP.hideDuringReplay} label="hide during replay" testid="help-hide-replay-{key}" />
              </label>
            {/if}
            {#if isLowerThird(key)}
              <!-- Lower-third fire behavior: `dwell` shows on each camera cut then
                   auto-hides after N seconds; `persistent` stays while the subject
                   is on camera. Dwell seconds only applies in dwell mode. -->
              <div class="row trigger-row">
                <label class="num">
                  trigger
                  <HelpTip text={FIELD_HELP.trigger} label="trigger" testid="help-trigger-{key}" />
                  <select
                    data-testid="trigger-{key}"
                    value={w.trigger}
                    onchange={(e) => setTrigger(key, e.currentTarget.value)}
                  >
                    <option value="dwell">dwell</option>
                    <option value="persistent">persistent</option>
                  </select>
                </label>
                <label class="num">
                  dwell secs
                  <HelpTip text={FIELD_HELP.dwellSeconds} label="dwell seconds" testid="help-dwell-{key}" />
                  <input
                    type="number"
                    min="1"
                    step="1"
                    data-testid="dwell-{key}"
                    value={w.dwellSeconds}
                    disabled={w.trigger !== 'dwell'}
                    {@attach numberField(
                      (n) => n > 0 && setDwellSeconds(key, n),
                      () => config.widgets[key].dwellSeconds,
                    )}
                  />
                </label>
              </div>
            {/if}
            {#if key === 'updates' || key === 'info'}
              <!-- #27 / #62: how long each race update card (rule 50) or info line (rule 52)
                   stays up, 2-60 s. A value outside the range is refused and the stored one
                   kept (rule 44b). -->
              <label class="num">
                dwell secs
                <HelpTip
                  text={key === 'info' ? FIELD_HELP.infoDwellSeconds : FIELD_HELP.updatesDwellSeconds}
                  label="dwell seconds"
                  testid="help-dwell-{key}"
                />
                <input
                  type="number"
                  min={RANGED_DWELL_MIN}
                  max={RANGED_DWELL_MAX}
                  step="0.5"
                  data-testid="dwell-{key}"
                  value={w.dwellSeconds}
                  {@attach numberField(
                    (n) => n >= RANGED_DWELL_MIN && n <= RANGED_DWELL_MAX && setDwellSeconds(key, n),
                    () => config.widgets[key].dwellSeconds,
                  )}
                />
              </label>
            {/if}
            {#if key === 'weather' || key === 'info'}
              <!-- #208: the temperature display unit; the producer sends °C (rules 54, 56-57). -->
              <label class="checkline">
                <input
                  type="checkbox"
                  data-testid="temp-f-{key}"
                  checked={w.tempUnit === 'f'}
                  onchange={(e) => setTempUnit(key, e.currentTarget.checked)}
                />
                Temperature in °F
                <HelpTip text={FIELD_HELP.tempUnit} label="temperature in °F" testid="help-temp-f-{key}" />
              </label>
            {/if}
            {#if key === 'info'}
              <!-- #208: whether the weather joins the rotation as one more line (rule 57). -->
              <label class="checkline">
                <input
                  type="checkbox"
                  data-testid="weather-card-info"
                  checked={w.weatherCard === true}
                  onchange={(e) => setWeatherCard(e.currentTarget.checked)}
                />
                Weather card
                <HelpTip text={FIELD_HELP.weatherCard} label="weather card" testid="help-weather-card-info" />
              </label>
              <!-- #62: the broadcaster's own info lines (rule 53). -->
              <div class="info-lines">
                <span class="info-lines__title">
                  info lines
                  <HelpTip text={FIELD_HELP.infoLines} label="info lines" testid="help-info-lines" />
                </span>
                <ul class="logo-list">
                  {#each w.lines as line, i (i)}
                    <li>
                      <input
                        type="text"
                        maxlength={INFO_LINE_MAX_LENGTH}
                        aria-label="info line {i + 1}"
                        data-testid="info-line-{i}"
                        value={line}
                        {@attach infoLineField(i)}
                      />
                      <button
                        type="button"
                        aria-label="remove info line {i + 1}"
                        data-testid="info-line-remove-{i}"
                        onclick={() => removeInfoLine(i)}
                      >✕</button>
                    </li>
                  {/each}
                </ul>
                <div class="info-lines__add">
                  <input
                    type="text"
                    maxlength={INFO_LINE_MAX_LENGTH}
                    placeholder="New line (e.g. a sponsor)"
                    aria-label="new info line"
                    data-testid="info-line-new"
                    bind:value={newInfoLine}
                  />
                  <button
                    type="button"
                    data-testid="info-line-add"
                    disabled={w.lines.length >= INFO_LINES_MAX}
                    onclick={addInfoLine}
                  >Add</button>
                </div>
              </div>
            {/if}
            {#if key === 'qualifying'}
              <!-- #22-only: which session modes the timing bar dwells on every
                   camera cut, and whether the producer-flagged class-best lap fires
                   the "fastest lap" flash independent of those modes. -->
              <fieldset class="modes-row">
                <legend>
                  fires on cut in
                  <HelpTip text={FIELD_HELP.modes} label="fires on cut in" testid="help-modes-{key}" />
                </legend>
                {#each MODE_OPTIONS as mode (mode)}
                  <label class="checkline">
                    <input
                      type="checkbox"
                      data-testid="mode-{key}-{mode}"
                      checked={w.modes?.includes(mode)}
                      onchange={(e) => setMode(key, mode, e.currentTarget.checked)}
                    />
                    {mode}
                  </label>
                {/each}
              </fieldset>
              <label class="checkline">
                <input
                  type="checkbox"
                  data-testid="fire-class-best-{key}"
                  checked={w.fireOnClassBest}
                  onchange={(e) => setFireOnClassBest(key, e.currentTarget.checked)}
                />
                Fire on class-best lap
                <HelpTip
                  text={FIELD_HELP.fireOnClassBest}
                  label="fire on class-best lap"
                  testid="help-fire-class-best-{key}"
                />
              </label>
            {/if}
            {#if key === 'tower'}
              <!-- #28-only: how the standings tower lays out a multi-class field.
                   `inline` keeps one overall-order list, each row badged with its
                   class position; `grouped` splits into per-class sections (registry
                   order) with positions restarting per class. -->
              <label class="num class-display-row">
                class display
                <HelpTip text={FIELD_HELP.classDisplay} label="class display" testid="help-class-display-{key}" />
                <select
                  data-testid="class-display-{key}"
                  value={w.classDisplay}
                  onchange={(e) => setClassDisplay(key, e.currentTarget.value)}
                >
                  <option value="inline">inline</option>
                  <option value="grouped">grouped</option>
                </select>
              </label>
              <!-- #28 follow-on: which additive per-vehicle metrics the tower surfaces —
                   the interval-to-ahead column plus pit / tire / fuel indicators. The
                   producer must supply the underlying fields (interval_ahead / pit_stops /
                   in_pit / tire_compound / tire_wear / fuel). -->
              <fieldset class="modes-row">
                <legend>tower metrics shown</legend>
                {#each TOWER_METRIC_FIELDS as field (field)}
                  <label class="checkline">
                    <input
                      type="checkbox"
                      data-testid="tower-metric-{key}-{field}"
                      checked={w.towerMetrics?.[field] === true}
                      onchange={(e) => setTowerMetric(key, field, e.currentTarget.checked)}
                    />
                    {METRIC_LABEL[field]?.text ?? field}
                    <HelpTip
                      text={TOWER_METRIC_HELP[field]}
                      label={METRIC_LABEL[field]?.help ?? `the ${field} column`}
                      testid="help-tower-metric-{key}-{field}"
                    />
                  </label>
                {/each}
              </fieldset>
              <!-- ADR 0003 tower-only: overflow — pinned rows + cycling window. When the
                   field exceeds the tower's height, pin the top N (+ the on-camera car) and
                   cycle the rest a page at a time. See .ai/spec/what/tower-overflow.md. -->
              <label class="checkline">
                <input
                  type="checkbox"
                  data-testid="cycle-enabled-{key}"
                  checked={w.cycle?.enabled === true}
                  onchange={(e) => setCycleField(key, 'enabled', e.currentTarget.checked)}
                />
                Cycle overflow rows
                <HelpTip
                  text={FIELD_HELP.cycleEnabled}
                  label="cycle overflow rows"
                  testid="help-cycle-enabled-{key}"
                />
              </label>
              <label class="num">
                max rows
                <HelpTip text={FIELD_HELP.maxRows} label="max rows" testid="help-max-rows-{key}" />
                <input
                  type="text"
                  data-testid="max-rows-{key}"
                  value={w.maxRows}
                  onchange={(e) => setMaxRows(key, e.currentTarget.value)}
                />
              </label>
              <label class="num">
                seconds per page
                <HelpTip
                  text={FIELD_HELP.perPageSeconds}
                  label="seconds per page"
                  testid="help-per-page-seconds-{key}"
                />
                <input
                  type="number"
                  min="1"
                  step="1"
                  data-testid="per-page-seconds-{key}"
                  value={w.cycle?.perPageSeconds}
                  {@attach numberField(
                    (n) => n > 0 && setCycleField(key, 'perPageSeconds', n),
                    () => config.widgets[key].cycle?.perPageSeconds,
                  )}
                />
              </label>
              <label class="num">
                pin top N
                <HelpTip text={FIELD_HELP.pinTop} label="pin top N" testid="help-pin-top-{key}" />
                <input
                  type="number"
                  min="0"
                  step="1"
                  data-testid="pin-top-{key}"
                  value={w.cycle?.pinTop}
                  {@attach numberField(
                    (n) => n >= 0 && setCycleField(key, 'pinTop', Math.floor(n)),
                    () => config.widgets[key].cycle?.pinTop,
                  )}
                />
              </label>
              <label class="num class-display-row">
                pin scope
                <HelpTip text={FIELD_HELP.pinScope} label="pin scope" testid="help-pin-scope-{key}" />
                <select
                  data-testid="pin-scope-{key}"
                  value={w.cycle?.pinScope}
                  onchange={(e) => setCycleField(key, 'pinScope', e.currentTarget.value)}
                >
                  <option value="overall">overall</option>
                  <option value="class">class</option>
                </select>
              </label>
              <label class="checkline">
                <input
                  type="checkbox"
                  data-testid="pin-subject-{key}"
                  checked={w.cycle?.pinSubject === true}
                  onchange={(e) => setCycleField(key, 'pinSubject', e.currentTarget.checked)}
                />
                Keep the on-camera car pinned
                <HelpTip
                  text={FIELD_HELP.pinSubject}
                  label="keep the on-camera car pinned"
                  testid="help-pin-subject-{key}"
                />
              </label>
            {/if}
            {#if key === 'onboard'}
              <!-- #26-only: the display unit for the HUD's speed readout. The producer
                   emits canonical km/h; check to display mph (the widget converts). -->
              <label class="checkline">
                <input
                  type="checkbox"
                  data-testid="speed-mph-{key}"
                  checked={w.speedUnit === 'mph'}
                  onchange={(e) => setSpeedUnit(key, e.currentTarget.checked)}
                />
                Speed in mph
                <HelpTip text={FIELD_HELP.speedUnit} label="speed in mph" testid="help-speed-mph-{key}" />
              </label>
              <!-- #26-only: which on-camera driver/vehicle identity fields the HUD
                   shows (each toggled independently). number/make/model come from the
                   additive vehicle spec fields; the producer must supply them. -->
              <fieldset class="modes-row">
                <legend>driver info shown</legend>
                {#each DRIVER_INFO_FIELDS as field (field)}
                  <label class="checkline">
                    <input
                      type="checkbox"
                      data-testid="driver-info-{key}-{field}"
                      checked={w.driverInfo?.[field] === true}
                      onchange={(e) => setDriverInfo(key, field, e.currentTarget.checked)}
                    />
                    {field}
                    <HelpTip
                      text={DRIVER_INFO_HELP[field]}
                      label="the {field} field"
                      testid="help-driver-info-{key}-{field}"
                    />
                  </label>
                {/each}
              </fieldset>
              <!-- #26 + #21 hand-off: keep the driver name out of two places at once.
                   A dwell card holds the whole HUD until it wipes out; a persistent card
                   holds only the HUD's identity strip (widgets rule 24). -->
              <label class="checkline">
                <input
                  type="checkbox"
                  data-testid="wait-lower-third-{key}"
                  checked={w.waitForLowerThird === true}
                  onchange={(e) => setWaitForLowerThird(key, e.currentTarget.checked)}
                />
                Wait for driver lower-third
                <HelpTip
                  text={FIELD_HELP.waitForLowerThird}
                  label="wait for driver lower-third"
                  testid="help-wait-lower-third-{key}"
                />
              </label>
            {/if}
          </fieldset>
        {/each}
      </section>

      <section class="panel__group">
        <h2>Theme</h2>
        <!-- Overlay-wide look (overlay-config rules 58-62, ADR 0026). Only the preview stage takes
             it; this editor panel stays modern. -->
        <label class="num">
          theme
          <HelpTip text={FIELD_HELP.themePreset} label="theme" testid="help-theme-preset" />
          <select
            data-testid="theme-preset"
            value={config.theme.preset}
            onchange={(e) => setThemePreset(e.currentTarget.value)}
          >
            {#each THEME_PRESETS as value (value)}
              <option {value}>{THEME_LABELS[value]}</option>
            {/each}
          </select>
        </label>
      </section>

      <section class="panel__group">
        <h2>Driver Names</h2>
        <!-- Overlay-wide, not per widget (overlay-config rules 42-43, ADR 0038). `full` lets a
             widget grow past its `w`; the drag boxes keep showing the stored x / w. -->
        <label class="num">
          driver names
          <HelpTip text={FIELD_HELP.nameStyle} label="driver names" testid="help-name-style" />
          <select
            data-testid="name-style"
            value={config.theme.nameStyle}
            onchange={(e) => setNameStyle(e.currentTarget.value)}
          >
            {#each NAME_STYLES as value (value)}
              <option {value}>{value}</option>
            {/each}
          </select>
        </label>
      </section>

      <section class="panel__group">
        <h2>Class Tags</h2>
        <!-- Overlay-wide, not per widget (overlay-config rules 47-48, ADR 0022). -->
        <label class="num">
          class tags
          <HelpTip text={FIELD_HELP.classTags} label="class tags" testid="help-class-tags" />
          <select
            data-testid="class-tags"
            value={config.theme.classTags}
            onchange={(e) => setClassTags(e.currentTarget.value)}
          >
            {#each CLASS_TAGS_VALUES as value (value)}
              <option {value}>{value}</option>
            {/each}
          </select>
        </label>
      </section>

      <section class="panel__group" data-testid="class-colors-section">
        <h2>
          Class Colors
          <HelpTip text={FIELD_HELP.classColors} label="class colors" testid="help-class-colors" />
        </h2>
        <ul class="logo-list" data-testid="class-color-list">
          {#each Object.entries(config.theme.classColors) as [key, hex] (key)}
            <li data-testid="class-color-row-{key}">
              <span class="logo-url" data-testid="class-color-name-{key}">{key.toUpperCase()}</span>
              <input
                type="color"
                class="class-color-swatch"
                data-testid="class-color-picker-{key}"
                value={hex}
                oninput={(e) => setClassColor(key, e.currentTarget.value)}
              />
              <button
                type="button"
                aria-label="remove {key}"
                data-testid="class-color-remove-{key}"
                onclick={() => removeClassColor(key)}
              >✕</button>
            </li>
          {/each}
        </ul>
        <div class="class-color-add">
          <input
            type="text"
            data-testid="class-color-new-name"
            placeholder="Class name (e.g. GTE)"
            bind:value={newClassColorName}
          />
          <input
            type="color"
            class="class-color-swatch"
            data-testid="class-color-new-picker"
            bind:value={newClassColorHex}
          />
          <button type="button" data-testid="class-color-add" onclick={addClassColor}>Add</button>
        </div>
      </section>

      <section class="panel__group">
        <h2>Logo rotation<HelpTip text={FIELD_HELP.logoUpload} label="logo rotation" testid="help-logos" /></h2>
        <label title={serverUp ? undefined : 'Start the companion server (make dev) to upload logos'}>
          Upload image
          <input type="file" accept="image/*" data-testid="upload" multiple onchange={onUpload} disabled={!serverUp} />
        </label>

        {#if serverLogos.length}
          <p class="hint">Available on server (click to add):</p>
          <ul class="logo-list">
            {#each serverLogos as logo (logo.name)}
              <li>
                <button class="link" onclick={() => addLogoToRotation(logo.url)}>+ {logo.name}</button>
                <button
                  class="danger"
                  aria-label="delete {logo.name} from server"
                  data-testid="delete-server-logo"
                  title="Delete from server"
                  onclick={() => deleteServerLogo(logo)}
                >✕</button>
              </li>
            {/each}
          </ul>
        {/if}

        <p class="hint">In rotation:</p>
        <ol class="logo-list" data-testid="rotation-list">
          {#each config.logoRotation.images as url, i (url)}
            <li>
              <span class="logo-url">{url}</span>
              <button aria-label="up" onclick={() => moveRotation(i, -1)}>↑</button>
              <button aria-label="down" onclick={() => moveRotation(i, 1)}>↓</button>
              <button aria-label="remove" data-testid="remove-logo" onclick={() => removeFromRotation(url)}>✕</button>
            </li>
          {/each}
          {#if config.logoRotation.images.length === 0}
            <li class="hint" data-testid="rotation-empty">No images in rotation yet.</li>
          {/if}
        </ol>

        <div class="row">
          <label class="num">
            per-slot seconds
            <HelpTip text={FIELD_HELP.logoPerSlot} label="per-slot seconds" testid="help-per-slot" />
            <input
              type="number"
              min="1"
              data-testid="per-slot"
              value={config.logoRotation.perSlotSeconds}
              {@attach numberField(
                (n) => setRotation({ perSlotSeconds: n }),
                () => config.logoRotation.perSlotSeconds,
              )}
            />
          </label>
          <label class="num">
            order
            <HelpTip text={FIELD_HELP.logoOrder} label="logo order" testid="help-logo-order" />
            <select
              data-testid="order"
              value={config.logoRotation.order}
              onchange={(e) => setRotation({ order: e.currentTarget.value })}
            >
              <option value="sequential">sequential</option>
              <option value="shuffle">shuffle</option>
            </select>
          </label>
        </div>
      </section>

      <section class="panel__group" data-testid="event-section">
        <h2>Event<HelpTip text={FIELD_HELP.eventSection} label="the Event slide" testid="help-event" /></h2>
        <label>
          series name
          <HelpTip text={FIELD_HELP.eventSeries} label="series name" testid="help-event-series" />
          <input
            type="text"
            maxlength={SLIDES_TEXT_MAX_LENGTH}
            data-testid="event-series"
            value={config.slides.series}
            {@attach slidesTextField('series')}
          />
        </label>
        <label>
          round
          <HelpTip text={FIELD_HELP.eventRound} label="round" testid="help-event-round" />
          <input
            type="text"
            maxlength={SLIDES_TEXT_MAX_LENGTH}
            data-testid="event-round"
            value={config.slides.round}
            {@attach slidesTextField('round')}
          />
        </label>
        <label>
          track
          <HelpTip text={FIELD_HELP.eventTrack} label="track" testid="help-event-track" />
          <input
            type="text"
            maxlength={SLIDES_TEXT_MAX_LENGTH}
            data-testid="event-track"
            value={config.slides.track}
            {@attach slidesTextField('track')}
          />
        </label>
        <label>
          series logo
          <HelpTip text={FIELD_HELP.eventLogo} label="series logo" testid="help-event-logo" />
          <select
            data-testid="event-logo"
            value={config.slides.logo}
            onchange={(e) => setSlidesLogo(e.currentTarget.value)}
          >
            <option value="">none</option>
            {#each serverLogos as logo (logo.name)}
              <option value={logo.url}>{logo.name}</option>
            {/each}
            {#if storedLogoMissing}
              <option value={config.slides.logo}>{config.slides.logo}</option>
            {/if}
          </select>
        </label>
        <label title={serverUp ? undefined : 'Start the companion server (make dev) to upload logos'}>
          upload logo
          <HelpTip text={FIELD_HELP.eventLogoUpload} label="upload logo" testid="help-event-logo-upload" />
          <input
            type="file"
            accept="image/*"
            data-testid="event-logo-upload"
            onchange={onEventLogoUpload}
            disabled={!serverUp}
          />
        </label>
      </section>

      <!-- The Countdown section (overlay-config rule 77, ADR 0042): the two Countdown keys of
           `slides`. The series name and logo stay in the Event section. -->
      <section class="panel__group" data-testid="countdown-section">
        <h2>Countdown<HelpTip text={FIELD_HELP.countdownSection} label="the Countdown slide" testid="help-countdown" /></h2>
        <label>
          race start
          <HelpTip text={FIELD_HELP.countdownStart} label="race start" testid="help-countdown-start" />
          <!-- A partly typed value is '' with badInput set: commit nothing, so the stored start
               stays until the date and the time are complete (ADR 0042, decision 11). -->
          <input
            type="datetime-local"
            step="60"
            data-testid="countdown-start"
            value={config.slides.start}
            onchange={(e) => {
              if (!e.currentTarget.validity.badInput) {
                config = editor.setSlidesField(config, 'start', e.currentTarget.value)
              }
            }}
          />
        </label>
        <div class="row">
          <button
            data-testid="countdown-start-clear"
            disabled={!config.slides.start}
            onclick={() => (config = editor.setSlidesField(config, 'start', ''))}>clear</button
          >
          <HelpTip text={FIELD_HELP.countdownStartClear} label="clear the race start" testid="help-countdown-start-clear" />
        </div>
        <label>
          starting text
          <HelpTip text={FIELD_HELP.countdownStartedText} label="starting text" testid="help-countdown-started-text" />
          <input
            type="text"
            maxlength={SLIDES_TEXT_MAX_LENGTH}
            data-testid="countdown-started-text"
            value={config.slides.startedText}
            {@attach slidesTextField('startedText')}
          />
        </label>
      </section>

      <!-- The Schedule section (overlay-config rule 80, ADR 0044): the three Schedule keys of
           `slides`. The series name and logo stay in the Event section. -->
      <section class="panel__group" data-testid="schedule-section">
        <h2>Schedule<HelpTip text={FIELD_HELP.scheduleSection} label="the Schedule slide" testid="help-schedule" /></h2>
        <label>
          heading
          <HelpTip text={FIELD_HELP.scheduleHeading} label="schedule heading" testid="help-schedule-heading" />
          <input
            type="text"
            maxlength={SLIDES_TEXT_MAX_LENGTH}
            data-testid="schedule-heading"
            value={config.slides.scheduleHeading}
            {@attach slidesTextField('scheduleHeading')}
          />
        </label>
        <div class="info-lines info-lines--section">
          <span class="info-lines__title">
            rounds
            <HelpTip text={FIELD_HELP.scheduleRounds} label="rounds" testid="help-schedule-rounds" />
          </span>
          <ul class="logo-list">
            {#each config.slides.schedule as round, i (i)}
              <li>
                <input
                  type="text"
                  maxlength={SLIDES_TEXT_MAX_LENGTH}
                  placeholder="date"
                  aria-label="round {i + 1} date"
                  data-testid="schedule-date-{i}"
                  value={round.date}
                  {@attach scheduleField(i, 'date')}
                />
                <input
                  type="text"
                  maxlength={SLIDES_TEXT_MAX_LENGTH}
                  placeholder="track"
                  aria-label="round {i + 1} track"
                  data-testid="schedule-track-{i}"
                  value={round.track}
                  {@attach scheduleField(i, 'track')}
                />
                <button
                  type="button"
                  aria-label="remove round {i + 1}"
                  data-testid="schedule-remove-{i}"
                  onclick={() => (config = editor.removeScheduleRound(config, i))}
                >✕</button>
              </li>
            {/each}
          </ul>
          <div class="info-lines__add">
            <input
              type="text"
              maxlength={SLIDES_TEXT_MAX_LENGTH}
              placeholder="14–15 Nov"
              aria-label="new round date"
              data-testid="schedule-new-date"
              bind:value={newRoundDate}
              onkeydown={addScheduleRoundOnEnter}
            />
            <input
              type="text"
              maxlength={SLIDES_TEXT_MAX_LENGTH}
              placeholder="Monza"
              aria-label="new round track"
              data-testid="schedule-new-track"
              bind:value={newRoundTrack}
              onkeydown={addScheduleRoundOnEnter}
            />
            <button
              type="button"
              data-testid="schedule-add"
              disabled={config.slides.schedule.length >= SCHEDULE_MAX}
              onclick={addScheduleRound}
            >Add</button>
          </div>
        </div>
        <label>
          next round
          <HelpTip text={FIELD_HELP.scheduleNext} label="next round" testid="help-schedule-next" />
          <select
            data-testid="schedule-next"
            disabled={!config.slides.schedule.length}
            value={String(config.slides.scheduleNext)}
            onchange={(e) =>
              (config = editor.setSlidesField(config, 'scheduleNext', Number(e.currentTarget.value)))}
          >
            {#each config.slides.schedule as round, i (i)}
              <option value={String(i + 1)}>{roundLabel(round, i)}</option>
            {/each}
            <option value={String(config.slides.schedule.length + 1)}>All rounds done</option>
          </select>
        </label>
      </section>

      <!-- The Intro section (overlay-config rule 81, ADR 0045): the two Intro keys of
           `slides`. The series name and logo stay in the Event section. -->
      <section class="panel__group" data-testid="intro-section">
        <h2>Intro<HelpTip text={FIELD_HELP.introSection} label="the Intro slide" testid="help-intro" /></h2>
        <label>
          heading
          <HelpTip text={FIELD_HELP.introHeading} label="intro heading" testid="help-intro-heading" />
          <input
            type="text"
            maxlength={SLIDES_TEXT_MAX_LENGTH}
            data-testid="intro-heading"
            value={config.slides.crewHeading}
            {@attach slidesTextField('crewHeading')}
          />
        </label>
        <div class="info-lines info-lines--section">
          <span class="info-lines__title">
            people
            <HelpTip text={FIELD_HELP.introCrew} label="people" testid="help-intro-crew" />
          </span>
          <ul class="logo-list">
            {#each config.slides.crew as person, i (i)}
              <li>
                <input
                  type="text"
                  maxlength={SLIDES_TEXT_MAX_LENGTH}
                  placeholder="role (optional)"
                  aria-label="person {i + 1} role"
                  data-testid="intro-role-{i}"
                  value={person.role}
                  {@attach crewField(i, 'role')}
                />
                <input
                  type="text"
                  maxlength={SLIDES_TEXT_MAX_LENGTH}
                  placeholder="name"
                  aria-label="person {i + 1} name"
                  data-testid="intro-name-{i}"
                  value={person.name}
                  {@attach crewField(i, 'name')}
                />
                <button
                  type="button"
                  aria-label="remove person {i + 1}"
                  data-testid="intro-remove-{i}"
                  onclick={() => (config = editor.removeCrewMember(config, i))}
                >✕</button>
              </li>
            {/each}
          </ul>
          <div class="info-lines__add">
            <input
              type="text"
              maxlength={SLIDES_TEXT_MAX_LENGTH}
              placeholder="Commentator"
              aria-label="new person role"
              data-testid="intro-new-role"
              bind:value={newCrewRole}
              onkeydown={addCrewMemberOnEnter}
            />
            <input
              type="text"
              maxlength={SLIDES_TEXT_MAX_LENGTH}
              placeholder="Name"
              aria-label="new person name"
              data-testid="intro-new-name"
              bind:value={newCrewName}
              onkeydown={addCrewMemberOnEnter}
            />
            <button
              type="button"
              data-testid="intro-add"
              disabled={config.slides.crew.length >= CREW_MAX}
              onclick={addCrewMember}
            >Add</button>
          </div>
        </div>
      </section>

      <section class="panel__group">
        <h2>Producer<HelpTip text={FIELD_HELP.producerSrc} label="the producer feed" testid="help-producer" /></h2>
        <label>
          SSE URL
          <input
            data-testid="producer-src"
            value={config.producer?.src || ''}
            oninput={(e) => (config = editor.setProducerSrc(config, e.currentTarget.value))}
            placeholder="http://localhost:8080/events"
          />
        </label>
        <!-- Rule 31: named from the RESOLVED url, not from whether the field was ever touched, so
             it covers a blank field and a profile that already carries the literal default alike.
             Distinct from the feed-status readout below (rule 29) — this states which URL is in
             effect, never whether it answers. -->
        {#if usingDefaultProducer}
          <p class="producer-default-notice" data-testid="producer-default-notice">
            This still points at the bundled demo producer’s address, {DEFAULT_SRC} — not your
            own. Enter your producer’s real address above.
          </p>
        {/if}
        <!-- Beside the URL field, deliberately NOT beside the header's server line: adjacency is
             what makes one readout readable as the other (rule 29). role="status" (rule 34) makes
             every transition an accessible live-region announcement; tabindex="-1" (rule 35) makes
             it a valid programmatic focus target without joining the tab order on its own. -->
        <span
          class="feed-status feed-status--{feedStatus}"
          data-testid="feed-status"
          role="status"
          tabindex="-1"
          bind:this={feedStatusEl}
          >{FEED_TEXT[feedStatus]}</span
        >
        <!-- Rule 30: rendered only while the feed is not connected, and a sibling of the ⓘ rather
             than its parent — HelpTip is itself a <button>. -->
        {#if feedNotConnected}
          <span class="feed-reconnect">
            <button type="button" data-testid="feed-reconnect" onclick={reconnectFeed}
              >Reconnect</button
            >
            <HelpTip
              text={FIELD_HELP.feedReconnect}
              label="the Reconnect button"
              testid="help-reconnect"
            />
          </span>
        {/if}
      </section>

      <section class="panel__group">
        <h2>OBS Browser Source URL<HelpTip text={FIELD_HELP.obsUrl} label="the Browser Source URL" testid="help-obs-url" /></h2>
        <button
          type="button"
          class="obs-url"
          data-testid="obs-url"
          title="Click to copy"
          onclick={copyObsUrl}
        >{obsUrl}</button>
        <span class="copy-hint" data-testid="copy-hint">{copied ? 'Copied to clipboard ✓' : 'Click the URL to copy'}</span>
      </section>
    </aside>
  </div>
</div>

<style>
  .config {
    /* Rule 76: one fixed bar height, shared with the sticky preview's offset. */
    --save-bar-h: 3.5rem;
    min-height: 100vh;
    background: #12151c;
    color: #e7ecf3;
    font-family: var(--bc-font-ui, system-ui, sans-serif);
  }
  /* Border-box everywhere so full-width inputs (padding + border) never spill past
     their container's right edge. */
  .config :global(*) {
    box-sizing: border-box;
    /* A control that the browser scrolls into view (focus, find) stops below the sticky bar. */
    scroll-margin-top: calc(var(--save-bar-h) + 0.5rem);
  }
  /* Rule 76: sticky above the controls and their help popovers (HelpTip z-index 20). */
  .config__bar {
    position: sticky;
    top: 0;
    z-index: 30;
    height: var(--save-bar-h);
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0 1.25rem;
    background: #12151c;
    border-bottom: 1px solid #2a3140;
  }
  /* Always-visible orientation copy. Muted and tight so it informs without
     competing with the controls in an already dense panel. */
  .widget-blurb {
    margin: 0.15rem 0 0.55rem;
    color: #9aa7ba;
    font-size: 0.74rem;
    line-height: 1.5;
  }
  .widget-blurb strong {
    display: block;
    color: #cbd5e3;
    font-size: 0.78rem;
    font-weight: 600;
  }
  .section-note {
    margin: 0 0 0.6rem;
    color: #9aa7ba;
    font-size: 0.74rem;
    line-height: 1.5;
  }
  .section-note code {
    /* The global code rule sets a near-white chip in a light OS theme. */
    background: #232a36;
    color: #cbd5e3;
    font-size: 0.72rem;
  }
  .config__bar h1 {
    flex: none;
    /* The global h1 rule sets the template's font and, in a light OS theme, a near-black colour. */
    color: inherit;
    font-family: inherit;
    white-space: nowrap;
    font-size: 1rem;
    margin: 0;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  /* The status line keeps room for a save error; the profile name gives way first. */
  .config__status {
    flex: 1 1 12rem;
    min-width: 4rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.8rem;
    color: #9aa7ba;
  }
  .config__status:focus-visible {
    outline: 1px solid #2ed9a6;
  }
  /* Rule 78: floats under the bar; the bar (sticky, so positioned) is its containing block. */
  .config__status-full {
    position: absolute;
    top: 100%;
    left: 1.25rem;
    right: 1.25rem;
    padding: 0.5rem 0.75rem;
    background: #12151c;
    border: 1px solid #2a3140;
    color: #e6edf7;
    font-size: 0.8rem;
    overflow-wrap: anywhere;
  }
  .config__save > .config__profile.config__profile--empty {
    flex-shrink: 0;
    color: #7a869a;
    font-style: italic;
  }
  .config__status--up {
    color: #2ed9a6;
  }
  /* Rule 67: the saved-or-not marker beside Save. */
  .save-state {
    align-self: center;
    font-size: 0.75rem;
    color: #9aa7ba;
  }
  .save-state--unsaved {
    color: #f5b041;
  }
  .save-note {
    font-size: 0.75rem;
    color: #f5b041;
  }
  .config__body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 380px;
    gap: 1rem;
    padding: 1rem 1.25rem;
    align-items: start;
  }
  .preview {
    position: sticky;
    top: calc(var(--save-bar-h) + 1rem);
  }
  .preview__stage {
    position: relative;
    background: repeating-conic-gradient(#1b2029 0% 25%, #171b23 0% 50%) 50% / 32px 32px;
    border: 1px solid #2a3140;
    overflow: hidden;
  }
  .preview__canvas {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: top left;
  }
  .handle {
    position: absolute;
    border: 1.5px dashed rgba(46, 217, 166, 0.9);
    background: rgba(46, 217, 166, 0.06);
    cursor: move;
  }
  /* The key-label layer (rule 65): positioned so its inline z-index lifts it over every handle,
     and transparent to presses so only the labels themselves take them. */
  .handle-labels {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  /* One 24px line in canvas px; left/top come inline from the widget's x/y. */
  .handle__label {
    position: absolute;
    height: 24px;
    line-height: 24px;
    padding: 0 8px;
    font-size: 22px;
    white-space: nowrap;
    pointer-events: auto;
    cursor: move;
    background: rgba(46, 217, 166, 0.9);
    color: #06231b;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    /* Editor chrome inside the themed preview stage: keep the modern look (rule 64). */
    text-shadow: none;
    font-style: normal;
  }
  .handle__resize {
    position: absolute;
    right: 0;
    bottom: 0;
    width: 28px;
    height: 28px;
    background: rgba(46, 217, 166, 0.9);
    cursor: nwse-resize;
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .panel__group {
    background: #171b23;
    border: 1px solid #2a3140;
    border-radius: 8px;
    padding: 0.75rem 0.9rem;
  }
  .panel__group h2 {
    font-family: inherit;
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin: 0 0 0.6rem;
    color: #9aa7ba;
  }
  label {
    display: block;
    font-size: 0.8rem;
    margin-bottom: 0.4rem;
  }
  input,
  select {
    width: 100%;
    background: #0e1118;
    border: 1px solid #2a3140;
    color: #e7ecf3;
    border-radius: 5px;
    padding: 0.3rem 0.4rem;
    font: inherit;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .grid4 {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 0.4rem;
  }
  /* min-width:0 lets these flex/grid children shrink instead of forcing the
     container wider than the panel (grid/flex items default to min-width:auto). */
  .num,
  .row > * {
    min-width: 0;
  }
  /* The save group keeps one line (so the bar keeps one height). Only the profile name
     shrinks, with an ellipsis; the other items keep their width so they never overlap. */
  .config__save {
    flex: 0 1 auto;
    min-width: 0;
    flex-wrap: nowrap;
    align-items: center;
    white-space: nowrap;
  }
  .config__save > * {
    flex: none;
  }
  .config__save > .config__profile {
    flex: 0 1 auto;
    min-width: 3rem;
    max-width: 16rem;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 600;
  }
  /* Rule 79: with an empty name the bar holds the hint and the OBS note. In a narrow window
     they wrap to up to three lines inside the same bar height; no text is cut. */
  @media (max-width: 1400px) {
    .config__save--noname > .save-note {
      white-space: normal;
      max-width: 6rem;
      line-height: 1.2;
    }
  }
  .num {
    font-size: 0.7rem;
    text-transform: uppercase;
  }
  button {
    background: #232b39;
    border: 1px solid #354057;
    color: #e7ecf3;
    border-radius: 5px;
    padding: 0.35rem 0.7rem;
    cursor: pointer;
    font: inherit;
  }
  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  button.link {
    flex: 1;
    background: none;
    border: none;
    color: #2ed9a6;
    padding: 0.1rem 0;
    text-align: left;
  }
  button.danger {
    padding: 0.1rem 0.4rem;
    color: #ff8a8a;
    border-color: #5a2a2a;
    background: #241a1a;
  }
  .widget-row {
    min-width: 0;
    border: 1px solid #2a3140;
    border-radius: 6px;
    padding: 0.4rem 0.6rem 0.6rem;
    margin-bottom: 0.6rem;
  }
  .widget-row legend {
    text-transform: uppercase;
    font-size: 0.8rem;
  }
  /* Keep the visibility checkbox, the widget name and its help tip on one line.
     A bare <legend> lays its children out as block flow, which dropped the tip
     onto a line of its own and pushed the checkbox above the name. */
  .widget-row > legend {
    display: flex;
    align-items: center;
    gap: 0.1rem;
  }
  .widget-row > legend > label {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .checkline {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin: 0.5rem 0 0;
    font-size: 0.72rem;
    color: #9aa7ba;
  }
  .checkline input {
    width: auto;
  }
  /* The slider takes the spare width; the readout keeps a fixed, tabular column so
     dragging it does not shuffle the row. */
  .plate-row input[type='range'],
  .text-scale-row input[type='range'] {
    flex: 1;
    padding: 0;
  }
  .text-scale-value {
    min-width: 2.8rem;
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: #e7ecf3;
  }
  .plate-value {
    min-width: 2.2rem;
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: #e7ecf3;
  }
  .trigger-row {
    margin-top: 0.5rem;
  }
  .class-display-row {
    margin-top: 0.5rem;
  }
  .modes-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.15rem 0.7rem;
    margin: 0.5rem 0 0;
    padding: 0.3rem 0.5rem 0.4rem;
    border: 1px solid #2a3140;
    border-radius: 6px;
  }
  .modes-row legend {
    text-transform: uppercase;
    font-size: 0.68rem;
    color: #9aa7ba;
    letter-spacing: 0.05em;
  }
  .modes-row .checkline {
    margin: 0;
    text-transform: capitalize;
  }
  .logo-list {
    list-style: none;
    margin: 0 0 0.6rem;
    padding: 0;
    font-size: 0.78rem;
  }
  .logo-list li {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.15rem 0;
  }
  .logo-url {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .class-color-add {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .class-color-add input[type='text'] {
    flex: 1;
  }
  .info-lines {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    width: 100%;
  }
  /* In a section of its own (not a widget row) the list has the size and spacing of a label. */
  .info-lines--section {
    font-size: 0.8rem;
    margin-bottom: 0.4rem;
  }
  .info-lines .logo-list li input[type='text'],
  .info-lines__add input[type='text'] {
    flex: 1;
    min-width: 0;
  }
  .info-lines__add {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .class-color-swatch {
    flex: 0 0 auto;
    width: 2.2rem;
    height: 1.7rem;
    padding: 0.1rem;
  }
  .hint {
    color: #6f7c90;
    font-size: 0.75rem;
    margin: 0.3rem 0;
  }
  button.obs-url {
    display: block;
    width: 100%;
    text-align: left;
    word-break: break-all;
    font-family: var(--bc-font-mono, ui-monospace, monospace);
    font-size: 0.75rem;
    color: #2ed9a6;
    background: #0e1118;
    border: 1px solid #2a3140;
    padding: 0.4rem 0.5rem;
    border-radius: 5px;
    cursor: pointer;
  }
  button.obs-url:hover {
    border-color: #2ed9a6;
  }
  .copy-hint {
    display: block;
    margin-top: 0.35rem;
    font-size: 0.72rem;
    color: #6f7c90;
  }
  .producer-default-notice {
    margin: 0.35rem 0 0;
    font-size: 0.72rem;
    /* Deliberately the same neutral tone as .copy-hint, not the feed-status warning colors
       (#2ed9a6/#ff8b7a) — this states a value, not a connection failure (rule 29/31). */
    color: #6f7c90;
  }
  .feed-status {
    display: block;
    margin-top: 0.35rem;
    font-size: 0.72rem;
    color: #9aa7ba;
  }
  .feed-status--connected {
    color: #2ed9a6;
  }
  .feed-status--retrying,
  .feed-status--stopped {
    color: #ff8b7a;
  }
  .feed-reconnect {
    display: flex;
    align-items: center;
    margin-top: 0.4rem;
  }
  .feed-reconnect button {
    padding: 0.25rem 0.6rem;
    border: 1px solid #3a4354;
    border-radius: 4px;
    background: #1b2029;
    color: #cbd5e3;
    font-size: 0.72rem;
    cursor: pointer;
  }
  .feed-reconnect button:hover,
  .feed-reconnect button:focus-visible {
    border-color: #2ed9a6;
    color: #2ed9a6;
  }
</style>
