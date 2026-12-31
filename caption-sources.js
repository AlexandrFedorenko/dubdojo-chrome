/* Reads the captions and transcripts of YouTube, Udemy and standard HTML5 players in the open tab. */
(function (root) {
  const { normalize, matchesLanguage, parseWebVtt, readResponseText } = root.DubDojoCore;

  function readYouTubeCaptions() {
    // YouTube announces the selected track in the same container. Only that notice has an icon.
    const windows = Array.from(document.querySelectorAll('#movie_player .caption-window')).filter(
      (item) => !item.querySelector('.ytp-caption-segment svg'),
    );
    const automatic = windows.filter((item) => item.classList.contains('ytp-caption-window-rollup'));
    const rolling = automatic.length > 0;
    const shown = rolling ? automatic : windows;
    const text = normalize(
      shown
        .flatMap((item) =>
          Array.from(item.querySelectorAll('.ytp-caption-segment'), (node) => node.textContent),
        )
        .join(' '),
    );
    return { text, rolling, language: shown.map((item) => item.getAttribute('lang')).find(Boolean) || '' };
  }

  function readYouTubeTranscript(duration) {
    const rows = [];
    const openPanel =
      'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]';
    for (const item of document.querySelectorAll(
      openPanel + ' :is(ytd-transcript-segment-renderer, transcript-segment-view-model)',
    )) {
      if (!item.getClientRects().length) continue;
      rows.push([
        item.querySelector('.segment-timestamp, .ytwTranscriptSegmentViewModelTimestamp')?.textContent,
        item.querySelector('.segment-text, :scope > .ytAttributedStringHost')?.textContent,
      ]);
    }
    return timedRows(rows, duration);
  }
  // The transcript button works without opening the description. The list loads in about a second.
  const transcriptPanel =
    'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"][target-id*="transcript"]';
  function openYouTubeTranscript() {
    if (document.querySelector(transcriptPanel)) return 'open';
    const button = document.querySelector('ytd-video-description-transcript-section-renderer button');
    button?.click();
    return button ? 'opened' : '';
  }
  function closeYouTubeTranscript() {
    document.querySelector(transcriptPanel + ' #visibility-button button')?.click();
  }
  // Turns the player captions on or off. Returns true if the button was pressed.
  function toggleYouTubeCaptions(on) {
    const button = document.querySelector('#movie_player .ytp-subtitles-button');
    if (button?.getAttribute('aria-pressed') !== String(!on) || !button.getClientRects().length) return false;
    button.click();
    return true;
  }
  // Udemy marks its CC button only with an icon. Its menu lists languages in the language of the page.
  const udemyCaptionsButton = () =>
    document
      .querySelector('button use[*|href*="icon-captions"], [data-purpose="captions-dropdown-button"]')
      ?.closest('button') || null;
  const udemyLanguages = () => Array.from(document.querySelectorAll('[role="menuitemradio"]'));
  function languageNames(language) {
    return new Set(
      [document.documentElement?.lang || 'en', 'en'].map((page) => {
        try {
          return new Intl.DisplayNames([page], { type: 'language' }).of(language).toLowerCase();
        } catch {
          return language;
        }
      }),
    );
  }
  // Chooses the captions by language or by an earlier menu label. Returns the label that was chosen before.
  async function chooseUdemyCaptions({ language, label }) {
    if (!udemyCaptionsButton()) return '';
    if (!udemyLanguages().length) udemyCaptionsButton().click();
    for (let tries = 0; tries < 20 && !udemyLanguages().length; tries++)
      await new Promise((resolve) => setTimeout(resolve, 50));
    const items = udemyLanguages();
    const name = (item) => normalize(item.textContent);
    const names = language ? [...languageNames(language)] : [];
    const matching = items.filter((item) =>
      label ? name(item) === label : names.some((text) => name(item).toLowerCase().includes(text)),
    );
    const previous = items.find((item) => item.getAttribute('aria-checked') === 'true');
    // Captions written by people come before automatic ones.
    const chosen = matching.includes(previous)
      ? previous
      : matching.find((item) => !name(item).includes('[')) || matching[0];
    const changed = chosen && chosen !== previous;
    if (changed) chosen.click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const button = udemyCaptionsButton();
    if (udemyLanguages().length && button?.getAttribute('aria-expanded') === 'true') button.click();
    return changed && previous ? name(previous) : '';
  }
  const endMargin = (duration) => Math.min(90, Math.max(5, duration / 4));
  function timedRows(entries, duration) {
    if (!Number.isFinite(duration)) return [];
    const byStart = new Map();
    for (const [time, content] of entries) {
      const text = normalize(content),
        stamp = time?.trim();
      if (!text || !/^\d{1,3}:\d{2}(?::\d{2})?$/.test(stamp || '')) continue;
      const start = stamp.split(':').reduce((total, value) => total * 60 + Number(value), 0);
      if (start >= duration) continue;
      const previous = byStart.get(start);
      if (previous !== text) byStart.set(start, previous ? normalize(previous + ' ' + text) : text);
    }
    const rows = Array.from(byStart, ([start, text]) => ({ start, text })).sort((a, b) => a.start - b.start);
    if (!rows.length) return [];
    // Allow silent intros and outros for long videos, but reject a partial transcript.
    const intro = Math.min(60, duration / 4);
    const outro = endMargin(duration);
    if (rows[0].start > intro || duration - rows.at(-1).start > outro) return [];
    return rows.map((row, index) => ({
      ...row,
      end: rows[index + 1]?.start ?? Math.min(duration, row.start + 8),
    }));
  }
  // A native text track when the player has one, otherwise the caption that Udemy draws over the video.
  function matchingCaptionTracks(video, sourceLanguage) {
    const captionTracks = Array.from(video.textTracks || []).filter(
      (track) => !track.kind || ['captions', 'subtitles'].includes(track.kind),
    );
    const matching = captionTracks.filter((track) => matchesLanguage(track.language, sourceLanguage));
    return { captionTracks, matching };
  }
  function readTrackCaptions(video, udemy, sourceLanguage = 'en') {
    const { captionTracks, matching } = matchingCaptionTracks(video, sourceLanguage);
    for (const track of captionTracks) {
      if (track.language && !matching.includes(track)) continue;
      const active = Array.from(track.activeCues || []);
      if (active.length)
        return {
          text: normalize(active.map(cueText).join(' ')),
          rolling: false,
          language: '',
          key: active.map((cue) => cue.startTime + ':' + cue.endTime + ':' + cue.text).join('|'),
          start: active[0].startTime,
        };
    }
    const showing = captionTracks.filter((track) => track.mode === 'showing' && track.language);
    if (showing.length && !showing.some((track) => matching.includes(track)))
      return { text: '', rolling: false, language: showing[0].language };
    const node =
      udemy &&
      document.querySelector(
        '[data-purpose="captions-cue-text"], [class*="captions-display--captions-cue-text"], [class*="_caption-container_"] [class*="_cue-text_"]',
      );
    return {
      text: node && node.getClientRects().length ? normalize(node.textContent) : '',
      rolling: false,
      language: '',
    };
  }
  const cueText = (cue) => normalize(cue.getCueAsHTML?.().textContent || cue.text);
  function enableCaptionTrack(video, matching, hiddenTrack) {
    if (
      hiddenTrack &&
      (!matching.includes(hiddenTrack) || matching.some((track) => track.mode === 'showing'))
    ) {
      if (hiddenTrack.mode === 'hidden') hiddenTrack.mode = 'disabled';
      hiddenTrack = null;
    }
    // Some players, such as Vimeo, switch the track off again while they load.
    if (hiddenTrack?.mode === 'disabled') hiddenTrack.mode = 'hidden';
    if (hiddenTrack || matching.some((track) => track.mode === 'showing')) return hiddenTrack;
    const candidate =
      Array.from(video.querySelectorAll?.('track') || [])
        .map((tag) => tag.track)
        .find((track) => matching.includes(track) && track.mode === 'disabled') ||
      matching.find((track) => track.mode === 'disabled');
    if (candidate) candidate.mode = 'hidden';
    return candidate || null;
  }
  // Streaming players add cues as the video plays. A file in a track element is loaded whole.
  function isComplete(video, track) {
    if (Array.from(video.querySelectorAll?.('track') || []).some((element) => element.track === track))
      return true;
    const last = track.cues[track.cues.length - 1];
    return video.duration - last.startTime <= endMargin(video.duration);
  }
  function readTimedCaptions(video, hiddenTrack, udemy, sourceLanguage = 'en') {
    const { captionTracks, matching } = matchingCaptionTracks(video, sourceLanguage);
    const track =
      matching.find((track) => track.mode === 'showing' && track.cues?.length) ||
      matching.find((track) => track.cues?.length);
    // Reject an oversized native track before allocating a DOM fragment per cue.
    if (track?.cues.length > root.DubDojoLessonCore.MAX_CUES) return { tooMany: true, hiddenTrack };
    if (track && isComplete(video, track))
      return {
        cues: mergeTimedCues(
          Array.from(track.cues, (cue) => ({ start: cue.startTime, end: cue.endTime, text: cueText(cue) })),
        ),
        hiddenTrack,
      };
    hiddenTrack = enableCaptionTrack(video, matching, hiddenTrack);
    // The Udemy transcript follows the selected CC language.
    if (
      !udemy ||
      captionTracks.some((track) => track.mode === 'showing' && track.language && !matching.includes(track))
    )
      return { cues: [], hiddenTrack };
    const rows = Array.from(
      document.querySelectorAll('[data-purpose="cue-container"], [class*="transcript--cue-container"]'),
      (item) => [
        item.querySelector('time, [data-purpose="cue-timestamp"], button')?.textContent,
        item.querySelector('[data-purpose="cue-text"]')?.textContent,
      ],
    );
    return { cues: timedRows(rows, video.duration), hiddenTrack };
  }
  function mergeTimedCues(candidates) {
    const rows = candidates
      .filter(
        (cue) =>
          Number.isFinite(cue.start) &&
          Number.isFinite(cue.end) &&
          cue.start >= 0 &&
          cue.end > cue.start &&
          cue.text,
      )
      .sort((a, b) => a.start - b.start || a.end - b.end);
    const cues = [];
    for (const row of rows) {
      const previous = cues.at(-1);
      if (previous?.start === row.start) {
        if (previous.text !== row.text) previous.text = normalize(previous.text + ' ' + row.text);
        previous.end = Math.max(previous.end, row.end);
      } else cues.push(row);
    }
    return cues;
  }
  function readUdemyTranscript() {
    const elements = document.querySelectorAll(
      '[data-purpose="transcript-panel"] [data-purpose="transcript-cue"] [data-purpose="cue-text"]',
    );
    return Array.from(elements, (element) => ({ element, text: normalize(element.textContent) })).filter(
      (row) => row.text,
    );
  }
  // The line in the player proves that a caption file belongs to this lesson.
  function matchesScreen(cues, text, time) {
    return !!text && cues.some((cue) => cue.start - 2 <= time && time <= cue.end + 2 && cue.text === text);
  }
  // Newest first. "fresh" files were loaded after the given moment.
  function observedCaptionUrls(sourceLanguage = 'en', since = Infinity) {
    const resources = globalThis.performance?.getEntriesByType('resource') || [];
    const urls = new Map();
    for (const { name, startTime } of [...resources].reverse()) {
      const url = URL.canParse(name) ? new URL(name) : null;
      if (
        !/^https:\/\/vtt-[a-z\d]{1,4}\.udemycdn\.com$/.test(url?.origin || '') ||
        url.username ||
        url.password ||
        !url.pathname.endsWith('.vtt') ||
        url.pathname.endsWith('/thumb-sprites.vtt')
      )
        continue;
      const locale = /\/([a-z]{2,3}_[A-Z]{2})\//.exec(url.pathname)?.[1];
      if (locale && !matchesLanguage(locale, sourceLanguage)) continue;
      if (!urls.has(name)) urls.set(name, { fresh: startTime >= since });
      if (urls.size === 4) break;
    }
    return urls;
  }
  async function readCaptionFile(url, signal) {
    const response = await fetch(url, {
      signal,
      credentials: 'omit',
      redirect: 'error',
      cache: 'force-cache',
    });
    if (!response.ok || !response.body) return [];
    return parseWebVtt(await readResponseText(response, 2 * 1024 * 1024));
  }
  function matchesTranscript(cues, transcript, duration) {
    if (
      !transcript.length ||
      cues.length < transcript.length * 0.9 ||
      cues.some((cue) => cue.start >= duration || cue.end > duration + 1)
    )
      return false;
    const textKey = (text) => normalize(text.replace(/[\u200e\u200f]/g, ''));
    const positions = new Map();
    for (const [index, cue] of cues.entries()) {
      const key = textKey(cue.text);
      if (!positions.has(key)) positions.set(key, []);
      positions.get(key).push(index);
    }
    let last = -1,
      matched = 0;
    for (const row of transcript) {
      const indexes = positions.get(textKey(row.text));
      if (!indexes) continue;
      let low = 0,
        high = indexes.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if (indexes[middle] <= last) low = middle + 1;
        else high = middle;
      }
      const position = indexes[low];
      if (position !== undefined) {
        last = position;
        matched++;
      }
    }
    return matched >= Math.ceil(transcript.length * 0.9);
  }
  // Course sites often embed the YouTube player, which this tab's access does not cover.
  function embeddedYouTubeId() {
    let best = '',
      bestArea = 0;
    for (const frame of document.querySelectorAll('iframe[src*="youtube"]')) {
      const url = URL.canParse(frame.src) ? new URL(frame.src) : null;
      const id =
        /^(?:www\.)?youtube(?:-nocookie)?\.com$/.test(url?.hostname || '') &&
        /^\/embed\/([\w-]{11})\/?$/.exec(url.pathname)?.[1];
      const { width, height } = frame.getBoundingClientRect();
      // "videoseries" is a playlist without a single video.
      if (id && id !== 'videoseries' && width * height > bestArea) {
        best = id;
        bestArea = width * height;
      }
    }
    return best;
  }
  root.DubDojoCaptionSources = {
    embeddedYouTubeId,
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
    readTimedCaptions,
    readUdemyTranscript,
    mergeTimedCues,
    observedCaptionUrls,
    readCaptionFile,
    matchesTranscript,
  };
})(globalThis);
