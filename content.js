/* YouTube, Udemy and HTML5 player adapter. Runs only in the tab where the user starts DubDojo. */
(function () {
  if (globalThis.__dubDojoContent) return;
  globalThis.__dubDojoContent = true;
  const {
    normalize,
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
  const shadow = host.attachShadow({ mode: 'closed' }),
    link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = chrome.runtime.getURL('styles/overlay.css');
  shadow.append(link);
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
  box.append(copy, grip);
  shadow.append(box);
  let running = false,
    voice = false,
    synchronized = false,
    session = null,
    lastPing = 0,
    startPath = '',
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
    spokenLine = null;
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
      if (running && session === lesson) stop(true);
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
    if (!running || !video || host.hidden) return;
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
    host.hidden = !overlay.overlay || !(visible || drag);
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
  grip.addEventListener('click', (event) => event.stopPropagation());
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
  function reset(resume = false) {
    seq++;
    lastKey = '';
    speaking = false;
    showCaption(false);
    lease?.release(resume);
    void notify({ type: 'DD_RESET' });
  }
  function onSeek() {
    if (!running) return;
    phrases.clear(readCaptions().text);
    reset(false);
    scan();
  }
  function onPause() {
    reportPosition();
    if (running && voice && !lease?.owned) reset(false);
  }
  function onPlay() {
    if (running && lease?.owned) {
      lease.release(false);
      seq++;
      speaking = false;
      void notify({ type: 'DD_RESET' });
    }
    scan();
  }
  function onEnded() {
    if (speaking) {
      reportPosition(true);
      return;
    }
    reportPosition(true);
    reset(false);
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
  const playerEvents = {
    seeking: onSeek,
    loadedmetadata: onSeek,
    emptied: onSeek,
    pause: onPause,
    play: onPlay,
    timeupdate: place,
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
    reset(false);
    if (!running) return;
    detach();
    receivedLiveCue = false;
    plan = null;
    planAt = 0;
    video = next;
    lease = video ? new PlaybackLease(video) : null;
    audio = video ? new AudioLease(video) : null;
    liveAudioActive = !!video && voice && originalLevel === 0;
    if (liveAudioActive) applyOriginalLevel();
    listen(true);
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
        hasSourceCC: matchingCaptionTracks(player, 'en').matching.length > 0,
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
      hiddenTrack = enableCaptionTrack(video, matchingCaptionTracks(video, 'en').matching, hiddenTrack);
    return readTrackCaptions(video, udemy);
  }
  const showingAd = () =>
    youtube && !!document.querySelector('#movie_player.ad-showing, #movie_player.ad-interrupting');
  const videoPath = () =>
    youtube
      ? location.pathname + '?v=' + new URLSearchParams(location.search).get('v')
      : udemy
        ? location.pathname
        : location.href;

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
      stop(false);
      return;
    }
    publishTrack(cues);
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
    stop(false);
  }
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
      plan = speechBlocks(cues);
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
  function collectPageTrack() {
    if (captionRequest) return;
    const captions = readTimedCaptions(video, hiddenTrack, udemy);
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
    if (!transcript.length) {
      trackStatus('waiting-track');
      return;
    }
    const urls = observedCaptionUrls();
    if (urls.size) void loadObservedCaptions(urls);
    else publishTrack(transcript, 'transcript');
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
      for (const url of urls) {
        if (!current() || controller.signal.aborted) break;
        let cues;
        try {
          cues = await readCaptionFile(url, controller.signal);
        } catch {
          continue;
        }
        if (!current() || controller.signal.aborted) break;
        if (
          matchesTranscript(
            cues.sort((a, b) => a.start - b.start || a.end - b.end),
            readUdemyTranscript(),
            player.duration,
          )
        ) {
          publishTrack(mergeTimedCues(trackWithinDuration(cues, player.duration)), 'webvtt');
          return;
        }
      }
      if (current()) {
        const transcript = readUdemyTranscript();
        if (transcript.length) publishTrack(transcript, 'transcript');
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
    if (!track) collectTrack();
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
    if (suppliedTrack) {
      const line = cueAt(suppliedTrack.blocks, time);
      return line ? { text: line.text, key: 'file:' + line.start, start: line.start } : { text: '' };
    }
    const caption = readCaptions();
    if (caption.language && !matchesLanguage(caption.language, 'en')) {
      phrases.clear();
      if (lastKey) reset(false);
      diagnostics(true, 'language');
      return null;
    }
    if (caption.text && rolling !== caption.rolling) {
      rolling = caption.rolling;
      phrases.clear();
    }
    if (!rolling) return { text: caption.text, key: caption.key || caption.text, start: caption.start };
    phrases.push(caption.text, time);
    const phrase = phrases.take(time);
    if (phrase) {
      phraseAt = time;
      return { text: phrase, key: 'auto:' + seq };
    }
    // Keep a finished phrase readable while the next one is being collected.
    if (lastKey && time - phraseAt <= 6) return null;
    return caption.text ? null : { text: '' };
  }
  function scanPlan() {
    const time = video.currentTime,
      line = cueAt(plan, time);
    if (speaking) {
      // Hold the next line, or the end of the video, until the voice finishes.
      const next = line && spokenLine && line.start > spokenLine.start;
      if (!video.paused && (next || video.duration - time < 0.6)) lease.pause();
      return;
    }
    if (video.ended || video.paused) {
      diagnostics(true, 'paused');
      return;
    }
    diagnostics(true, 'ahead');
    if (!line) {
      if (lastKey) reset(false);
      return;
    }
    const key = 'plan:' + line.start;
    if (key === lastKey) return;
    seq++;
    lastKey = key;
    speaking = true;
    spokenLine = line;
    original.textContent = line.text;
    translated.textContent = DubDojoLocale.translate(uiLanguage, 'Переводим…');
    showCaption(true);
    if (!liveAudioActive) {
      applyOriginalLevel();
      liveAudioActive = true;
    }
    const index = plan.indexOf(line);
    void notify({
      type: 'DD_CUE',
      seq,
      text: line.text,
      start: line.start,
      ahead: plan.slice(index + 1, index + 3).map(({ text }) => text),
    });
  }
  function scanLive() {
    if (video.seeking) return;
    if (voice && !plan && !lease.owned && Date.now() >= planAt) {
      planAt = Date.now() + 2000;
      collectTrack();
      if (!running) return;
    }
    if (voice && plan) {
      scanPlan();
      return;
    }
    if (voice) {
      // The video waits for this line. Newly painted captions must not interrupt it.
      if (lease.owned) return;
      if (video.ended || video.paused) {
        diagnostics(true, 'paused');
        return;
      }
    }
    const line = nextLiveLine();
    if (!line) return;
    if (!line.text) {
      diagnostics(true, 'waiting');
      if (lastKey) reset(false);
      return;
    }
    receivedLiveCue = true;
    diagnostics(true, 'received');
    if (line.key === lastKey) return;
    seq++;
    lastKey = line.key;
    original.textContent = line.text;
    translated.textContent = DubDojoLocale.translate(uiLanguage, 'Переводим…');
    showCaption(true);
    if (voice) {
      // Zero is an explicit mute. Duck other levels only once captions arrive.
      if (!liveAudioActive) {
        applyOriginalLevel();
        liveAudioActive = true;
      }
      lease.pause();
    }
    void notify({ type: 'DD_CUE', seq, text: line.text, start: line.start });
  }
  function scan() {
    if (!running) return;
    if (Date.now() - lastPing > 45000) {
      void notify({ type: 'DD_EXPIRED' });
      stop(true);
      return;
    }
    if (videoPath() !== startPath) {
      void notify({ type: 'DD_SYNC_FAILED', message: 'Открыто другое видео. Запустите перевод ещё раз.' });
      stop(false);
      return;
    }
    // Ads reuse the same video element with another source and duration.
    if (showingAd()) {
      if (lastKey !== '') reset(false);
      phrases.clear();
      showCaption(false);
      diagnostics(false, 'ad');
      return;
    }
    const next = findPlayer();
    if (otherSite && video && (next !== video || (selectedSource && video.currentSrc !== selectedSource))) {
      void notify({ type: 'DD_SYNC_FAILED', message: 'Плеер изменился. Запустите перевод ещё раз.' });
      stop(false);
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
    if (synchronized) scanPrepared();
    else scanLive();
  }
  function stop(resume = true) {
    running = false;
    captionRequest?.abort();
    captionRequest = null;
    const port = panelPort;
    panelPort = null;
    try {
      port?.disconnect();
    } catch {
      /* The extension was reloaded. */
    }
    finishDrag(false);
    showCaption(false);
    lease?.release(resume);
    detach();
    clearInterval(interval);
    clearTimeout(debounce);
    observer?.disconnect();
    host.remove();
    seq++;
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
      stop(true);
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
        ? { cues: message.track.cues, blocks: speechBlocks(message.track.cues) }
        : null;
      setOriginalLevel(message.originalLevel);
      grip.title = DubDojoLocale.translate(uiLanguage, 'Переместить субтитры');
      grip.setAttribute(
        'aria-label',
        DubDojoLocale.translate(uiLanguage, 'Переместить субтитры мышью или стрелками'),
      );
      const pair = languagePair(message);
      original.lang = pair.sourceLanguage;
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
          stop(false);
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
        lease.pause();
        // A timed track may have arrived after this live caption was spoken.
        spokenLine = plan ? cueAt(plan, video.currentTime) : null;
        speaking = !!plan;
      }
      reply({ accepted });
      return;
    } else if (message.type === 'DD_STOP') stop(message.resume !== false);
    else if (message.type === 'DD_RESULT') {
      const accepted = running && !synchronized && message.seq === seq;
      if (accepted) {
        translated.textContent = normalize(message.text);
        showCaption(true);
      }
      reply({ accepted });
      return;
    } else if (message.type === 'DD_FINISH' && running && message.seq === seq) {
      speaking = false;
      lease?.release(true);
      if (plan) scan();
    }
    reply({ ok: true });
  });
  // Restore audio and remove the overlay before Chrome freezes the page in its back/forward cache.
  window.addEventListener('pagehide', () => {
    if (running) stop(false);
  });
  document.addEventListener('fullscreenchange', place);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, { passive: true });
})();
