/* Video identity and local caption imports. */
(function (root) {
  const { normalize, parseWebVtt } = root.DubDojoCore;
  const MAX_CAPTION_BYTES = 2 * 1024 * 1024;
  const MAX_CUES = 12000;

  function lessonIdentity(input) {
    const id = typeof input === 'string' && input.length <= 2048 ? root.DubDojoCore.videoId(input) : null;
    return id ? { id } : null;
  }

  // Untimed transcripts have no duration. Timed tracks must be chronological.
  function validTrack(cues, duration) {
    if (!Array.isArray(cues) || !cues.length || cues.length > MAX_CUES) return false;
    const timed = duration !== undefined;
    if (timed && (!Number.isFinite(duration) || duration <= 0)) return false;
    let previous = 0;
    for (const cue of cues) {
      if (typeof cue?.text !== 'string' || cue.text.length > 2000 || !cue.text.trim()) return false;
      if (!timed) {
        if (cue.start !== undefined || cue.end !== undefined) return false;
        continue;
      }
      if (
        !Number.isFinite(cue.start) ||
        !Number.isFinite(cue.end) ||
        cue.start < previous ||
        cue.start >= duration ||
        cue.end <= cue.start
      )
        return false;
      previous = cue.start;
    }
    return true;
  }

  function parseCaptionFile(source, name) {
    const extension = name.toLowerCase().split('.').at(-1);
    if (!['vtt', 'srt'].includes(extension)) return [];
    const text =
      extension === 'vtt'
        ? source
        : 'WEBVTT\n\n' +
          source
            .replace(/^\uFEFF/, '')
            .replace(
              /^(\d{2,}:[0-5]\d:[0-5]\d),(\d{3})([\t ]+-->[\t ]+\d{2,}:[0-5]\d:[0-5]\d),(\d{3})/gm,
              '$1.$2$3.$4',
            );
    const cues = parseWebVtt(text);
    if (cues.length > MAX_CUES) return [];
    return cues.sort((a, b) => a.start - b.start || a.end - b.end);
  }

  function trackWithinDuration(cues, duration) {
    return cues
      .filter((cue) => cue.start < duration)
      .map((cue) => ({ ...cue, end: Math.min(cue.end, duration) }));
  }

  function sameTrack(previous, current) {
    return (
      previous.length === current.length &&
      previous.every(
        (cue, index) =>
          cue.text === current[index].text &&
          cue.start === current[index].start &&
          cue.end === current[index].end,
      )
    );
  }

  function timestamp(seconds, asSrt = false) {
    let remaining = Math.max(0, Math.round(seconds * 1000));
    const parts = [];
    for (const unit of [3600000, 60000, 1000]) {
      parts.push(String(Math.floor(remaining / unit)).padStart(2, '0'));
      remaining %= unit;
    }
    return parts.join(':') + (asSrt ? ',' : '.') + String(remaining).padStart(3, '0');
  }

  function translatedSrt(cues, translations) {
    return cues
      .map(
        (cue, index) =>
          index +
          1 +
          '\n' +
          timestamp(cue.start, true) +
          ' --> ' +
          timestamp(cue.end, true) +
          '\n' +
          normalize(translations[index]) +
          '\n',
      )
      .join('\n');
  }

  root.DubDojoLessonCore = {
    lessonIdentity,
    validTrack,
    MAX_CAPTION_BYTES,
    MAX_CUES,
    parseCaptionFile,
    trackWithinDuration,
    sameTrack,
    timestamp,
    translatedSrt,
  };
  if (typeof module !== 'undefined') module.exports = root.DubDojoLessonCore;
})(globalThis);
