/* Shared caption, playback, and response handling without DOM access. */
(function (root) {
  const normalize = (text) =>
    String(text || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 2000);
  // Captions name sounds and speakers in brackets: [laughter], [Music], [ __ ]. They are not speech.
  // Code such as items[index] or [0] stays.
  const withoutSounds = (text) => {
    const speech = normalize(
      String(text || '')
        .replace(/(?<![\p{L}\p{N}_)\]])[[【]([^\]】]{0,60})[\]】]/gu, (tag, inside) =>
          /[\d"'=]/.test(inside) || !/^[\s_]*$|\p{L}{2}|[^\x00-\x7f]/u.test(inside) ? tag : ' ',
        )
        .replace(/[♪♫♬]|>>+/g, ' '),
    );
    return /^[(（][^()（）\d]{2,40}[)）]$/.test(speech) && speech.split(' ').length <= 3 ? '' : speech;
  };
  // A voice must not spell out the remaining brackets.
  const spokenLetters = (text) => normalize(String(text || '').replace(/[[\]{}【】♪♫♬]+/g, ' '));
  const speechRate = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(1.5, Math.max(0.75, n)) : 1;
  };
  // Languages of Chrome's built-in translator. Chrome confirms each pair before the lesson starts.
  const languages =
    'ar bg bn cs da de el en es fi fr he hi hr hu id it ja kn ko lt mr nl no pl pt ro ru sk sl sv ta te th tr uk vi zh'.split(
      ' ',
    );
  // Chinese, Japanese and Thai are written without spaces between words.
  const unspaced = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Thai}]/u;
  const tokens =
    /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Thai}]\p{M}*|[^\s\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Thai}]+/gu;
  const joinText = (left, right) =>
    left && right && !(unspaced.test(left.at(-1)) && unspaced.test(right[0]))
      ? left + ' ' + right
      : left + right;
  // Optional voices, best choice for each language first.
  // These voices were trained with the first 154 sounds of the table and their own variation.
  const ukrainianHigh = { lang: 'uk', symbols: 154, noise: [0.667, 0.8] };
  const piperVoices = [
    { voiceName: 'dubdojo:piper-denis', lang: 'ru', label: 'Денис' },
    { voiceName: 'dubdojo:piper-dmitri', lang: 'ru', label: 'Дмитрий' },
    { voiceName: 'dubdojo:piper-natasha', lang: 'ru', label: 'Наташа' },
    { voiceName: 'dubdojo:piper-lada', lang: 'uk', label: 'Лада' },
    { voiceName: 'dubdojo:piper-tetiana', label: 'Татьяна', ...ukrainianHigh },
    { voiceName: 'dubdojo:piper-mykyta', label: 'Никита', ...ukrainianHigh },
    { voiceName: 'dubdojo:piper-oleksa', label: 'Алекса', ...ukrainianHigh },
  ];
  function languagePair(value = {}) {
    const known = (language, fallback) => (languages.includes(language) ? language : fallback);
    const sourceLanguage = known(value.sourceLanguage, 'en');
    const targetLanguage = known(value.targetLanguage, 'ru');
    return {
      sourceLanguage,
      targetLanguage:
        targetLanguage !== sourceLanguage ? targetLanguage : sourceLanguage === 'en' ? 'ru' : 'en',
    };
  }
  const languageAliases = { iw: 'he', nb: 'no', nn: 'no', in: 'id' };
  function matchesLanguage(tag, language) {
    const code = String(tag || '')
      .toLowerCase()
      .replace('_', '-')
      .replace(/^[a-z]+/, (base) => languageAliases[base] ?? base);
    return code === language || code.startsWith(language + '-');
  }
  function cueAt(cues, time) {
    let low = 0,
      high = cues.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (cues[mid].start <= time) low = mid + 1;
      else high = mid;
    }
    return low > 0 && time < cues[low - 1].end ? cues[low - 1] : null;
  }
  function vttSeconds(timestamp) {
    const match = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/.exec(timestamp);
    return match
      ? Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000
      : NaN;
  }
  const vttEntities = { amp: '&', lt: '<', gt: '>', nbsp: ' ', lrm: '\u200e', rlm: '\u200f' };
  function parseWebVtt(source) {
    const [header, ...blocks] = source
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .split(/\n[\t ]*\n+/);
    if (!/^WEBVTT(?:[\t ].*)?(?:\n|$)/.test(header)) return [];
    const cues = [];
    for (const block of blocks) {
      if (/^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(block)) continue;
      const lines = block.split('\n');
      const index = lines[0].includes('-->') ? 0 : 1;
      const match = /^\s*(\S+)[\t ]+-->[\t ]+(\S+)(?:[\t ]|$)/.exec(lines[index] || '');
      if (!match) continue;
      const start = vttSeconds(match[1]);
      const end = vttSeconds(match[2]);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
      const text = normalize(
        lines
          .slice(index + 1)
          .join(' ')
          .replace(/<[^<>\n]*>/g, '')
          .replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, entity) => vttEntities[entity]),
      );
      if (text) cues.push({ start, end, text });
    }
    return cues;
  }
  async function readResponseText(response, maxBytes) {
    if (!response.body) return '';
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const chunks = [];
    let bytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > maxBytes) {
          void reader.cancel().catch(() => {});
          throw new RangeError('Response body exceeds its size limit.');
        }
        chunks.push(decoder.decode(value, { stream: true }));
      }
      chunks.push(decoder.decode());
      return chunks.join('');
    } finally {
      reader.releaseLock();
    }
  }
  // Udemy can show a transcript without timestamps. Its cues have no start or end.
  function speechBlocks(cues) {
    const blocks = [];
    for (const cue of cues) {
      const block = blocks.at(-1);
      const sentence = block && /[.!?…。！？؟।][”’»"'」』)\]]*$/u.test(block.text);
      if (
        !block ||
        sentence ||
        cue.start - block.end > 0.75 ||
        cue.end - block.start > 14 ||
        block.text.length + cue.text.length > 200
      ) {
        blocks.push({ ...cue, parts: [cue] });
      } else {
        block.text = joinText(block.text, cue.text);
        if (Number.isFinite(cue.end)) block.end = Math.max(block.end, cue.end);
        block.parts.push(cue);
      }
    }
    return blocks;
  }
  // YouTube's automatic captions grow word by word in a scrolling window.
  // Collect each word once and release whole phrases.
  class RollingCaptions {
    constructor() {
      this.clear();
    }
    // Text still on screen after a seek belongs to the old position.
    clear(visible = '') {
      this.shown = RollingCaptions.split(visible);
      this.words = [];
      this.changedAt = 0;
    }
    static split(text) {
      return normalize(String(text || '').replace(/\[[^\]]*\]|>>/g, ' ')).match(tokens) ?? [];
    }
    push(text, time) {
      const next = RollingCaptions.split(text);
      if (!next.length) return;
      const { shown } = this;
      let overlap = Math.min(shown.length, next.length);
      while (
        overlap &&
        !next.slice(0, overlap).every((word, index) => word === shown[shown.length - overlap + index])
      )
        overlap--;
      // One equal word is a coincidence unless it is the entire window.
      // A shared beginning means YouTube corrected the last words.
      if (overlap < 2 && overlap < shown.length && overlap < next.length) {
        let same = 0;
        while (same < shown.length && same < next.length && shown[same] === next[same]) same++;
        overlap = same > 1 ? same : 0;
        if (overlap) this.words.length = Math.max(0, this.words.length - (shown.length - same));
      }
      this.shown = next;
      if (overlap === next.length) return;
      this.words.push(...next.slice(overlap));
      this.changedAt = time;
    }
    take(time) {
      const limit = this.words.length && unspaced.test(this.words[0]) ? 40 : 16,
        ready = this.words.slice(0, limit);
      let count = ready.findIndex((word, index) => index > 1 && /[.!?…。！？؟।][”’"'」』)]*$/.test(word)) + 1;
      if (!count && ready.length === limit)
        count = ready.findLastIndex((word, index) => index > 3 && /[,;:、，；،]$/.test(word)) + 1 || limit;
      if (!count && time - this.changedAt >= 1) count = ready.length;
      return this.words.splice(0, count).reduce(joinText, '');
    }
  }
  const unit = (value) => Math.max(0, Math.min(1, value));
  const captionPosition = (value) =>
    Number.isFinite(value?.x) && Number.isFinite(value?.y) ? { x: unit(value.x), y: unit(value.y) } : null;
  const captionColors = [
    { label: 'По умолчанию', css: null },
    { label: 'Белый', css: '#ffffff' },
    { label: 'Жёлтый', css: '#ffe568' },
    { label: 'Зелёный', css: '#9af38a' },
    { label: 'Голубой', css: '#82e9ff' },
    { label: 'Розовый', css: '#ffabc9' },
  ];
  const captionFonts = ['plex', 'system', 'serif', 'monospace'];
  const legacyCaptionSizes = { small: 14, normal: 18, large: 24 };
  const boundedInteger = (value, min, max, fallback) =>
    Number.isFinite(value) ? Math.round(Math.max(min, Math.min(max, value))) : fallback;
  const captionSettings = (value = {}) => ({
    size: boundedInteger(
      value?.size,
      12,
      40,
      typeof value?.size === 'string' && Object.hasOwn(legacyCaptionSizes, value.size)
        ? legacyCaptionSizes[value.size]
        : 18,
    ),
    font: captionFonts.includes(value?.font) ? value.font : 'plex',
    color: boundedInteger(value?.color, 0, captionColors.length - 1, 0),
    transparency: boundedInteger(value?.transparency, 0, 100, value?.background === 'soft' ? 25 : 0),
    original: value?.original !== false,
    overlay: value?.overlay !== false,
    position: captionPosition(value?.position),
  });
  // Stable address of a video. YouTube and Udemy lose playlist, time and tracking parameters.
  // Other HTTPS pages can still have a standard HTML5 player.
  const videoId = (value) => {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
      if (url.hostname === 'www.youtube.com') {
        const video = url.searchParams.get('v') || '';
        return url.pathname === '/watch' && /^[\w-]{11}$/.test(video)
          ? url.origin + '/watch?v=' + video
          : null;
      }
      if (url.hostname !== 'udemy.com' && !url.hostname.endsWith('.udemy.com')) return url.href;
      const lecture = /^\/course\/[^/]+\/learn\/lecture\/\d+(?=\/?$)/.exec(url.pathname);
      return lecture && url.origin + lecture[0];
    } catch {
      return null;
    }
  };
  const allowed = (value) => videoId(value) !== null;
  class Cache {
    constructor(limit = 256) {
      this.limit = limit;
      this.items = new Map();
    }
    get(key) {
      if (!this.items.has(key)) return undefined;
      const value = this.items.get(key);
      this.items.delete(key);
      this.items.set(key, value);
      return value;
    }
    set(key, value) {
      this.items.delete(key);
      this.items.set(key, value);
      while (this.items.size > this.limit) this.items.delete(this.items.keys().next().value);
    }
    clear() {
      this.items.clear();
    }
  }
  class Latest {
    constructor(translate, deliver, failure) {
      this.translate = translate;
      this.deliver = deliver;
      this.failure = failure;
      this.version = 0;
      this.clear(true);
    }
    push(cue) {
      this.pending = { ...cue, text: normalize(cue.text), version: ++this.version };
      if (!this.lesson.busy) void this.drain(this.lesson);
    }
    clear(newLesson = false) {
      this.version++;
      this.pending = null;
      // A translator from a closed lesson may take seconds to reject cancellation.
      if (newLesson) this.lesson = { cache: new Cache(), running: new Map(), busy: false };
    }
    // A line prepared ahead and the same line on screen share one translation.
    lookup(text, lesson = this.lesson) {
      const cached = lesson.cache.get(text);
      if (cached !== undefined) return Promise.resolve(cached);
      let request = lesson.running.get(text);
      if (!request) {
        request = (async () => {
          const translated = normalize(await this.translate(text));
          if (!translated) throw new Error('Переводчик вернул пустой ответ.');
          lesson.cache.set(text, translated);
          return translated;
        })().finally(() => lesson.running.delete(text));
        lesson.running.set(text, request);
      }
      return request;
    }
    async drain(lesson) {
      lesson.busy = true;
      try {
        while (lesson === this.lesson && this.pending) {
          const cue = this.pending;
          this.pending = null;
          try {
            const translated = await this.lookup(cue.text, lesson);
            if (cue.version === this.version) this.deliver({ ...cue, translated });
          } catch (error) {
            if (cue.version === this.version) this.failure(error);
          }
        }
      } finally {
        lesson.busy = false;
      }
    }
  }
  // Holds or slows the video through its speed. The player never sees a pause, so its button does not
  // flicker, and every real pause belongs to the user.
  class PlaybackLease {
    constructor(video) {
      this.video = video;
      this.owned = false;
      this.base = video.playbackRate || 1;
      this.applied = this.base;
      this.speed = 1;
    }
    apply() {
      const rate = this.owned ? 0 : Math.round(this.base * this.speed * 100) / 100;
      if (this.video.playbackRate === rate) return;
      this.applied = rate;
      this.video.playbackRate = rate;
    }
    // The user or the player has chosen another speed.
    changed() {
      const rate = this.video.playbackRate;
      if (rate === this.applied) return;
      if (rate > 0) this.base = rate;
      this.applied = rate;
      this.apply();
    }
    pause() {
      if (this.video.paused || this.video.ended) return this.owned;
      this.owned = true;
      this.apply();
      return true;
    }
    setSpeed(speed) {
      this.speed = speed;
      this.apply();
    }
    release() {
      this.owned = false;
      this.speed = 1;
      this.apply();
    }
  }
  class AudioLease {
    constructor(video) {
      this.video = video;
      this.muteOwned = false;
      this.volumeOwned = false;
    }
    get owned() {
      return this.muteOwned || this.volumeOwned;
    }
    mute() {
      this.setLevel(0);
    }
    setLevel(level) {
      this.changed();
      if (this.video.muted && !this.muteOwned) return;
      if (level === 0) {
        if (this.volumeOwned) this.video.volume = this.originalVolume;
        this.volumeOwned = false;
        this.muteOwned = true;
        this.video.muted = true;
        return;
      }
      if (!this.volumeOwned) this.originalVolume = this.video.volume ?? 1;
      this.appliedVolume = this.originalVolume * level;
      this.volumeOwned = level < 1;
      this.video.volume = this.appliedVolume;
      this.muteOwned = false;
      this.video.muted = false;
    }
    changed() {
      if (this.muteOwned && !this.video.muted) this.muteOwned = false;
      if (this.volumeOwned && this.video.volume !== this.appliedVolume) this.volumeOwned = false;
    }
    release() {
      this.changed();
      const restore = this.owned;
      if (this.volumeOwned) this.video.volume = this.originalVolume;
      if (this.muteOwned) this.video.muted = false;
      this.volumeOwned = false;
      this.muteOwned = false;
      return restore;
    }
  }
  const api = {
    normalize,
    withoutSounds,
    spokenLetters,
    speechRate,
    languages,
    piperVoices,
    languagePair,
    matchesLanguage,
    cueAt,
    parseWebVtt,
    readResponseText,
    speechBlocks,
    RollingCaptions,
    captionSettings,
    captionColors,
    captionPosition,
    videoId,
    allowed,
    Cache,
    Latest,
    PlaybackLease,
    AudioLease,
  };
  root.DubDojoCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
