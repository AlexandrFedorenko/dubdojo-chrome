const $ = (id) => document.getElementById(id);
const {
  Latest,
  speechRate,
  captionSettings,
  captionColors,
  captionPosition,
  targetLanguages,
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
  settingsTouched = false;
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
const t = (phrase, ...values) => DubDojoLocale.translate(uiLanguage, String(phrase || ''), ...values);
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
  const names = new Intl.DisplayNames([uiLanguage], { type: 'language' });
  for (const option of $('target-language').options) option.textContent = names.of(option.value);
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
const readPair = () => languagePair({ targetLanguage: $('target-language').value });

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
const { isPiper } = DubDojoPiper;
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
for (const language of targetLanguages) {
  const option = document.createElement('option');
  option.value = language;
  $('target-language').append(option);
}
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
  $('target-language').disabled = busy;
  const actions = {
    waiting: 'Ждём субтитры',
    preparing: 'Подготовка…',
    ready: 'Смотреть с субтитрами',
    starting: 'Запускаем…',
    playing: 'Перевод включён',
  };
  const prepareAction = preparationDraft?.checkpoint.translations.length
    ? 'Продолжить подготовку'
    : 'Подготовить урок';
  $('start').textContent = t(actions[phase] || (syncMode() ? prepareAction : 'Начать перевод'));
  $('stop').textContent = t(phase === 'preparing' ? 'Отменить' : 'Остановить');
  $('rate').disabled = busy;
  const lessonBusy = running || connecting;
  const hasVoice = !!$('voice').value;
  $('test-voice').disabled = lessonBusy || !!translationCheck || !hasVoice || !connected;
  $('test-voice').textContent = t(testing ? 'Остановить пробу' : 'Послушать голос');
  $('refresh-voices').disabled = busy;
  $('download-voice').disabled = busy;
  $('voice-download').hidden = !isPiper($('voice').value) || savedVoices.has($('voice').value);
  $('stop-lesson-for-voice').hidden = !lessonBusy;
  $('voice-info').textContent = t(
    hasVoice
      ? 'Послушайте пример на выбранной скорости.'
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
// The players often do not say which language the captions use.
async function otherLanguage(text) {
  try {
    const { isReliable, languages } = await chrome.i18n.detectLanguage(text);
    return isReliable && languages[0]?.percentage >= 70 && !matchesLanguage(languages[0].language, 'en');
  } catch {
    return false;
  }
}
const wrongLanguage =
  'Субтитры на другом языке. Выберите английские CC в меню плеера и запустите перевод ещё раз.';
async function checkHeardLanguage(text) {
  if (languageChecked) return;
  heardText += ' ' + text;
  if (heardText.length < 80) return;
  languageChecked = true;
  const attempt = generation;
  if ((await otherLanguage(heardText)) && attempt === generation) {
    stop(false);
    status(wrongLanguage, true);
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
function showCue(cue) {
  if (!running) return;
  if (syncMode() && phase === 'ready')
    setPhase('playing', 'Перевод включён', 'Управляйте паузой и перемоткой в плеере.');
  lastCue = cue;
  controls();
  $('current-cue').hidden = false;
  $('original').textContent = cue.text;
  $('translated').textContent = cue.translated;
  if (!syncMode()) post({ type: 'RESULT', session, cue });
  if (voiceMode() && cue.ahead?.length) void prepareAhead(cue);
}
// While one phrase is spoken, translate and voice the next ones.
async function prepareAhead(cue) {
  const voiceName = $('voice').value,
    rate = speechRate($('rate').value);
  try {
    if (isPiper(voiceName)) await piper.prepare(cue.translated, voiceName, rate);
    if (!running || lastCue !== cue) return;
    for (const text of cue.ahead) {
      const translated = await pipeline.lookup(normalize(text));
      if (!running || lastCue !== cue) return;
      if (isPiper(voiceName)) await piper.prepare(translated, voiceName, rate);
      if (!running || lastCue !== cue) return;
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
    if (other) throw new Error(wrongLanguage);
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
    preparedLesson = { translations, cues, duration, targetLanguage: pair.targetLanguage };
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
  if (!workflowBusy()) return testVoice();
});
async function playPiper({ id, text, voiceName, rate }) {
  try {
    if (await piper.speak(text, voiceName, rate)) post({ type: 'SPOKEN', id });
  } catch (error) {
    post({ type: 'SPOKEN', id, error: error.message || String(error) });
  }
}
let voiceListRevision = 0;
async function voices(showFeedback = false) {
  const revision = ++voiceListRevision;
  const previous = preferredVoice || $('voice').value;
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
  piper.stop();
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
    modelFeedback('Введите короткую фразу на английском.');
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
$('target-language').addEventListener('change', () => {
  discardCheckpoint();
  void chrome.storage.local.set({ targetLanguage: readPair().targetLanguage });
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
async function testVoice() {
  if (isPiper($('voice').value)) piper.unlock();
  if (testing) {
    stop(false);
    previewStatus('Проба остановлена.');
    return;
  }
  const pair = readPair();
  const sample = {
    ru: 'Сегодня мы настроим первый проект. Сначала откроем редактор, а затем проверим, как работает приложение.',
    uk: 'Сьогодні ми налаштуємо перший проєкт. Спочатку відкриємо редактор, а потім перевіримо, як працює застосунок.',
  }[pair.targetLanguage];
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
  post({ type: 'TEST_VOICE', ...pair, sample, voiceName, rate: $('rate').value });
  previewStatus('Воспроизводим пример…');
}
$('test-voice').addEventListener('click', () => testVoice());
async function start() {
  if (channel.state !== 'available') return;
  if (phase === 'ready') {
    setPhase('starting', 'Субтитры готовы', 'Запускаем видео.');
    post({ type: 'PLAY', session });
    return;
  }
  if (importingFile || workflowBusy()) return;
  $('recover-voice').hidden = true;
  if (voiceMode() && isPiper($('voice').value)) piper.unlock();
  const pair = readPair();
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
    const tab = await initialTab;
    if (attempt !== generation) return;
    if (!tab?.id || !DubDojoCore.allowed(tab.url))
      throw new Error('Откройте видео YouTube или урок Udemy и нажмите значок DubDojo в этой вкладке.');
    $('model-state').textContent = t('Готов');
    $('download').hidden = true;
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
    webvtt: 'Получены с таймкодами',
    transcript: 'Получены из расшифровки',
    'loading-vtt': 'Читаем таймкоды субтитров Udemy…',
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
    status(
      'Здесь вставлен ролик YouTube. Откройте его на YouTube, включите английские CC и нажмите значок DubDojo.',
    );
    return;
  }
  if (!player)
    status(
      supported || !site
        ? 'Откройте видео и дождитесь загрузки плеера.'
        : 'HTML5-видео пока не найдено. Если плеер встроен, попробуйте открыть его отдельной вкладкой.',
    );
  else if (captions === 'language') status(wrongLanguage);
  else if (['waiting-duration', 'paused', 'loading-vtt'].includes(captions)) status(states[captions]);
  else if (captions === 'ahead') status('Следующие фразы готовятся заранее, поэтому голос читает подряд.');
  else if (voiceMode() && site === 'www.youtube.com' && ['received', 'gap'].includes(captions))
    status('Чтобы голос читал подряд, откройте описание видео и нажмите «Показать текст видео».');
  else if (captions === 'received' || captions === 'gap') status('Управляйте паузой и перемоткой в плеере.');
  else {
    $('import-instead').hidden = !!importedTrack;
    $('use-live-captions').hidden = !waitingForTrack;
    if (!supported && site) {
      status(
        waitingForTrack
          ? 'Полной дорожки пока нет. Переводите текущие субтитры или импортируйте SRT/VTT.'
          : 'Включите английские CC в плеере или импортируйте SRT/VTT.',
      );
      return;
    }
    status(
      waitingForTrack
        ? site !== 'www.youtube.com' && site
          ? 'Включите английские CC и откройте расшифровку рядом с видео.'
          : 'Откройте описание видео, нажмите «Показать текст видео» и выберите английский язык.'
        : 'Включите английские CC и запустите видео.',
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
      const captions = player.hasSourceCC ? 'CC EN' : '';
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
  else if (message.type === 'SPEECH_STOP') piper.stop();
  else if (message.type === 'TEST_DONE') {
    testing = false;
    controls();
    previewStatus('Пример завершён.');
  } else if (message.type === 'LESSON_DISCONNECTED' && message.session === session) {
    stop(false, true);
    resumeNotice('Связь с уроком прервалась. Запустите перевод ещё раз.');
  } else if (message.type === 'ERROR') {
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
          ? 'Включите английские CC в плеере.'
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
    'targetLanguage',
    'translationGlossary',
    'uiLanguage',
    'originalLevel',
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
  setLanguage(saved.uiLanguage);
  $('translation-glossary').value =
    typeof saved.translationGlossary === 'string' ? saved.translationGlossary : '';
  if (['voice', 'text-synchronized'].includes(saved.mode)) $('mode').value = saved.mode;
  if ([0, 0.1, 0.2, 0.4, 0.6, 1].includes(saved.originalLevel))
    $('original-level').value = String(saved.originalLevel);
  if (!modelCheck) $('target-language').value = languagePair(saved).targetLanguage;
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
