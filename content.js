/* YouTube, Udemy and HTML5 player adapter. Runs only in the tab where the user starts DubDojo. */
(function () {
  if (globalThis.__dubDojoContent) return;
  globalThis.__dubDojoContent = true;
  const {
    normalize,
    withoutSounds,
    captionSettings,
    captionColors,
    captionPosition,
    languagePair,
    matchesLanguage,
    cueAt,
    speechBlocks,
    RollingCaptions,
    PlaybackLease,
    AudioLease,
  } = DubDojoCore;
  const {
    readYouTubeCaptions,
    readYouTubeTranscript,
    openYouTubeTranscript,
    closeYouTubeTranscript,
    toggleYouTubeCaptions,
    udemyCaptionsButton,
    chooseUdemyCaptions,
    matchesScreen,
    matchingCaptionTracks,
    enableCaptionTrack,
    readTrackCaptions,
    embeddedYouTubeId,
    readTimedCaptions,
    readUdemyTranscript,
    mergeTimedCues,
    observedCaptionUrls,
    readCaptionFile,
    matchesTranscript,
  } = DubDojoCaptionSources;
  const youtube = location.origin === 'https://www.youtube.com',
    udemy = /(^|\.)udemy\.com$/.test(location.hostname),
    otherSite = !youtube && !udemy;
  const { trackWithinDuration, MAX_CUES } = DubDojoLessonCore;
  const host = document.createElement('div');
  host.id = 'dubdojo-caption-overlay';
  host.hidden = true;
  const shadow = host.attachShadow({ mode: 'closed' });
  // The addresses of these files change in every session, so one stylesheet cannot import another.
  for (const file of ['styles/overlay-tokens.css', 'styles/overlay.css']) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = chrome.runtime.getURL(file);
    shadow.append(link);
  }
  // Fonts declared inside a shadow tree are ignored, so the font belongs to the document.
  let fontData = null;
  async function addFont(target, FontFace) {
    try {
      fontData ??= fetch(chrome.runtime.getURL('assets/IBMPlexSans-Regular.ttf')).then((response) =>
        response.arrayBuffer(),
      );
      target.fonts.add(new FontFace('DubDojo Plex', await fontData));
    } catch {
      /* The system font is used instead. */
    }
  }
  void addFont(document, globalThis.FontFace);
  const box = document.createElement('section');
  box.className = 'caption';
  const copy = document.createElement('div');
  copy.setAttribute('aria-live', 'polite');
  const grip = document.createElement('button');
  grip.type = 'button';
  grip.className = 'grip';
  const original = document.createElement('span'),
    translated = document.createElement('span');
  original.className = 'original';
  original.lang = 'en';
  translated.className = 'translated';
  translated.lang = 'ru';
  copy.append(original, translated);
  // Moves the subtitles to a small window that stays above other tabs and programs.
  const float = document.createElement('button');
  float.type = 'button';
  float.className = 'float';
  float.hidden = !globalThis.documentPictureInPicture;
  let floating = null;
  // Shown while the video waits for a phrase that is not ready yet.
  const progress = document.createElement('div');
  progress.className = 'progress';
  progress.hidden = true;
  progress.setAttribute('role', 'progressbar');
  const progressText = document.createElement('span'),
    progressBar = document.createElement('i');
  progress.append(progressText, progressBar);
  box.append(copy, progress, float, grip);
  shadow.append(box);
  let running = false,
    voice = false,
    synchronized = false,
    session = null,
    lastPing = 0,
    startPath = '',
    sourceLanguage = 'en',
    uiLanguage = 'en';
  let video = null,
    lease = null,
    audio = null,
    interval = null,
    observer = null,
    debounce = null,
    panelPort = null;
  let seq = 0,
    lastKey = '',
    diagnosticKey = '',
    receivedLiveCue = false;
  let rolling = false,
    phrases = new RollingCaptions(),
    phraseAt = 0;
  let suppliedTrack = null,
    track = null,
    timed = true,
    prepared = null,
    started = false;
  let hiddenTrack = null,
    captionRequest = null;
  let playerChoices = [],
    selectedPlayer = null,
    selectedSource = '';
  let originalLevel = 0,
    liveAudioActive = false;
  // Voice-over with known timestamps: the video plays on and waits only when the voice falls behind.
  let plan = null,
    planAt = 0,
    speaking = false,
    spokenLine = null,
    catching = false,
    voiceFrom = 0,
    voiceSeconds = 0,
    quietUntil = 0;
  const MAX_DELAY = 5,
    SLOWEST = 0.75,
    SEEK_QUIET_MS = 350;
  // Phrases that the panel has translated and voiced, by their start time.
  const ready = new Set();
  // One wait at the start or after a seek prepares several phrases. Then the supply is kept ahead.
  let fill = null,
    askedFrom = -1;
  const START_SECONDS = 15,
    START_LINES = 4,
    AHEAD_SECONDS = 90,
    AHEAD_LINES = 8;
  // Voice-over without timestamps: lines that appeared while the voice was busy.
  let waitingLines = [],
    phraseCount = 0,
    progressPercent = null,
    brief = false;
  // The next video stays silent until its translation starts.
  let carried = null,
    carriedPlace = null;
  // Usual time to prepare one phrase, in milliseconds. Measured as phrases become ready.
  let usualPhrase = 1500;
  // '' not asked yet, 'open' by the user, 'opened' by DubDojo, 'done' when it is no longer needed.
  let transcript = '',
    transcriptDeadline = 0,
    transcriptLanguage = '',
    captionsAsked = false,
    captionsTurnedOn = false,
    captionsPending = false,
    captionsSince = Infinity,
    captionsBefore = '',
    proofs = 0;
  let overlay = captionSettings(),
    hasCaption = false,
    drag = null;
  const inset = 8;
  async function notify(message) {
    const lesson = session;
    try {
      await chrome.runtime.sendMessage({ ...message, session: lesson });
    } catch {
      // Chrome can invalidate the extension context synchronously on update.
      await Promise.resolve();
      if (running && session === lesson) stop();
    }
  }
  function appearance(value) {
    const settings = captionSettings(value);
    if (
      drag &&
      (!settings.overlay ||
        settings.position?.x !== drag.previous?.x ||
        settings.position?.y !== drag.previous?.y)
    )
      finishDrag(false);
    overlay = settings;
    box.setAttribute('data-font', settings.font);
    box.style.setProperty('--caption-size', settings.size + 'px');
    box.style.setProperty('--caption-background-strength', 100 - settings.transparency + '%');
    const color = captionColors[settings.color].css;
    if (color) box.style.setProperty('--caption-color', color);
    else box.style.removeProperty('--caption-color');
    original.hidden = !settings.original;
    showCaption(hasCaption);
  }
  function diagnostics(player, captions) {
    if (captions === 'waiting' && receivedLiveCue) captions = 'gap';
    const embed =
      otherSite && (!player || ['waiting', 'waiting-track'].includes(captions)) ? embeddedYouTubeId() : '';
    const key = player + ':' + captions + ':' + embed;
    if (key === diagnosticKey) return;
    diagnosticKey = key;
    void notify({ type: 'DD_DIAGNOSTICS', player, captions, embed });
  }
  function place() {
    if (!running || !video || host.hidden || floating) return;
    const parent =
      (document.fullscreenElement?.tagName !== 'VIDEO' && document.fullscreenElement) || document.body;
    if (host.parentNode !== parent) parent.append(host);
    const r = video.getBoundingClientRect();
    const width = Math.max(0, Math.min(560, r.width - 24, window.innerWidth - 2 * inset));
    host.style.width = width + 'px';
    const range = travel(width);
    const position =
      overlay.position ||
      positionAt(r.left + (r.width - width) / 2, r.bottom - host.offsetHeight - 42, range);
    host.style.left = inset + position.x * range.x + 'px';
    host.style.top = inset + position.y * range.y + 'px';
  }
  function travel(width = host.offsetWidth) {
    return {
      x: Math.max(0, window.innerWidth - width - 2 * inset),
      y: Math.max(0, window.innerHeight - host.offsetHeight - 2 * inset),
    };
  }
  function positionAt(left, top, range = travel()) {
    return captionPosition({
      x: range.x ? (left - inset) / range.x : (overlay.position?.x ?? 0),
      y: range.y ? (top - inset) / range.y : (overlay.position?.y ?? 0),
    });
  }
  function showCaption(visible) {
    hasCaption = visible;
    const waiting = !!lease?.owned && !brief;
    const late = waiting && progressPercent === null;
    progress.hidden = !waiting;
    progressBar.hidden = !!late;
    if (late) {
      progressText.textContent = DubDojoLocale.translate(uiLanguage, 'Голос догоняет видео…');
      progress.setAttribute('aria-label', progressText.textContent);
      progress.removeAttribute('aria-valuenow');
    }
    copy.hidden = !overlay.overlay || !(visible || drag);
    // The wait is explained even when subtitles are switched off.
    host.hidden = !waiting && copy.hidden;
    if (!host.hidden) place();
  }
  function savePosition() {
    void notify({ type: 'DD_CAPTION_POSITION', position: overlay.position });
  }
  function finishDrag(commit) {
    if (!drag) return;
    const { pointer, previous, moved } = drag;
    drag = null;
    if (grip.hasPointerCapture(pointer)) grip.releasePointerCapture(pointer);
    if (commit && moved) savePosition();
    else overlay.position = previous;
    showCaption(hasCaption);
  }
  grip.addEventListener('pointerdown', (event) => {
    if (host.hidden || drag || event.button !== 0) return;
    const { left, top } = host.getBoundingClientRect();
    drag = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left,
      top,
      previous: overlay.position,
      moved: false,
    };
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.pointer) return;
    const x = event.clientX - drag.x,
      y = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(x, y) < 3) return;
    drag.moved = true;
    overlay.position = positionAt(drag.left + x, drag.top + y);
    place();
  });
  for (const [event, commit] of [
    ['pointerup', true],
    ['pointercancel', false],
    ['lostpointercapture', false],
  ]) {
    grip.addEventListener(event, (input) => {
      if (input.pointerId === drag?.pointer) finishDrag(commit);
    });
  }
  // Otherwise Chrome can start its own drag and cancel the pointer.
  for (const event of ['mousedown', 'dragstart'])
    grip.addEventListener(event, (input) => input.preventDefault());
  grip.addEventListener('click', (event) => event.stopPropagation());
  float.addEventListener('click', async (event) => {
    event.stopPropagation();
    const lesson = session;
    let opened;
    try {
      opened = await documentPictureInPicture.requestWindow({ width: 560, height: 150 });
    } catch {
      return;
    }
    if (!running || session !== lesson) {
      opened.close();
      return;
    }
    finishDrag(false);
    floating = opened;
    opened.document.title = 'DubDojo';
    opened.document.body.style.cssText = 'margin:0;background:#0b0e14';
    host.removeAttribute('style');
    host.setAttribute('data-floating', '');
    opened.document.body.append(host);
    void addFont(opened.document, opened.FontFace);
    opened.addEventListener('pagehide', () => {
      if (floating === opened) dock();
    });
  });
  function dock() {
    const opened = floating;
    if (!opened) return;
    floating = null;
    host.removeAttribute('data-floating');
    host.remove();
    opened.close();
    place();
  }
  grip.addEventListener('keydown', (event) => {
    const offset = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[
      event.key
    ];
    if (!offset || host.hidden || drag) return;
    event.preventDefault();
    event.stopPropagation();
    const { left, top } = host.getBoundingClientRect();
    overlay.position = positionAt(left + offset[0], top + offset[1]);
    place();
    savePosition();
  });
  function showProgress(percent) {
    const label = DubDojoLocale.translate(uiLanguage, 'Готовим перевод… {0}%', percent);
    if (progressText.textContent !== label) progressText.textContent = label;
    progress.setAttribute('aria-label', label);
    progressPercent = percent;
    progress.setAttribute('aria-valuenow', String(percent));
    progressBar.style.width = percent + '%';
    showCaption(hasCaption);
  }
  // Stops the picture at once. The reason appears only if the wait is noticeable.
  function freeze() {
    brief = true;
    lease.pause();
  }
  function hold(percent) {
    brief = false;
    lease.pause();
    if (percent === undefined) progressPercent = null;
    else showProgress(percent);
    showCaption(hasCaption);
  }
  function goOn() {
    if (!lease?.owned) return;
    lease.release();
    brief = false;
    progressPercent = null;
    showCaption(hasCaption);
  }
  function reset() {
    seq++;
    fill = null;
    // The panel drops unfinished phrases, so the next list is sent again.
    askedFrom = -1;
    catching = false;
    waitingLines = [];
    lastKey = '';
    speaking = false;
    lease?.release();
    brief = false;
    progressPercent = null;
    showCaption(false);
    void notify({ type: 'DD_RESET' });
  }
  function onSeek() {
    if (!running) return;
    phrases.clear(readCaptions().text);
    reset();
    spokenLine = null;
    ready.clear();
    askedFrom = -1;
    // Moving through the video must not start a piece of a phrase at every step.
    // The picture waits there, so no phrase passes before its translation.
    if (voice) {
      if (plan) freeze();
      quietUntil = Date.now() + SEEK_QUIET_MS;
      setTimeout(scan, SEEK_QUIET_MS + 20);
    }
    scan();
  }
  function onPause() {
    reportPosition();
    if (!running || !voice) return;
    // An interrupted phrase is read again from its beginning.
    const interrupted = speaking && plan ? plan.indexOf(spokenLine) : -1;
    reset();
    if (interrupted >= 0) spokenLine = plan[interrupted - 1] ?? null;
  }
  function onPlay() {
    scan();
  }
  function onRate() {
    lease?.changed();
  }
  function onEnded() {
    if (speaking) {
      reportPosition(true);
      return;
    }
    reportPosition(true);
    reset();
  }
  function reportPosition(ended = false) {
    if (running && video && Number.isFinite(video.currentTime))
      void notify({ type: 'DD_POSITION', position: video.currentTime, ended });
  }
  function afterSeek() {
    reportPosition();
    scan();
  }
  function onVolume() {
    audio?.changed();
    // Players can reset muted when playback starts, seeks or resumes.
    if (audio && originalLevel === 0 && !video.muted) audio.mute();
  }
  // YouTube can reload the stream after a seek and turn the sound on.
  // Chrome drops the volumechange event of a reloaded player, so check the player itself.
  function keepOriginalLevel() {
    if (running && audio && liveAudioActive && originalLevel === 0 && !video.muted) audio.mute();
  }
  function onLoaded() {
    if (running && audio && liveAudioActive) audio.setLevel(originalLevel);
    onSeek();
  }
  // Chrome slows timers in a background tab, but the player keeps reporting its time.
  function onTime() {
    place();
    if (document.hidden) scan();
    else keepOriginalLevel();
  }
  const playerEvents = {
    ratechange: onRate,
    seeking: onSeek,
    loadedmetadata: onLoaded,
    playing: keepOriginalLevel,
    emptied: onSeek,
    pause: onPause,
    play: onPlay,
    timeupdate: onTime,
    ended: onEnded,
    seeked: afterSeek,
  };
  function listen(attach) {
    const method = attach ? 'addEventListener' : 'removeEventListener';
    for (const [event, handler] of Object.entries(playerEvents)) video?.[method](event, handler);
  }
  function detach() {
    listen(false);
    video?.removeEventListener('volumechange', onVolume);
    audio?.release();
    if (hiddenTrack?.mode === 'hidden') hiddenTrack.mode = 'disabled';
    hiddenTrack = null;
  }
  function bind(next) {
    reset();
    if (!running) return;
    detach();
    dropMute();
    dropPlace();
    spokenLine = null;
    receivedLiveCue = false;
    plan = null;
    ready.clear();
    askedFrom = -1;
    planAt = 0;
    transcript = '';
    transcriptLanguage = '';
    video = next;
    lease = video ? new PlaybackLease(video) : null;
    audio = video ? new AudioLease(video) : null;
    liveAudioActive = !!video && voice && originalLevel === 0;
    if (liveAudioActive) applyOriginalLevel();
    listen(true);
  }
  function carryMute() {
    if (!voice || originalLevel !== 0 || !audio) return;
    dropMute();
    const held = audio,
      player = video;
    audio = null;
    const guard = setInterval(() => {
      if (!player.muted) held.mute();
    }, 100);
    const expire = () => {
      // An ad can run for a while before the new video is found.
      if (running && !video) carried.timer = setTimeout(expire, 2000);
      else dropMute();
    };
    carried = { held, guard, timer: setTimeout(expire, 10000) };
  }
  // Another video starts at once, but the panel needs a moment to connect. The picture waits for it.
  function carryPlace() {
    if (!voice || suppliedTrack || (youtube && !new URLSearchParams(location.search).get('v'))) return;
    dropPlace();
    const path = videoPath(),
      until = Date.now() + 6000;
    let held = null;
    const guard = setInterval(() => {
      const player = document.querySelector(youtube ? '#movie_player video' : 'video');
      if (Date.now() > until || videoPath() !== path) {
        dropPlace();
        return;
      }
      if (held?.video !== player) {
        held?.release();
        held = player ? new PlaybackLease(player) : null;
      }
      if (showingAd()) held?.release();
      else held?.pause();
    }, 50);
    carriedPlace = { guard, release: () => held?.release() };
  }
  function dropPlace() {
    if (!carriedPlace) return;
    const { guard, release } = carriedPlace;
    carriedPlace = null;
    clearInterval(guard);
    release();
  }
  function dropMute() {
    if (!carried) return;
    const { held, guard, timer } = carried;
    carried = null;
    clearInterval(guard);
    clearTimeout(timer);
    held.release();
  }
  function applyOriginalLevel() {
    audio.setLevel(originalLevel);
    video.addEventListener('volumechange', onVolume);
  }
  function setOriginalLevel(level) {
    originalLevel = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  }
  function findPlayer() {
    if (!otherSite) return document.querySelector(youtube ? '#movie_player video' : 'video');
    if (selectedPlayer) return selectedPlayer.isConnected ? selectedPlayer : null;
    if (playerChoices.length) return null;
    const options = Array.from(document.querySelectorAll('video')).slice(0, 50);
    if (options.length <= 1) return (selectedPlayer = options[0] || null);
    playerChoices = options;
    void notify({
      type: 'DD_PLAYERS',
      players: options.map((player, index) => ({
        index,
        label: normalize(player.getAttribute('aria-label') || player.getAttribute('title')).slice(0, 100),
        hasSourceCC: matchingCaptionTracks(player, sourceLanguage).matching.length > 0,
        duration: Number.isFinite(player.duration) ? player.duration : null,
      })),
    });
    return null;
  }
  function readCaptions() {
    if (youtube) return readYouTubeCaptions();
    if (!video) return { text: '' };
    // A disabled track has no active lines. Load it without showing a second caption.
    if (otherSite)
      hiddenTrack = enableCaptionTrack(
        video,
        matchingCaptionTracks(video, sourceLanguage).matching,
        hiddenTrack,
      );
    return readTrackCaptions(video, udemy, sourceLanguage);
  }
  const showingAd = () =>
    youtube && !!document.querySelector('#movie_player.ad-showing, #movie_player.ad-interrupting');
  const videoPath = () =>
    youtube
      ? location.pathname + '?v=' + new URLSearchParams(location.search).get('v')
      : udemy
        ? location.pathname
        : location.href;

  // Opens the YouTube transcript, so that phrases are known in advance. Returns true while it loads.
  function loadTranscript() {
    if (!youtube || suppliedTrack || transcript === 'done') return false;
    if (!transcript && !document.fullscreenElement) {
      transcript = openYouTubeTranscript();
      transcriptDeadline = Date.now() + 5000;
    }
    if (transcript !== 'opened') return false;
    if (Date.now() < transcriptDeadline) return true;
    finishTranscript();
    return false;
  }
  function finishTranscript() {
    if (transcript === 'opened') closeYouTubeTranscript();
    transcript = 'done';
  }
  // YouTube can open the transcript in another language than the captions on screen.
  function hasSourceLanguage(cues) {
    if (transcriptLanguage) return transcriptLanguage === 'source';
    transcriptLanguage = 'checking';
    const lesson = session,
      player = video;
    const sample = cues
      .slice(0, 40)
      .map(({ text }) => text)
      .join(' ')
      .slice(0, 3000);
    void chrome.i18n
      .detectLanguage(sample)
      .catch(() => null)
      .then((result) => {
        if (!running || session !== lesson || video !== player) return;
        const found = result?.isReliable && result.languages[0];
        const other = found && found.percentage >= 70 && !matchesLanguage(found.language, sourceLanguage);
        transcriptLanguage = other ? 'other' : 'source';
        planAt = other ? Infinity : 0;
        if (other) finishTranscript();
        scan();
      });
    return false;
  }

  // Voice-over reads captions from the player until a track is found.
  function trackStatus(state) {
    if (synchronized) diagnostics(true, state);
  }
  function collectTrack() {
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      trackStatus('waiting-duration');
      return;
    }
    if (!youtube && !suppliedTrack) {
      collectPageTrack();
      return;
    }
    const cues = suppliedTrack
      ? trackWithinDuration(suppliedTrack.cues, video.duration)
      : readYouTubeTranscript(video.duration);
    if (!cues.length) {
      if (!suppliedTrack) {
        trackStatus('waiting-track');
        return;
      }
      void notify({ type: 'DD_SYNC_FAILED', message: 'Таймкоды файла не совпадают с видео.' });
      stop();
      return;
    }
    if (!synchronized && !suppliedTrack && !hasSourceLanguage(cues)) return;
    publishTrack(cues);
    if (youtube && !suppliedTrack) finishTranscript();
  }
  function trackTooLarge() {
    if (!synchronized) {
      planAt = Infinity;
      return;
    }
    void notify({
      type: 'DD_SYNC_FAILED',
      message: 'В дорожке больше 12 000 реплик. Подготовка этого урока недоступна.',
    });
    stop();
  }
  const spokenCues = (cues) =>
    cues.map((cue) => ({ ...cue, text: withoutSounds(cue.text) })).filter(({ text }) => text);
  function publishTrack(cues, state = 'received') {
    if (cues.length > MAX_CUES) {
      trackTooLarge();
      return;
    }
    if (!synchronized) {
      if (state === 'transcript') {
        planAt = Date.now() + 30000;
        return;
      }
      plan = speechBlocks(voice ? spokenCues(cues) : cues);
      ready.clear();
      askedFrom = -1;
      // The line on screen has already been read from the player.
      if (lastKey) lastKey = 'plan:' + cueAt(plan, video.currentTime)?.start;
      return;
    }
    timed = state !== 'transcript';
    track = speechBlocks(cues);
    diagnostics(true, state);
    void notify({
      type: 'DD_TRACK',
      cues: track.map(({ text, start, end }) => (timed ? { text, start, end } : { text })),
      duration: timed ? video.duration : undefined,
    });
  }
  // Udemy loads the caption file when its language is chosen, so one choice gives both CC and timestamps.
  function askUdemyCaptions() {
    if (captionsAsked || suppliedTrack || !udemyCaptionsButton()) return;
    captionsAsked = true;
    captionsPending = true;
    captionsSince = performance.now?.() ?? Infinity;
    // A busy page fills the browser's list of loaded files, and the caption file would be missed.
    performance.setResourceTimingBufferSize?.(4000);
    const lesson = session;
    void chooseUdemyCaptions({ language: sourceLanguage })
      .catch(() => '')
      .then((before) => {
        if (!running || session !== lesson) return;
        captionsPending = false;
        captionsBefore = before;
        planAt = 0;
        scan();
      });
  }
  function collectPageTrack() {
    if (captionRequest) return;
    const captions = readTimedCaptions(video, hiddenTrack, udemy, sourceLanguage);
    hiddenTrack = captions.hiddenTrack;
    if (captions.tooMany) {
      trackTooLarge();
      return;
    }
    const cues = trackWithinDuration(captions.cues, video.duration);
    if (cues.length) {
      publishTrack(cues);
      return;
    }
    const transcript = udemy ? readUdemyTranscript() : [];
    const urls = udemy ? observedCaptionUrls(sourceLanguage, captionsSince) : new Map();
    const provable =
      transcript.length || readCaptions().text || [...urls.values()].some(({ fresh }) => fresh);
    if (urls.size && provable) void loadObservedCaptions(urls);
    else if (transcript.length) publishTrack(transcript, 'transcript');
    else trackStatus('waiting-track');
  }
  // Udemy's transcript often has no timestamps. The caption file that the page already loaded has them.
  async function loadObservedCaptions(urls) {
    const controller = new AbortController(),
      player = video,
      src = player.currentSrc;
    captionRequest = controller;
    const timeout = setTimeout(() => controller.abort(), 4500);
    const current = () =>
      captionRequest === controller &&
      videoPath() === startPath &&
      findPlayer() === player &&
      player.currentSrc === src;
    trackStatus('loading-vtt');
    try {
      for (const [url, { fresh }] of urls) {
        if (!current() || controller.signal.aborted) break;
        let cues;
        try {
          cues = await readCaptionFile(url, controller.signal);
        } catch {
          continue;
        }
        if (!current() || controller.signal.aborted) break;
        cues.sort((a, b) => a.start - b.start || a.end - b.end);
        if (!cues.length) continue;
        if (
          matchesTranscript(cues, readUdemyTranscript(), player.duration) ||
          matchesScreen(cues, readCaptions().text, player.currentTime) ||
          (fresh && cues.at(-1).end <= player.duration + 1)
        ) {
          publishTrack(mergeTimedCues(trackWithinDuration(cues, player.duration)), 'webvtt');
          return;
        }
      }
      if (current()) {
        const transcript = readUdemyTranscript();
        if (transcript.length) publishTrack(transcript, 'transcript');
        else trackStatus('waiting-track');
      }
    } finally {
      clearTimeout(timeout);
      if (captionRequest === controller) captionRequest = null;
    }
  }
  // An untimed line is found by the caption on screen. Repeated text needs the highlighted transcript row.
  function preparedLine() {
    if (timed) return cueAt(prepared, video.currentTime);
    const { text } = readCaptions();
    if (!text) return null;
    const row = document.querySelector('[data-purpose="cue-text"][class*="transcript--highlight-cue"]');
    const highlighted =
      row &&
      normalize(row.textContent) === text &&
      prepared.find((line) => line.parts.some((part) => part.element === row));
    if (highlighted) return highlighted;
    const lines = prepared.filter((line) => line.parts.some((part) => part.text === text));
    return lines.length === 1 ? lines[0] : null;
  }
  function scanPrepared() {
    if (!track) {
      loadTranscript();
      collectTrack();
      if (!running) return;
    }
    if (!prepared || video.seeking) return;
    started ||= !video.paused;
    if (!started) return;
    const line = preparedLine();
    if (!line) {
      if (lastKey !== '') {
        seq++;
        lastKey = '';
        showCaption(false);
        void notify({ type: 'DD_GAP' });
      }
      return;
    }
    const key = 'line:' + line.index;
    if (key === lastKey) {
      showCaption(true);
      return;
    }
    lastKey = key;
    seq++;
    original.textContent = line.text;
    translated.textContent = line.translated;
    showCaption(true);
    void notify({ type: 'DD_CUE', seq, text: line.text, translated: line.translated, start: line.start });
  }
  // Returns the next complete line, or null while nothing new can be translated.
  function nextLiveLine() {
    const time = video.currentTime;
    const known = suppliedTrack?.blocks ?? plan;
    if (known) {
      const line = cueAt(known, time);
      return line ? { text: line.text, key: 'file:' + line.start, start: line.start } : { text: '' };
    }
    // The user does not have to find the CC button. It is pressed once, so CC can still be switched off.
    if (youtube && !captionsAsked) {
      captionsAsked = true;
      captionsTurnedOn = toggleYouTubeCaptions(true);
    }
    const caption = readCaptions();
    if (caption.language && !matchesLanguage(caption.language, sourceLanguage)) {
      phrases.clear();
      if (lastKey) reset();
      diagnostics(true, 'language');
      return null;
    }
    if (caption.text && rolling !== caption.rolling) {
      rolling = caption.rolling;
      phrases.clear();
    }
    if (!rolling && voice) caption.text = withoutSounds(caption.text);
    if (!rolling) return { text: caption.text, key: caption.key || caption.text, start: caption.start };
    phrases.push(caption.text, time);
    const phrase = phrases.take(time);
    if (phrase) {
      phraseAt = time;
      return { text: phrase, key: 'auto:' + ++phraseCount };
    }
    // Keep a finished phrase readable while the next one is being collected.
    if (lastKey && time - phraseAt <= 6) return null;
    return caption.text ? null : { text: '' };
  }
  // After a phrase comes the next one, even when the video is already a little ahead of the voice.
  function upcomingLine() {
    if (!spokenLine) return cueAt(plan, video.currentTime);
    const next = plan[plan.indexOf(spokenLine) + 1];
    return next && next.start <= video.currentTime ? next : null;
  }
  // Seconds of the video until the following phrase.
  const room = (index, from) => (plan[index + 1]?.start ?? plan[index].end) - from;
  function linesFrom(index, seconds, count) {
    const until = plan[index].start + seconds;
    return plan.slice(index, index + count).filter((line, offset) => !offset || line.start < until);
  }
  function askAhead(index) {
    if (index < 0 || askedFrom === index) return;
    askedFrom = index;
    const lines = linesFrom(index, AHEAD_SECONDS, AHEAD_LINES);
    void notify({
      type: 'DD_AHEAD',
      lines: lines.map((line, offset) => ({
        start: line.start,
        text: line.text,
        room: room(index + offset, line.start) / lease.base,
      })),
    });
  }
  // Returns true while the first phrases are not ready.
  function filling(index) {
    if (!fill) {
      // In the middle of the video only the next phrase is needed. After a seek a supply is collected first.
      const lines = spokenLine ? [plan[index]] : linesFrom(index, START_SECONDS, START_LINES);
      if (lines.every((line) => ready.has(line.start))) return false;
      if (spokenLine) lines.push(...linesFrom(index, START_SECONDS, START_LINES).slice(1));
      fill = { lines, from: Date.now(), at: Date.now(), done: 0 };
      askAhead(index);
    }
    const { lines, from } = fill;
    const waited = Date.now() - from;
    const done = lines.filter((line) => ready.has(line.start)).length;
    if (done > fill.done) {
      usualPhrase = usualPhrase * 0.6 + ((Date.now() - fill.at) / (done - fill.done)) * 0.4;
      fill.done = done;
      fill.at = Date.now();
    }
    // A slow computer starts with what it has. A failed phrase reports its error when it is spoken.
    if (done === lines.length || (waited > 6000 && ready.has(lines[0].start)) || waited > 15000) {
      fill = null;
      return false;
    }
    if (waited <= 200) {
      if (!spokenLine) freeze();
    } else {
      const part = 0.9 * (1 - Math.exp((-1.5 * (Date.now() - fill.at)) / Math.max(100, usualPhrase)));
      hold(Math.min(99, Math.round((100 * (done + part)) / lines.length)));
      diagnostics(true, 'preparing');
    }
    return true;
  }
  // At a higher speed chosen by the user there is more to give back.
  const slowest = () => SLOWEST / Math.max(1, lease.base);
  // A late voice slows the picture a little instead of stopping it.
  function matchSpeed(index, time) {
    if (!voiceSeconds) return;
    const left = voiceSeconds - (Date.now() - voiceFrom) / 1000;
    const wanted = left > 0.2 ? room(index, time) / left / lease.base : 1;
    lease.setSpeed(Math.min(1, Math.max(slowest(), Math.floor(wanted * 20) / 20)));
  }
  function scanPlan() {
    const time = video.currentTime;
    if (video.ended || video.paused) {
      diagnostics(true, 'paused');
      return;
    }
    if (speaking) {
      // A line read before the timestamps arrived.
      if (!spokenLine) return;
      const index = plan.indexOf(spokenLine);
      if (catching) {
        // The video goes on as soon as the voice reaches the same place in the phrase.
        const shown = (time - spokenLine.start) / (spokenLine.end - spokenLine.start);
        const read = voiceSeconds ? (Date.now() - voiceFrom) / 1000 / voiceSeconds : 0;
        if (shown < 1 && read >= shown) {
          catching = false;
          goOn();
        }
        return;
      }
      matchSpeed(index, time);
      const next = plan[index + 1];
      if ((next && time - next.start > MAX_DELAY) || video.duration - time < 0.6) {
        catching = true;
        hold();
      }
      return;
    }
    const line = upcomingLine();
    if (!line) {
      if (!catching) goOn();
      lease.setSpeed(1);
      // Prepare the first phrase before its time comes.
      if (!spokenLine) askAhead(plan.findIndex((item) => item.start > time));
      diagnostics(true, 'ahead');
      if (lastKey && !cueAt(plan, time)) reset();
      return;
    }
    const key = 'plan:' + line.start;
    if (key === lastKey) {
      goOn();
      return;
    }
    const index = plan.indexOf(line);
    if (filling(index)) return;
    if (!catching) goOn();
    diagnostics(true, 'ahead');
    seq++;
    lastKey = key;
    speaking = true;
    voiceSeconds = 0;
    spokenLine = line;
    original.textContent = line.text;
    translated.textContent = DubDojoLocale.translate(uiLanguage, 'Переводим…');
    showCaption(true);
    if (!liveAudioActive) {
      applyOriginalLevel();
      liveAudioActive = true;
    }
    void notify({
      type: 'DD_CUE',
      seq,
      text: line.text,
      start: line.start,
      room: room(index, time) / lease.base,
    });
    askAhead(index + 1 < plan.length ? index + 1 : -1);
  }
  function speakLive(line) {
    seq++;
    speaking = true;
    voiceSeconds = 0;
    original.textContent = line.text;
    translated.textContent = DubDojoLocale.translate(uiLanguage, 'Переводим…');
    showCaption(true);
    void notify({ type: 'DD_CUE', seq, text: line.text, start: line.start });
  }
  function scanLive() {
    if (video.seeking || (voice && Date.now() < quietUntil)) return;
    // The first line on screen shows which caption file belongs to the lesson. Check it before a live pause.
    if (udemy && !plan && !lastKey && proofs < 3 && !captionRequest && readCaptions().text) {
      proofs++;
      planAt = 0;
    }
    if ((voice || (!otherSite && !suppliedTrack)) && !plan) {
      const loading = planAt !== Infinity && loadTranscript();
      if (Date.now() >= planAt) {
        planAt = Date.now() + (loading ? 200 : 2000);
        collectTrack();
        if (!running) return;
      }
      if (!plan && loading && transcript === 'opened') {
        diagnostics(true, 'loading-transcript');
        if (voice && !speaking) hold(5);
        return;
      }
      // The file arrives in a moment and saves a pause on the first phrase.
      if (!plan && captionRequest && !lastKey) return;
    }
    if (voice && plan) {
      waitingLines = [];
      scanPlan();
      return;
    }
    if (voice) {
      if (video.ended || video.paused) {
        diagnostics(true, 'paused');
        return;
      }
    }
    if (voice && !speaking) goOn();
    const line = nextLiveLine();
    if (!line) return;
    if (!line.text) {
      if (speaking) return;
      diagnostics(true, 'waiting');
      if (lastKey) reset();
      return;
    }
    receivedLiveCue = true;
    diagnostics(true, 'received');
    if (line.key === lastKey) return;
    lastKey = line.key;
    if (voice) {
      // Zero is an explicit mute. Duck other levels only once captions arrive.
      if (!liveAudioActive) {
        applyOriginalLevel();
        liveAudioActive = true;
      }
      if (!speaking) {
        speakLive(line);
        return;
      }
      // The voice is busy. Slow down first, and stop the picture only when it runs away.
      waitingLines.push(line);
      void notify({
        type: 'DD_AHEAD',
        lines: waitingLines.map(({ text }, at) => ({ start: -1 - at, text })),
      });
      if (waitingLines.length > 1) hold();
      else lease.setSpeed(slowest());
      return;
    }
    seq++;
    original.textContent = line.text;
    translated.textContent = DubDojoLocale.translate(uiLanguage, 'Переводим…');
    showCaption(true);
    void notify({ type: 'DD_CUE', seq, text: line.text, start: line.start });
  }
  function scan() {
    if (!running) return;
    if (Date.now() - lastPing > 45000) {
      void notify({ type: 'DD_EXPIRED' });
      stop();
      return;
    }
    if (videoPath() !== startPath) {
      void notify({
        type: 'DD_SYNC_FAILED',
        message: 'Открыто другое видео. Запустите перевод ещё раз.',
        changed: true,
      });
      carryMute();
      carryPlace();
      stop(true);
      return;
    }
    keepOriginalLevel();
    // Ads reuse the same video element with another source and duration.
    if (showingAd()) {
      if (lastKey !== '' || lease?.owned) reset();
      phrases.clear();
      showCaption(false);
      diagnostics(false, 'ad');
      return;
    }
    const next = findPlayer();
    if (otherSite && video && (next !== video || (selectedSource && video.currentSrc !== selectedSource))) {
      void notify({ type: 'DD_SYNC_FAILED', message: 'Плеер изменился. Запустите перевод ещё раз.' });
      stop();
      return;
    }
    if (otherSite && next?.currentSrc) selectedSource = next.currentSrc;
    if (playerChoices.length && !selectedPlayer) return;
    if (next !== video) bind(next);
    if (!video) {
      showCaption(false);
      diagnostics(false, 'waiting');
      return;
    }
    place();
    if (udemy) askUdemyCaptions();
    if (captionsPending) return;
    if (synchronized) scanPrepared();
    else scanLive();
  }
  function stop(keepMute = false) {
    if (!keepMute) {
      dropMute();
      dropPlace();
    }
    running = false;
    quietUntil = 0;
    catching = false;
    captionRequest?.abort();
    captionRequest = null;
    if (transcript === 'opened' && videoPath() === startPath) closeYouTubeTranscript();
    if (captionsTurnedOn) toggleYouTubeCaptions(false);
    if (captionsBefore && videoPath() === startPath)
      void chooseUdemyCaptions({ label: captionsBefore }).catch(() => {});
    captionsBefore = '';
    captionsPending = false;
    proofs = 0;
    captionsSince = Infinity;
    captionsTurnedOn = false;
    captionsAsked = false;
    transcript = '';
    transcriptLanguage = '';
    const port = panelPort;
    panelPort = null;
    try {
      port?.disconnect();
    } catch {
      /* The extension was reloaded. */
    }
    finishDrag(false);
    dock();
    showCaption(false);
    lease?.release();
    detach();
    clearInterval(interval);
    clearTimeout(debounce);
    observer?.disconnect();
    host.remove();
    seq++;
    fill = null;
    waitingLines = [];
    ready.clear();
    askedFrom = -1;
    progress.hidden = true;
    lastKey = '';
    video = null;
    lease = null;
    audio = null;
    observer = null;
    startPath = '';
    track = null;
    timed = true;
    prepared = null;
    suppliedTrack = null;
    started = false;
    liveAudioActive = false;
    plan = null;
    planAt = 0;
    speaking = false;
    spokenLine = null;
    receivedLiveCue = false;
    rolling = false;
    phrases.clear();
    playerChoices = [];
    selectedPlayer = null;
    selectedSource = '';
    original.textContent = '';
    translated.textContent = '';
  }
  chrome.runtime.onConnect.addListener((port) => {
    if (
      port.sender?.id !== chrome.runtime.id ||
      port.sender.url !== chrome.runtime.getURL('panel.html') ||
      !running ||
      port.name !== 'dubdojo-lesson:' + session
    )
      return;
    const previous = panelPort;
    panelPort = port;
    previous?.disconnect();
    port.onDisconnect.addListener(() => {
      if (panelPort !== port) return;
      panelPort = null;
      stop();
    });
  });
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (message.type === 'DD_START') {
      if (message.expectedUrl && message.expectedUrl !== location.href) {
        reply({ ok: false });
        return;
      }
      stop(true);
      session = message.session;
      lastPing = Date.now();
      running = true;
      diagnosticKey = '';
      synchronized = message.synchronized === true;
      voice = !synchronized && message.voice === true;
      startPath = videoPath();
      appearance(message.settings);
      uiLanguage = message.uiLanguage;
      suppliedTrack = message.track
        ? {
            cues: message.track.cues,
            blocks: speechBlocks(voice ? spokenCues(message.track.cues) : message.track.cues),
          }
        : null;
      setOriginalLevel(message.originalLevel);
      grip.title = DubDojoLocale.translate(uiLanguage, 'Переместить субтитры');
      grip.setAttribute(
        'aria-label',
        DubDojoLocale.translate(uiLanguage, 'Переместить субтитры мышью или стрелками'),
      );
      float.title = DubDojoLocale.translate(
        uiLanguage,
        'Открыть субтитры в отдельном окне поверх всех вкладок',
      );
      float.setAttribute('aria-label', float.title);
      const pair = languagePair(message);
      sourceLanguage = pair.sourceLanguage;
      original.lang = sourceLanguage;
      translated.lang = pair.targetLanguage;
      translated.dir = 'auto';
      original.dir = 'auto';
      if (!otherSite) {
        observer = new MutationObserver(() => {
          clearTimeout(debounce);
          debounce = setTimeout(scan, 80);
        });
        observer.observe(document.body, { subtree: true, childList: true, characterData: true });
      }
      interval = setInterval(scan, 250);
      scan();
    } else if (message.session !== session) {
      reply({ ok: false });
      return;
    } else if (message.type === 'DD_PING') {
      lastPing = Date.now();
      reply({ ok: running, position: video?.ended ? 0 : video?.currentTime });
      return;
    } else if (message.type === 'DD_SETTINGS') appearance(message.settings);
    else if (message.type === 'DD_ORIGINAL_LEVEL') {
      setOriginalLevel(message.level);
      if (audio && voice) {
        if (originalLevel === 0) liveAudioActive = true;
        if (liveAudioActive) applyOriginalLevel();
      }
    } else if (message.type === 'DD_SELECT_PLAYER') {
      const chosen = playerChoices[message.index];
      if (!running || !otherSite || selectedPlayer || !chosen?.isConnected) {
        if (running && otherSite && !selectedPlayer) {
          void notify({ type: 'DD_SYNC_FAILED', message: 'Плеер изменился. Запустите перевод ещё раз.' });
          stop();
        }
        reply({ ok: false });
        return;
      }
      selectedPlayer = chosen;
      playerChoices = [];
      scan();
    } else if (message.type === 'DD_SEEK') {
      const position = message.position;
      if (
        !running ||
        !video ||
        showingAd() ||
        videoPath() !== startPath ||
        !Number.isFinite(position) ||
        position < 0 ||
        position >= video.duration
      ) {
        reply({ ok: false });
        return;
      }
      if (Math.abs(video.currentTime - position) > 0.01) video.currentTime = position;
    } else if (message.type === 'DD_PREPARED') {
      if (
        !running ||
        !synchronized ||
        !track ||
        prepared ||
        videoPath() !== startPath ||
        !Array.isArray(message.translations) ||
        message.translations.length !== track.length
      ) {
        reply({ ok: false });
        return;
      }
      prepared = track.map((line, index) => ({
        ...line,
        index,
        translated: normalize(message.translations[index]),
      }));
      scan();
    } else if (message.type === 'DD_PLAY') {
      if (!running || !prepared || !video) {
        reply({ ok: false });
        return;
      }
      video.play().then(
        () => reply({ ok: true }),
        () => reply({ ok: false }),
      );
      return true;
    } else if (message.type === 'DD_REPLAY') {
      const accepted = running && voice && message.seq === seq && !!lastKey;
      if (accepted) {
        waitingLines = [];
        fill = null;
        hold();
        // A timed track may have arrived after this live caption was spoken.
        spokenLine = plan ? (spokenLine ?? cueAt(plan, video.currentTime)) : null;
        catching = false;
        speaking = true;
        voiceSeconds = 0;
      }
      reply({ accepted });
      return;
    } else if (message.type === 'DD_STOP') stop(!running);
    else if (message.type === 'DD_RESULT') {
      const accepted = running && !synchronized && message.seq === seq;
      if (accepted) {
        translated.textContent = normalize(message.text);
        showCaption(true);
      }
      reply({ accepted });
      return;
    } else if (message.type === 'DD_SPEAKING' && running && message.seq === seq) {
      voiceFrom = Date.now();
      voiceSeconds = message.seconds > 0 ? message.seconds : translated.textContent.length / 15;
    } else if (message.type === 'DD_FINISH' && running && message.seq === seq) {
      speaking = false;
      if (!plan && waitingLines.length) {
        const line = waitingLines.shift();
        goOn();
        lease.setSpeed(waitingLines.length ? slowest() : 1);
        speakLive(line);
      } else {
        const next = catching ? upcomingLine() : null;
        if (!next || video.currentTime - next.start < 1) {
          catching = false;
          goOn();
        }
        scan();
      }
    } else if (message.type === 'DD_READY' && running && voice && Array.isArray(message.starts)) {
      for (const start of message.starts) ready.add(start);
      if (plan) scan();
    }
    reply({ ok: true });
  });
  // Restore audio and remove the overlay before Chrome freezes the page in its back/forward cache.
  window.addEventListener('pagehide', () => {
    if (running) stop();
  });
  document.addEventListener('fullscreenchange', place);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, { passive: true });
})();
