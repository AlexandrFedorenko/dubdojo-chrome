const $ = (id) => document.getElementById(id);
const {
  Latest,
  speechRate,
  captionSettings,
  captionColors,
  captionPosition,
  languages,
  languagePair,
  matchesLanguage,
  normalize,
  piperVoices,
} = DubDojoCore;
let translator = null,
  controller = null,
  running = false,
  connecting = false,
  testing = false,
  generation = 0,
  requestId = 0,
  session = null,
  lastCue = null,
  settingsTouched = false,
  guiding = false;
let translationCheck = null;
let phase = 'idle';
let importingFile = false,
  importedTrack = null;
let preparedLesson = null,
  preparationDraft = null,
  activeLesson = null,
  waitingForTrack = false,
  choosingPlayer = false,
  embeddedVideo = '';
let preferredVoice = '',
  heardText = '',
  languageChecked = false;
let uiLanguage = 'en';
const languageName = (language) =>
  new Intl.DisplayNames([uiLanguage], { type: 'language' }).of(language) || language;
// {lang} is the language spoken in the video.
const t = (phrase, ...values) =>
  DubDojoLocale.translate(uiLanguage, String(phrase || ''), ...values).replace('{lang}', () =>
    languageName(readPair().sourceLanguage),
  );
const staticCopy = [];
if (document.createTreeWalker) {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode,
      original = node.textContent,
      text = original.trim();
    if (text)
      staticCopy.push([
        text,
        (value) => {
          node.textContent = original.replace(text, () => value);
        },
      ]);
  }
  for (const node of document.querySelectorAll('[aria-label]'))
    staticCopy.push([node.getAttribute('aria-label'), (value) => node.setAttribute('aria-label', value)]);
}
function setLanguage(language) {
  uiLanguage = ['ru', 'uk'].includes(language) ? language : 'en';
  $('ui-language').value = uiLanguage;
  if (document.documentElement) document.documentElement.lang = uiLanguage;
  for (const [text, update] of staticCopy) update(t(text));
  renderCaptionValues();
  $('player-state').textContent = t('Не подключено');
  $('captions-state').textContent = t('Не подключены');
  for (const id of ['source-language', 'target-language']) {
    const selected = $(id).value;
    const sorted = languages
      .map((language) => [language, languageName(language)])
      .sort((a, b) => a[1].localeCompare(b[1], uiLanguage));
    $(id).replaceChildren();
    for (const [language, name] of sorted) {
      const option = document.createElement('option');
      option.value = language;
      option.textContent = name;
      $(id).append(option);
    }
    $(id).value = selected;
  }
}
let lessonTabId = null;
let lessonPort = null;

const channel = DubDojoPanelChannel.createPanelChannel({
  getRequestId: () => requestId,
  getOperation: () => (running || connecting || testing ? { tabId: lessonTabId, session } : null),
  onInterrupted: () => stop(false, true),
  onMessage: handleMessage,
  onState(state) {
    controls();
    if (state === 'available') resumeNotice('Связь восстановлена. Можно снова запустить перевод.');
    else if (state === 'failed')
      status(
        'Связь с расширением не восстановилась. Попробуйте переподключиться или перезагрузить панель.',
        true,
      );
    else status('Восстанавливаем связь с расширением…');
  },
});
const { post } = channel;

function disconnectLessonPort() {
  const previous = lessonPort;
  lessonPort = null;
  previous?.disconnect();
}
function connectLessonPort(tabId, lesson, documentId) {
  disconnectLessonPort();
  if (!Number.isInteger(tabId)) return;
  try {
    const next = chrome.tabs.connect(tabId, { name: 'dubdojo-lesson:' + lesson, documentId });
    lessonPort = next;
    next.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      if (lessonPort !== next || session !== lesson) return;
      lessonPort = null;
      stop(false, true);
      resumeNotice('Связь с уроком прервалась. Запустите перевод ещё раз.');
    });
  } catch {
    // The service worker and heartbeat can still stop a tab without this port.
  }
}
let overlayPosition = null;
const readSettings = () =>
  captionSettings({
    size: Number($('caption-size').value),
    font: $('caption-font').value,
    color: Number($('caption-color').value),
    transparency: Number($('caption-transparency').value),
    original: $('caption-original').value === 'both',
    overlay: $('caption-overlay').checked !== false,
    position: overlayPosition,
  });
function renderCaptionValues(settings = readSettings()) {
  const color = captionColors[settings.color];
  const values = {
    'caption-size': settings.size + ' px',
    'caption-color': t(color.label),
    'caption-transparency': settings.transparency + '%',
  };
  for (const [id, value] of Object.entries(values)) {
    $(id + '-value').textContent = value;
    $(id).setAttribute('aria-valuetext', value);
  }
  const swatch = $('caption-color-swatch').style;
  if (color.css) swatch.setProperty('--caption-swatch', color.css);
  else swatch.removeProperty('--caption-swatch');
}
const readPair = () =>
  languagePair({ sourceLanguage: $('source-language').value, targetLanguage: $('target-language').value });

const voiceMode = () => $('mode').value === 'voice';
const syncMode = () => $('mode').value === 'text-synchronized';
const glossaryText = () => $('translation-glossary').value.trim().slice(0, 1600);
async function activeTab() {
  return (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
}
const currentVideo = async () => DubDojoLessonCore.lessonIdentity((await activeTab())?.url)?.id ?? null;
function seek(position) {
  if (running && Number.isFinite(position)) post({ type: 'SEEK', session, position });
}
const piper = new DubDojoPiper.Piper();
const { isPiper, megabytes } = DubDojoPiper;
let savedVoices = new Set(),
  systemVoicesLoaded = false;
const transcript = DubDojoTranscriptPanel.createTranscriptPanel({
  get: $,
  t,
  currentVideo,
  seek,
  importing: (pending) => {
    importingFile = pending;
    controls();
  },
  imported: (track) => {
    discardCheckpoint();
    importedTrack = track;
  },
  onError: (error) => status(error.message || String(error), true),
});
const tabs = ['lesson', 'settings'];
function selectTab(selected, focus = false) {
  for (const name of tabs) {
    const active = name === selected,
      tab = $(name + '-tab');
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    $(name + '-panel').hidden = !active;
    if (active && focus) tab.focus();
  }
}
for (const [index, name] of tabs.entries()) {
  const tab = $(name + '-tab');
  tab.addEventListener('click', () => selectTab(name));
  tab.addEventListener('keydown', (event) => {
    const destination = {
      ArrowLeft: tabs[1 - index],
      ArrowRight: tabs[1 - index],
      Home: tabs[0],
      End: tabs.at(-1),
    }[event.key];
    if (destination) {
      event.preventDefault();
      selectTab(destination, true);
    }
  });
}
$('source-language').value = 'en';
$('target-language').value = 'ru';
const clearCue = () => {
  lastCue = null;
  $('repeat').disabled = true;
  $('jump-current').hidden = true;
};
const status = (text, error = false) => {
  $('status').textContent = t(text);
  $('status').classList.toggle('error', error);
};
function setPhase(next, title = '', message = '') {
  phase = next;
  $('workflow').setAttribute('data-phase', next);
  $('workflow-title').textContent = t(title);
  $('workflow-title').hidden = !title;
  if (message) status(message);
  controls();
}
function previewStatus(message) {
  $('voice-test-status').textContent = t(message);
  $('voice-test-status').hidden = !message;
}
const modeHints = {
  text: 'Перевод появляется на видео по ходу просмотра.',
  'text-synchronized':
    'Сначала переводится весь текст видео, потом вы смотрите без задержек. Фразы можно сравнить и скачать в SRT.',
  voice: 'Голос читает перевод. Если голос не успевает, видео немного замедляется.',
};
function renderModeHint() {
  const voice = $('voice').value;
  const hints = [t(modeHints[$('mode').value])];
  if (voiceMode() && isPiper(voice) && !savedVoices.has(voice))
    hints.push(t('При первом запуске скачается голос, {0} МБ.', megabytes(voice)));
  $('mode-hint').textContent = hints.join(' ');
  $('mode-hint').hidden = running || connecting;
}
// The guide stays open for a new user until the first translated phrase.
function finishGuide() {
  if (!guiding) return;
  guiding = false;
  void chrome.storage.local.set({ firstRun: false });
}
const workflowBusy = () => running || connecting || testing || !!translationCheck;
function controls() {
  const connected = channel.state === 'available';
  const recovering = channel.state === 'recovering';
  const canReplay = voiceMode();
  $('repeat').hidden = !canReplay;
  $('repeat').disabled = !connected || !running || !canReplay || !lastCue;
  const busy = workflowBusy();
  $('retry-connection').hidden = connected || recovering;
  $('reload-panel').hidden = connected || recovering;
  $('jump-current').hidden = !running || !Number.isFinite(lastCue?.start);
  transcript.setBusy(busy);
  $('start').disabled = importingFile || (busy && phase !== 'ready') || !connected;
  $('stop').disabled = !busy || !connected;
  $('stop').hidden = !running && !connecting;
  $('mode').disabled = busy;
  $('voice').disabled = busy;
  for (const id of ['test-translation', 'translation-sample', 'translation-glossary']) $(id).disabled = busy;
  $('ui-language').disabled = busy;
  $('source-language').disabled = busy;
  $('target-language').disabled = busy;
  $('choose-voice').hidden = !voiceMode() || running || connecting;
  const actions = {
    waiting: 'Ждём субтитры',
    preparing: 'Подготовка…',
    access: 'Ждём нажатия на значок',
    ready: 'Смотреть с субтитрами',
    starting: 'Запускаем…',
    playing: 'Перевод включён',
  };
  const prepareAction = preparationDraft?.checkpoint.translations.length
    ? 'Продолжить подготовку'
    : 'Подготовить урок';
  $('access-icon').hidden = phase !== 'access';
  $('start').textContent = t(actions[phase] || (syncMode() ? prepareAction : 'Начать перевод'));
  $('stop').textContent = t(['preparing', 'access'].includes(phase) ? 'Отменить' : 'Остановить');
  $('rate').disabled = busy;
  renderModeHint();
  const lessonBusy = running || connecting;
  const hasVoice = !!$('voice').value;
  $('test-voice').disabled = lessonBusy || !!translationCheck || !hasVoice || !connected;
  $('test-voice').textContent = t(testing || sample ? 'Остановить пробу' : 'Послушать голос');
  $('refresh-voices').disabled = busy;
  $('download-voice').disabled = busy;
  $('voice-download').hidden = !isPiper($('voice').value) || savedVoices.has($('voice').value);
  $('voice-size').textContent = isPiper($('voice').value)
    ? t(
        'Этот голос нужно один раз скачать, {0} МБ. Потом он работает без интернета.',
        megabytes($('voice').value),
      )
    : '';
  $('delete-voice').hidden = !savedVoices.has($('voice').value);
  $('delete-voice').disabled = busy;
  $('stop-lesson-for-voice').hidden = !lessonBusy;
  const heavy = isPiper($('voice').value) && megabytes($('voice').value) > 100;
  $('voice-info').textContent = t(
    hasVoice
      ? heavy
        ? 'Этому голосу нужен быстрый компьютер. Если видео часто ждёт озвучку, выберите другой.'
        : isPiper($('voice').value) && !savedVoices.has($('voice').value)
          ? 'До скачивания звучит короткая запись на обычной скорости.'
          : 'Послушайте пример на выбранной скорости.'
      : 'Добавьте голос языка перевода в настройках системы.',
  );
  const voiceAvailability = lessonBusy
    ? 'Голос закреплён до остановки текущего урока.'
    : translationCheck
      ? 'Дождитесь завершения проверки перевода.'
      : !connected
        ? 'Проба голоса доступна после восстановления связи с расширением.'
        : '';
  $('voice-availability').textContent = t(voiceAvailability);
  $('voice-availability').hidden = !voiceAvailability;
}
async function openTranslator(pair, signal, monitor) {
  if (!('Translator' in self))
    throw new Error('Встроенный Translator API недоступен. Нужен поддерживаемый настольный Google Chrome.');
  const created = await Translator.create({ ...pair, signal, ...(monitor ? { monitor } : {}) });
  return DubDojoTranslation.withTerms(created, glossaryText());
}
// The players often do not say which language the captions use. Returns the other language or an empty string.
async function otherLanguage(text) {
  try {
    const { isReliable, languages } = await chrome.i18n.detectLanguage(text);
    const found = languages[0];
    return isReliable &&
      found?.percentage >= 70 &&
      !matchesLanguage(found.language, readPair().sourceLanguage)
      ? found.language
      : '';
  } catch {
    return '';
  }
}
const wrongLanguage =
  'Субтитры на другом языке. Выберите CC на языке видео ({lang}) в меню плеера или измените «Язык видео».';
const detectedLanguage = (language) =>
  t('Похоже, субтитры на другом языке: {0}. Выберите его в поле «Язык видео».', languageName(language));
async function checkHeardLanguage(text) {
  if (languageChecked) return;
  heardText += ' ' + text;
  if (heardText.length < 80) return;
  languageChecked = true;
  const attempt = generation;
  const other = await otherLanguage(heardText);
  if (other && attempt === generation) {
    stop(false);
    status(detectedLanguage(other), true);
  }
}
function checkedText(result) {
  const text = normalize(result);
  if (!text) throw new Error('Переводчик вернул пустую реплику.');
  return text;
}
function translate(text) {
  const active = translator;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Переводчик не ответил за 30 секунд. Запустите перевод ещё раз.')),
      30000,
    );
    Promise.resolve()
      .then(() => active.translate(text))
      .then(checkedText)
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  });
}
// Reading speed of a phrase. A translation longer than its place in the video is read up to a quarter faster.
let pace = 12.5;
const fitted = new Map();
function fittedRate(text, room) {
  const rate = speechRate($('rate').value);
  if (!fitted.has(text)) {
    const needed = text.length / (pace * rate) / Math.max(0.5, room);
    // Steps keep prepared phrases reusable.
    const faster = Number.isFinite(needed) ? Math.min(1.25, Math.max(1, Math.ceil(needed * 20) / 20)) : 1;
    fitted.set(text, rate * faster);
    if (fitted.size > 50) fitted.delete(fitted.keys().next().value);
  }
  return fitted.get(text);
}
async function prepareVoice(text, voiceName, room) {
  const rate = fittedRate(text, room);
  const clip = await piper.prepare(text, voiceName, rate);
  const seconds = clip?.samples?.length / clip?.sampleRate;
  if (text.length > 20 && seconds > 0) pace = pace * 0.5 + (text.length / (seconds * rate)) * 0.5;
}
function showCue(cue) {
  if (!running) return;
  finishGuide();
  if (syncMode() && phase === 'ready')
    setPhase('playing', 'Перевод включён', 'Управляйте паузой и перемоткой в плеере.');
  lastCue = cue;
  controls();
  $('current-cue').hidden = false;
  $('original').textContent = cue.text;
  $('translated').textContent = cue.translated;
  if (voiceMode()) fittedRate(normalize(cue.translated), cue.room);
  if (!syncMode()) post({ type: 'RESULT', session, cue });
}
// Translates and voices the coming phrases in order. A newer list replaces the previous one.
let aheadList = 0;
async function prepareAhead(lines) {
  const list = ++aheadList,
    voiceName = $('voice').value;
  const current = () => running && list === aheadList;
  try {
    for (const { text, room, start } of lines) {
      const translated = await pipeline.lookup(normalize(text));
      if (!current()) return;
      if (isPiper(voiceName)) await prepareVoice(translated, voiceName, room);
      if (!current()) return;
      post({ type: 'READY', session, start });
    }
  } catch {
    /* The phrase is prepared again and reports its error when its turn comes. */
  }
}
const pipeline = new Latest(
  (text) => translate(text),
  showCue,
  (error) => {
    stop(false);
    status(t('Ошибка перевода: {0}', t(error.message || error)), true);
  },
);
function resumeNotice(fallback) {
  const completed = preparationDraft?.checkpoint.translations.length;
  status(
    completed ? t('Сохранено фрагментов: {0}. Продолжите подготовку этого урока.', completed) : fallback,
  );
}
function discardCheckpoint() {
  if (!preparationDraft) return;
  preparationDraft = null;
  if (phase === 'idle') status('Настройки изменились. Подготовьте урок с новыми параметрами.');
  controls();
}
function checkpointFor(cues, duration, pair) {
  const key = JSON.stringify([activeLesson?.id, pair, glossaryText()]);
  if (
    preparationDraft?.key === key &&
    preparationDraft.duration === duration &&
    DubDojoLessonCore.sameTrack(preparationDraft.cues, cues)
  )
    return preparationDraft.checkpoint;
  const checkpoint = DubDojoLessonPreparation.createCheckpoint();
  preparationDraft = { key, cues, duration, checkpoint };
  return checkpoint;
}
async function prepare(cues, duration) {
  const attempt = generation,
    lesson = session,
    pair = readPair();
  const isCurrent = () => attempt === generation && session === lesson && running;
  const progress = (completed) => {
    $('download').value = completed / cues.length;
    status(
      t(
        'Переведено {0} из {1} фрагментов · {2}%',
        completed,
        cues.length,
        Math.round($('download').value * 100),
      ),
    );
  };
  try {
    const other = await otherLanguage(
      cues
        .slice(0, 40)
        .map((cue) => cue.text)
        .join(' ')
        .slice(0, 3000),
    );
    if (!isCurrent()) return;
    if (other) throw new Error(detectedLanguage(other));
    const checkpoint = checkpointFor(cues, duration, pair);
    $('download').hidden = false;
    setPhase('preparing', 'Готовим субтитры');
    progress(checkpoint.translations.length);
    const translations = await DubDojoLessonPreparation.prepareLesson({
      cues,
      translate,
      isCurrent,
      checkpoint,
      onProgress(completed) {
        if (isCurrent() && (completed === 1 || completed % 5 === 0 || completed === cues.length))
          progress(completed);
      },
    });
    if (!translations || !isCurrent()) return;
    preparedLesson = { translations, cues, duration, ...pair };
    post({ type: 'PREPARED', session: lesson, translations });
  } catch (error) {
    if (isCurrent()) {
      stop(false);
      status(t('Не удалось подготовить урок. {0}', t(error.message || error)), true);
    }
  }
}
// Downloads a Piper voice on first use and loads it, so the first phrase starts quickly.
async function ensureVoice(voiceName, signal, report) {
  if (!isPiper(voiceName)) return;
  const downloaded = await piper.downloaded(voiceName);
  signal.throwIfAborted();
  if (!downloaded) {
    $('download').hidden = false;
    $('download').value = 0;
    let shown = -1;
    try {
      await piper.download(voiceName, {
        signal,
        onProgress(part) {
          const percent = Math.floor(part * 100);
          if (percent === shown || signal.aborted) return;
          shown = percent;
          $('download').value = part;
          report(t('Скачиваем голос: {0}%', percent));
        },
      });
    } finally {
      if (!signal.aborted) $('download').hidden = true;
    }
  }
  signal.throwIfAborted();
  savedVoices.add(voiceName);
  controls();
  report('Загружаем голос…');
  await piper.load(voiceName);
}
$('download-voice').addEventListener('click', () => {
  stopSample();
  if (!workflowBusy()) return testVoice();
});
async function playPiper({ id, text, voiceName, rate }) {
  try {
    const started = (seconds) => post({ type: 'SPEAKING', id, seconds });
    if (await piper.speak(text, voiceName, (running && fitted.get(text)) || rate, started))
      post({ type: 'SPOKEN', id });
  } catch (error) {
    post({ type: 'SPOKEN', id, error: error.message || String(error) });
  }
}
let voiceListRevision = 0;
async function voices(showFeedback = false) {
  const revision = ++voiceListRevision;
  const language = readPair().targetLanguage;
  try {
    const rank = (voice) => {
      const quality = /premium|enhanced|премиум|улучшенн/i.test(voice.voiceName);
      const yuri = language === 'ru' && /^(?:yuri|юрий)(?:\b|\s|$)/i.test(voice.voiceName);
      return Number(quality) * 2 + Number(yuri);
    };
    const available = (await chrome.tts.getVoices())
      .filter((v) => matchesLanguage(v.lang, language) && !v.remote && !v.extensionId && v.voiceName)
      .sort((a, b) => rank(b) - rank(a) || a.voiceName.localeCompare(b.voiceName));
    const hasSystemVoice = available.length > 0;
    // Piper voices come first, so they are the default. They are downloaded on first use.
    const builtIn = piperVoices.filter((voice) => voice.lang === language);
    const saved = await Promise.all(
      builtIn.map((voice) => piper.downloaded(voice.voiceName).catch(() => false)),
    );
    if (revision !== voiceListRevision || language !== readPair().targetLanguage) return;
    // Read after the lookup, because the user may have chosen a voice meanwhile.
    const previous = preferredVoice || $('voice').value;
    systemVoicesLoaded = hasSystemVoice;
    savedVoices = new Set(builtIn.filter((_, index) => saved[index]).map((voice) => voice.voiceName));
    available.unshift(...builtIn);
    $('voice').replaceChildren();
    for (const voice of available) {
      const option = document.createElement('option');
      option.value = voice.voiceName;
      option.textContent = voice.label ? t(voice.label) : voice.voiceName;
      $('voice').append(option);
    }
    if (!available.length) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = t('Локальный голос не найден');
      $('voice').append(option);
    } else
      $('voice').value = available.some((v) => v.voiceName === previous) ? previous : available[0].voiceName;
    $('voice-state').textContent = t(available.length ? 'Доступен' : 'Не найден');
    if (showFeedback)
      previewStatus(available.length ? 'Список голосов обновлён.' : 'Локальный голос не найден');
  } catch {
    if (revision !== voiceListRevision) return;
    $('voice-state').textContent = t('Ошибка проверки');
    previewStatus('Не удалось получить список голосов. Нажмите «Обновить голоса».');
  }
  controls();
}
// Chrome can return an empty list until the system voices have loaded.
async function waitForVoices() {
  for (const delay of [0, 250, 750, 2000]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (systemVoicesLoaded) return;
    await voices();
  }
}
chrome.tts.onVoicesChanged?.addListener(() => {
  if (!workflowBusy()) void voices();
});
function stop(update = true, keepCheckpoint = false) {
  if (phase === 'access') markIcon(false);
  stopSample();
  piper.stop();
  fitted.clear();
  clearCue();
  $('player-state').textContent = t('Не подключено');
  $('captions-state').textContent = t('Не подключены');
  generation++;
  controller?.abort();
  controller = null;
  translationCheck?.abort();
  translationCheck = null;
  translator?.destroy?.();
  translator = null;
  pipeline.clear(true);
  running = false;
  connecting = false;
  testing = false;
  session = null;
  disconnectLessonPort();
  preparedLesson = null;
  transcript.setPrepared(null);
  heardText = '';
  languageChecked = false;
  choosingPlayer = false;
  $('player-picker').hidden = true;
  $('player-choice').replaceChildren();
  activeLesson = null;
  waitingForTrack = false;
  if (!keepCheckpoint) preparationDraft = null;
  hideCaptionActions();
  lessonTabId = null;
  $('original').textContent = '—';
  $('translated').textContent = '—';
  $('current-cue').hidden = true;
  $('recover-voice').hidden = true;
  post({ type: 'STOP' });
  $('download').hidden = true;
  $('lesson').hidden = true;
  setPhase('idle');
  if (update) status('Перевод остановлен. Звук урока восстановлен.');
}
function saveCaptionSettings(updatePlayer = true, persist = true) {
  settingsTouched = true;
  const settings = readSettings();
  renderCaptionValues(settings);
  $('caption-reset-position').disabled = !settings.position;
  if (persist) void chrome.storage.local.set({ captions: settings });
  if (updatePlayer && (running || connecting)) post({ type: 'SETTINGS', settings });
}
const captionSliders = ['caption-size', 'caption-color', 'caption-transparency'];
for (const id of captionSliders) $(id).addEventListener('input', () => saveCaptionSettings(true, false));
for (const id of [...captionSliders, 'caption-font', 'caption-original', 'caption-overlay']) {
  $(id).addEventListener('change', () => saveCaptionSettings());
}
$('caption-reset-position').addEventListener('click', () => {
  overlayPosition = null;
  saveCaptionSettings();
});
$('repeat').addEventListener('click', () => {
  if (!running || !lastCue) return;
  if (voiceMode()) post({ type: 'RESULT', session, cue: lastCue, replay: true });
});
$('jump-current').addEventListener('click', () => seek(lastCue?.start));
$('original-level').addEventListener('change', () => {
  const originalLevel = Number($('original-level').value);
  void chrome.storage.local.set({ originalLevel });
  if (running) post({ type: 'ORIGINAL_LEVEL', session, level: originalLevel });
});
$('stop').addEventListener('click', () => stop());
$('mode').addEventListener('change', () => {
  discardCheckpoint();
  controls();
  void chrome.storage.local.set({ mode: $('mode').value });
});
$('voice').addEventListener('change', () => {
  preferredVoice = $('voice').value;
  stopSample();
  previewStatus('');
  controls();
  void chrome.storage.local.set({ voice: $('voice').value });
});
$('ui-language').addEventListener('change', () => {
  setLanguage($('ui-language').value);
  controls();
  void voices();
  void checkModel();
  void chrome.storage.local.set({ uiLanguage });
});
$('translation-glossary').addEventListener('change', () => {
  discardCheckpoint();
  void chrome.storage.local.set({ translationGlossary: glossaryText() });
});
function modelFeedback(text, literal = false) {
  $('translation-status').textContent = literal ? text : t(text);
  $('translation-status').hidden = !text;
}
$('test-translation').addEventListener('click', async () => {
  const sample = $('translation-sample').value.trim();
  if (!sample) {
    modelFeedback('Введите короткую фразу на языке видео.');
    $('translation-sample').focus();
    return;
  }
  if (workflowBusy()) return;
  const check = new AbortController();
  translationCheck = check;
  controls();
  modelFeedback('Проверяем…');
  let client = null;
  try {
    client = await openTranslator(readPair(), check.signal);
    const result = checkedText(await client.translate(sample));
    if (!check.signal.aborted) modelFeedback(result, true);
  } catch (error) {
    if (!check.signal.aborted) modelFeedback(error.message || String(error));
  } finally {
    client?.destroy();
    if (translationCheck === check) {
      translationCheck = null;
      controls();
    }
  }
});
$('rate').addEventListener('change', () => {
  void chrome.storage.local.set({ rate: speechRate($('rate').value) });
});
$('source-language').addEventListener('change', () => {
  const previous = $('target-language').value,
    pair = readPair();
  discardCheckpoint();
  void chrome.storage.local.set(pair);
  if (pair.targetLanguage !== previous) {
    $('target-language').value = pair.targetLanguage;
    $('target-language').dispatchEvent(new Event('change'));
    return;
  }
  void checkModel();
  controls();
});
$('target-language').addEventListener('change', () => {
  discardCheckpoint();
  // The same language twice makes no sense, so the video language gives way.
  if ($('target-language').value === $('source-language').value)
    $('source-language').value = $('target-language').value === 'en' ? 'ru' : 'en';
  const { sourceLanguage, targetLanguage } = readPair();
  void chrome.storage.local.set({ sourceLanguage, targetLanguage });
  stopSample();
  $('voice').replaceChildren();
  preferredVoice = '';
  $('voice-state').textContent = t('Проверяем…');
  void voices();
  void checkModel();
  controls();
});
$('stop-lesson-for-voice').addEventListener('click', () => {
  if (!running && !connecting) return;
  stop();
  $('test-voice').focus();
});
$('refresh-voices').addEventListener('click', () => voices(true));
// A recorded example, so that a voice can be heard before it is downloaded.
let sample = null;
function stopSample() {
  sample?.pause();
  sample = null;
}
function playSample(voiceName) {
  const audio = (sample = new Audio('samples/' + voiceName.split('-').at(-1) + '.m4a'));
  const finish = (message) => {
    if (sample !== audio) return;
    sample = null;
    previewStatus(message);
    controls();
  };
  audio.onended = () => finish('Пример завершён.');
  audio.play().catch(() => finish('Не удалось воспроизвести пример.'));
  previewStatus('Воспроизводим пример…');
  controls();
}
$('delete-voice').addEventListener('click', async () => {
  const voiceName = $('voice').value;
  if (workflowBusy() || !savedVoices.has(voiceName)) return;
  try {
    await piper.remove(voiceName);
    savedVoices.delete(voiceName);
    previewStatus('Голос удалён с компьютера.');
  } catch {
    previewStatus('Не удалось удалить голос.');
  }
  controls();
});
$('choose-voice').addEventListener('click', () => {
  selectTab('settings');
  $('voice-heading').scrollIntoView();
  $('voice').focus();
});
async function testVoice() {
  if (isPiper($('voice').value)) piper.unlock();
  if (testing) {
    stop(false);
    previewStatus('Проба остановлена.');
    return;
  }
  const pair = readPair();
  const voiceName = $('voice').value,
    attempt = generation;
  requestId++;
  testing = true;
  controller = new AbortController();
  controls();
  try {
    await ensureVoice(voiceName, controller.signal, previewStatus);
  } catch (error) {
    if (attempt === generation) {
      stop(false);
      previewStatus(error.message);
    }
    return;
  }
  if (attempt !== generation) return;
  post({
    type: 'TEST_VOICE',
    ...pair,
    sample: DubDojoSpeechSamples[pair.targetLanguage],
    voiceName,
    rate: $('rate').value,
  });
  previewStatus('Воспроизводим пример…');
}
$('test-voice').addEventListener('click', () => {
  const voiceName = $('voice').value;
  if (sample) {
    stopSample();
    previewStatus('Проба остановлена.');
    controls();
  } else if (!testing && isPiper(voiceName) && !savedVoices.has(voiceName)) playSample(voiceName);
  else return testVoice();
});
// Chrome gives access to a tab only after a click on the toolbar icon, even while the panel is open.
async function tabWithAccess(initialTab, isCurrent) {
  let tab = initialTab;
  if (tab?.url && !DubDojoCore.allowed(tab.url))
    throw new Error('Откройте видео YouTube или урок Udemy и нажмите значок DubDojo в этой вкладке.');
  if (!tab?.url) {
    setPhase(
      'access',
      'Нажмите значок DubDojo вверху',
      'Он рядом с адресной строкой. Так Chrome разрешит доступ к этому видео, и перевод начнётся сам.',
    );
    markIcon(true);
    $('workflow').scrollIntoView?.({ block: 'end' });
  }
  while (isCurrent() && !DubDojoCore.allowed(tab?.url)) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    tab = await activeTab();
  }
  if (isCurrent() && phase === 'access') {
    markIcon(false);
    setPhase('preparing', 'Подключаем перевод');
  }
  return tab;
}
function markIcon(waiting) {
  void chrome.action.setBadgeBackgroundColor({ color: '#ff5b2e' });
  void chrome.action.setBadgeText({ text: waiting ? '!' : '' });
}
async function start() {
  if (channel.state !== 'available') return;
  if (phase === 'ready') {
    setPhase('starting', 'Субтитры готовы', 'Запускаем видео.');
    post({ type: 'PLAY', session });
    return;
  }
  if (importingFile || workflowBusy()) return;
  stopSample();
  $('recover-voice').hidden = true;
  if (voiceMode() && isPiper($('voice').value)) piper.unlock();
  const pair = readPair();
  $('original').lang = pair.sourceLanguage;
  if (voiceMode() && !$('voice').value) {
    status('Для выбранного языка нет доступного голоса.', true);
    $('recover-voice').hidden = false;
    return;
  }
  $('translated').lang = pair.targetLanguage;
  const attempt = ++generation;
  requestId++;
  connecting = true;
  setPhase('preparing', 'Подключаем перевод');
  controller = new AbortController();
  const track = importedTrack;
  let voiceFailed = false;
  try {
    // Pin the user's video before a possible language download.
    const initialTab = activeTab();
    status('Проверяем языковой пакет Chrome…');
    $('model-state').textContent = t('Подготовка…');
    const created = await openTranslator(pair, controller.signal, (monitor) => {
      monitor.addEventListener('downloadprogress', (event) => {
        if (attempt !== generation) return;
        $('download').hidden = false;
        $('download').value = event.loaded;
        status(t('Chrome загружает языковую модель: {0}%', Math.round(event.loaded * 100)));
      });
    });
    if (attempt !== generation) {
      created.destroy();
      return;
    }
    translator = created;
    if (voiceMode()) {
      voiceFailed = true;
      await ensureVoice($('voice').value, controller.signal, status);
      voiceFailed = false;
      if (attempt !== generation) return;
    }
    $('model-state').textContent = t('Готов');
    $('download').hidden = true;
    const tab = await tabWithAccess(await initialTab, () => attempt === generation);
    if (attempt !== generation) return;
    $('player-state').textContent = t('Подключаем…');
    $('captions-state').textContent = t('Ждём субтитры');
    status('Подключаем вкладку с видео…');
    post({
      type: 'CONNECT',
      ...pair,
      uiLanguage,
      mode: $('mode').value,
      voiceName: $('voice').value,
      rate: $('rate').value,
      settings: readSettings(),
      originalLevel: Number($('original-level').value),
      track,
      expectedTabId: tab.id,
      expectedUrl: tab.url,
      expectedVideo: track?.videoId,
    });
  } catch (error) {
    if (attempt !== generation) return;
    stop(false);
    status(error.message || String(error), true);
    if (voiceFailed) $('recover-voice').hidden = false;
    else $('model-state').textContent = t('Ошибка запуска');
  }
}
$('start').addEventListener('click', () => start());
$('player-choice').addEventListener('change', () => {
  const value = $('player-choice').value;
  if (!running || !choosingPlayer || value === '') return;
  choosingPlayer = false;
  $('player-picker').hidden = true;
  status('Подключаем вкладку с видео…');
  post({ type: 'SELECT_PLAYER', session, index: Number(value) });
});
$('recover-voice').addEventListener('click', () => {
  $('mode').value = 'text';
  void chrome.storage.local.set({ mode: 'text' });
  return start();
});
function hideCaptionActions() {
  embeddedVideo = '';
  for (const id of ['use-live-captions', 'import-instead', 'open-youtube']) $(id).hidden = true;
}
function displayDiagnostics({ player, captions, embed }) {
  const states = {
    received: syncMode() ? 'Получены с таймкодами' : 'Субтитры получены',
    ahead: 'Получены с таймкодами',
    preparing: 'Готовим перевод этого места…',
    webvtt: 'Получены с таймкодами',
    transcript: 'Получены из расшифровки',
    'loading-vtt': 'Читаем таймкоды субтитров Udemy…',
    'loading-transcript': 'Читаем расшифровку видео…',
    'waiting-track': 'Ждём расшифровку',
    'waiting-duration': 'Дождитесь загрузки длительности видео.',
    paused: 'Включите видео в плеере.',
    gap: 'Ждём следующую фразу',
    language: 'Другой язык субтитров',
    ad: 'Идёт реклама',
  };
  $('player-state').textContent = t(player || captions === 'ad' ? 'Найдено' : 'Не найдено');
  $('captions-state').textContent = t(states[captions] || 'Ждём фразу · включите CC');
  if (captions === 'ad') {
    if (phase !== 'ready') status('Идёт реклама. Перевод продолжится после неё.');
    return;
  }
  if (syncMode() && !waitingForTrack) {
    if (phase === 'playing') status('Управляйте паузой и перемоткой в плеере.');
    return;
  }
  if (choosingPlayer) return;
  hideCaptionActions();
  const site = /^https:\/\/([^/]+)/.exec(activeLesson?.id || '')?.[1] || '';
  const supported = site === 'www.youtube.com' || /(^|\.)udemy\.com$/.test(site);
  if (embed) {
    embeddedVideo = embed;
    $('open-youtube').hidden = false;
    status('Здесь вставлен ролик YouTube. Откройте его на YouTube, включите CC и нажмите значок DubDojo.');
    return;
  }
  if (!player)
    status(
      supported || !site
        ? 'Откройте видео и дождитесь загрузки плеера.'
        : 'HTML5-видео пока не найдено. Если плеер встроен, попробуйте открыть его отдельной вкладкой.',
    );
  else if (captions === 'language') status(wrongLanguage);
  else if (
    ['waiting-duration', 'paused', 'loading-vtt', 'loading-transcript', 'preparing'].includes(captions)
  )
    status(states[captions]);
  else if (captions === 'ahead') status('Следующие фразы готовятся заранее, поэтому голос читает подряд.');
  else if (voiceMode() && site === 'www.youtube.com' && ['received', 'gap'].includes(captions))
    status('Расшифровка этого видео не найдена, поэтому оно может замедляться и ждать голос.');
  else if (captions === 'received' || captions === 'gap') status('Управляйте паузой и перемоткой в плеере.');
  else {
    $('import-instead').hidden = !!importedTrack;
    $('use-live-captions').hidden = !waitingForTrack;
    if (!supported && site) {
      status(
        waitingForTrack
          ? 'Полной дорожки пока нет. Переводите текущие субтитры или импортируйте SRT/VTT.'
          : 'Включите в плеере CC на языке видео ({lang}) или импортируйте SRT/VTT.',
      );
      return;
    }
    status(
      waitingForTrack
        ? site !== 'www.youtube.com' && site
          ? 'Включите CC на языке видео ({lang}) и откройте расшифровку рядом с видео.'
          : 'Откройте описание видео, нажмите «Показать текст видео» и выберите язык видео ({lang}).'
        : 'Включите CC на языке видео ({lang}) и запустите видео.',
    );
  }
}
$('import-instead').addEventListener('click', () => {
  if (!running || $('import-instead').hidden) return;
  stop();
  selectTab('settings');
  $('file-import').open = true;
  $('caption-file').focus();
});
$('open-youtube').addEventListener('click', () => {
  if (!running || !embeddedVideo) return;
  const url = 'https://www.youtube.com/watch?v=' + embeddedVideo;
  stop(false);
  void chrome.tabs.create({ url });
});
$('use-live-captions').addEventListener('click', () => {
  if (!waitingForTrack) return;
  stop(false);
  $('mode').value = 'text';
  return start();
});
// The page closes its connection before the message about another video arrives.
let lastLesson = null;
// The next video of a course or a playlist starts without another click.
async function continueWithNextVideo(message) {
  const { id: previous, tabId } = lastLesson;
  stop(false);
  const attempt = generation;
  status('Открыто другое видео. Перевод продолжится сам.');
  for (let tries = 0; tries < 10; tries++) {
    // The old player stays on the page for a moment after the address changes.
    await new Promise((resolve) => setTimeout(resolve, 700));
    const tab = await activeTab();
    if (attempt !== generation || tab?.id !== tabId) break;
    const next = DubDojoLessonCore.lessonIdentity(tab.url)?.id;
    if (tries > 0 && next && next !== previous) return start();
  }
  if (attempt === generation) status(message, true);
}
function handleMessage(message) {
  if (message.requestId !== requestId) return;
  if (message.type === 'CONNECTED') {
    if (!connecting) {
      post({ type: 'STOP' });
      return;
    }
    session = message.session;
    lessonTabId = message.tabId;
    running = true;
    connecting = false;
    activeLesson = message.lesson;
    lastLesson = { id: message.lesson?.id, tabId: message.tabId };
    waitingForTrack = syncMode();
    if (waitingForTrack) setPhase('preparing', 'Ждём субтитры', 'Ищем дорожку субтитров открытого видео…');
    else setPhase('waiting', 'Ждём субтитры', 'Включите видео в плеере.');
    $('lesson').textContent = message.title || t('Видео');
    $('lesson').hidden = false;
  } else if (message.type === 'LESSON_READY' && running && message.session === session) {
    connectLessonPort(lessonTabId, session, message.documentId);
  } else if (message.type === 'PLAYERS' && running && message.session === session) {
    const select = $('player-choice');
    select.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = t('Выберите видео на странице');
    placeholder.disabled = true;
    select.append(placeholder);
    for (const player of message.players) {
      const option = document.createElement('option');
      option.value = String(player.index);
      const title = t('Видео {0}', player.index + 1);
      const duration = player.duration > 0 ? DubDojoLessonCore.timestamp(player.duration).split('.')[0] : '';
      const captions = player.hasSourceCC ? 'CC ' + readPair().sourceLanguage.toUpperCase() : '';
      option.textContent = [title, captions, duration, player.label].filter(Boolean).join(' · ');
      select.append(option);
    }
    select.value = '';
    choosingPlayer = true;
    $('player-picker').hidden = false;
    hideCaptionActions();
    status('Выберите видео на странице');
    select.focus();
  } else if (message.type === 'TRACK' && running && waitingForTrack && message.session === session) {
    waitingForTrack = false;
    hideCaptionActions();
    void prepare(message.cues, message.duration);
  } else if (message.type === 'PREPARED' && running && message.session === session) {
    preparationDraft = null;
    transcript.setPrepared(preparedLesson);
    $('download').hidden = true;
    setPhase('ready', 'Субтитры готовы', 'Запустите видео кнопкой выше или в плеере.');
  } else if (message.type === 'PLAY_RESULT' && running && message.session === session) {
    if (message.ok) setPhase('playing', 'Перевод включён', 'Управляйте паузой и перемоткой в плеере.');
    else setPhase('ready', 'Субтитры готовы', 'Нажмите Play в плеере.');
  } else if (message.type === 'CUE' && running && message.session === session) {
    hideCaptionActions();
    if (phase === 'waiting')
      setPhase('playing', 'Перевод включён', 'Управляйте паузой и перемоткой в плеере.');
    if (syncMode()) {
      if (message.translated) showCue(message);
      return;
    }
    clearCue();
    $('current-cue').hidden = false;
    $('original').textContent = message.text;
    $('translated').textContent = t('Переводим…');
    pipeline.push(message);
    if (!importedTrack) void checkHeardLanguage(message.text);
  } else if (message.type === 'AHEAD' && running && message.session === session) {
    void prepareAhead(message.lines);
  } else if (message.type === 'RESET') {
    clearCue();
    pipeline.clear();
    $('current-cue').hidden = true;
    $('original').textContent = '—';
    $('translated').textContent = '—';
  } else if (message.type === 'DIAGNOSTICS' && running && message.session === session) {
    displayDiagnostics(message);
  } else if (message.type === 'CAPTION_POSITION' && running && message.session === session) {
    const position = captionPosition(message.position);
    if (position) {
      overlayPosition = position;
      saveCaptionSettings(false);
    }
  } else if (message.type === 'SPEAK') void playPiper(message);
  else if (message.type === 'SPEECH_STOP') piper.silence();
  else if (message.type === 'TEST_DONE') {
    testing = false;
    controls();
    previewStatus('Пример завершён.');
  } else if (message.type === 'LESSON_DISCONNECTED' && message.session === session) {
    stop(false, true);
    resumeNotice('Связь с уроком прервалась. Запустите перевод ещё раз.');
  } else if (message.type === 'ERROR') {
    if (message.changed && lastLesson && !syncMode() && !importedTrack) {
      void continueWithNextVideo(message.message);
      return;
    }
    const preview = testing;
    stop(false);
    if (preview) previewStatus(message.message);
    else status(message.message, true);
  } else if (message.type === 'STOPPED') {
    running = false;
    connecting = false;
    testing = false;
    controls();
  }
}
$('retry-connection').addEventListener('click', channel.retry);
$('reload-panel').addEventListener('click', () => location.reload());
function pingLesson() {
  if (running || connecting || testing) post({ type: 'PING' });
}
let heartbeat = setInterval(pingLesson, 15000);
let modelCheck = 0;
async function checkModel() {
  const pair = readPair(),
    check = ++modelCheck,
    attempt = generation;
  const current = () => check === modelCheck && attempt === generation && !running && !connecting && !testing;
  if (!('Translator' in self)) {
    $('model-state').textContent = t('Недоступен');
    status('Translator API недоступен в этом браузере.', true);
    return;
  }
  try {
    const ready = await Translator.availability(pair);
    if (!current()) return;
    $('model-state').textContent = t(
      ready === 'available' ? 'Готов' : ready === 'unavailable' ? 'Недоступен' : 'Нужна загрузка',
    );
    status(
      ready === 'unavailable'
        ? 'Выбранная языковая пара недоступна на этом компьютере.'
        : ready === 'available'
          ? 'Откройте видео и нажмите «Начать перевод».'
          : 'При запуске Chrome скачает языковую модель.',
    );
  } catch {
    if (current()) $('model-state').textContent = t('Проверка при запуске');
  }
}
void (async () => {
  setLanguage('en');
  if (document.body) document.body.hidden = false;
  const saved = await chrome.storage.local.get([
    'mode',
    'voice',
    'rate',
    'captions',
    'sourceLanguage',
    'targetLanguage',
    'translationGlossary',
    'uiLanguage',
    'originalLevel',
    'firstRun',
  ]);
  // Do not overwrite settings if the user has already started interacting.
  if (!settingsTouched && !generation && !requestId) {
    const settings = captionSettings(saved.captions);
    $('caption-size').value = String(settings.size);
    $('caption-font').value = settings.font;
    $('caption-color').value = String(settings.color);
    $('caption-transparency').value = String(settings.transparency);
    $('caption-original').value = settings.original ? 'both' : 'translation';
    $('caption-overlay').checked = settings.overlay;
    overlayPosition = settings.position;
    $('caption-reset-position').disabled = !overlayPosition;
  }
  if (generation || requestId) return;
  setLanguage(saved.uiLanguage ?? chrome.i18n.getUILanguage().split('-')[0]);
  guiding = saved.firstRun === true;
  $('quick-start').open = guiding;
  $('translation-glossary').value =
    typeof saved.translationGlossary === 'string' ? saved.translationGlossary : '';
  if (['voice', 'text-synchronized'].includes(saved.mode)) $('mode').value = saved.mode;
  if ([0, 0.1, 0.2, 0.4, 0.6, 1].includes(saved.originalLevel))
    $('original-level').value = String(saved.originalLevel);
  if (!modelCheck) {
    const pair = languagePair(saved);
    $('source-language').value = pair.sourceLanguage;
    $('target-language').value = pair.targetLanguage;
  }
  preferredVoice = typeof saved.voice === 'string' ? saved.voice : '';
  if (
    saved.rate !== undefined &&
    [...$('rate').options].some((option) => Number(option.value) === speechRate(saved.rate))
  )
    $('rate').value = String(speechRate(saved.rate));
  controls();
  void checkModel();
  await waitForVoices();
})();
document.addEventListener?.('visibilitychange', () => {
  if (document.hidden && (running || connecting || testing)) stop();
});
window.addEventListener('pagehide', () => {
  channel.close();
  clearInterval(heartbeat);
  stop(false);
  piper.close();
});
window.addEventListener('pageshow', () => {
  // A cached panel keeps its JS heap but its ports and media context were closed.
  if (!channel.restore()) return;
  heartbeat = setInterval(pingLesson, 15000);
  controls();
  void checkModel();
});
