importScripts('core.js', 'lesson-core.js');
const {
  allowed,
  normalize,
  spokenLetters,
  speechRate,
  captionSettings,
  captionPosition,
  languages,
  languagePair,
  matchesLanguage,
  piperVoices,
} = DubDojoCore;
const owners = new Set();
let speech = null;
// A tab can navigate or reload without changing its URL or tab ID.
const send = ({ tabId, documentId }, message) => chrome.tabs.sendMessage(tabId, message, { documentId });
const post = (owner, message) => {
  if (!owner.closed) {
    try {
      owner.port.postMessage({ ...message, requestId: owner.requestId });
    } catch {}
  }
};
// The panel plays Piper voices. Everything else is spoken by Chrome.
const findVoice = async (name, language) =>
  piperVoices.find((v) => v.voiceName === name && v.lang === language) ||
  (await localVoices(language)).find((v) => v.voiceName === name);
const localVoices = async (language) =>
  (await chrome.tts.getVoices()).filter(
    (v) => matchesLanguage(v.lang, language) && !v.remote && !v.extensionId,
  );
function stopSpeech(owner) {
  if (speech?.owner === owner) {
    const { piper, timer } = speech;
    clearTimeout(timer);
    speech = null;
    if (piper) post(owner, { type: 'SPEECH_STOP' });
    else chrome.tts.stop();
  }
}
async function stop(owner, resume = true) {
  owner.generation++;
  owner.revision++;
  stopSpeech(owner);
  const { tabId, documentId, session } = owner;
  owner.tabId = null;
  owner.documentId = null;
  owner.session = null;
  if (tabId !== null) await send({ tabId, documentId }, { type: 'DD_STOP', session, resume }).catch(() => {});
}
function speak(owner, text, voice, seq = null) {
  stopSpeech(owner);
  const token = {
    owner,
    seq,
    id: crypto.randomUUID(),
    piper: piperVoices.includes(voice),
    tabId: owner.tabId,
    session: owner.session,
  };
  speech = token;
  const finish = (error) => {
    if (speech !== token) return;
    clearTimeout(token.timer);
    speech = null;
    if (seq !== null) void send(owner, { type: 'DD_FINISH', session: token.session, seq }).catch(() => {});
    else post(owner, { type: 'TEST_DONE' });
    if (error) {
      void stop(owner);
      post(owner, { type: 'ERROR', message: error });
      return;
    }
  };
  token.finish = finish;
  // The video waits for the first sound of a phrase.
  token.started = (seconds) => {
    if (speech === token && seq !== null)
      void send(owner, { type: 'DD_SPEAKING', session: token.session, seq, seconds }).catch(() => {});
  };
  token.timer = setTimeout(() => {
    if (speech === token) {
      finish('Голос не завершил чтение. Попробуйте другой голос.');
      if (token.piper) post(owner, { type: 'SPEECH_STOP' });
      else chrome.tts.stop();
    }
  }, 240000);
  if (token.piper) {
    post(owner, {
      type: 'SPEAK',
      id: token.id,
      text: normalize(text).slice(0, 2000),
      voiceName: voice.voiceName,
      rate: owner.rate,
    });
    return;
  }
  chrome.tts.speak(
    spokenLetters(text) || normalize(text),
    {
      voiceName: voice.voiceName,
      lang: voice.lang,
      rate: owner.rate,
      enqueue: false,
      onEvent: (event) => {
        if (event.type === 'end') finish();
        else if (['error', 'interrupted', 'cancelled'].includes(event.type))
          finish(event.type === 'error' ? 'Не удалось озвучить фразу. Попробуйте другой голос.' : undefined);
      },
    },
    () => {
      if (chrome.runtime.lastError) finish(chrome.runtime.lastError.message);
      else token.started();
    },
  );
}
// Only a new installation gets the open guide and a target language taken from Chrome.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason !== 'install') return;
  const language = languages.find((item) => matchesLanguage(chrome.i18n.getUILanguage(), item));
  void chrome.storage.local.set({
    firstRun: true,
    ...(language && language !== 'en' ? { targetLanguage: language } : {}),
  });
  void chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
});
chrome.action.onClicked.addListener((tab) => {
  if (tab.id) chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
});
chrome.runtime.onConnect.addListener((port) => {
  if (
    port.name !== 'dubdojo-panel' ||
    port.sender?.id !== chrome.runtime.id ||
    port.sender.url !== chrome.runtime.getURL('panel.html')
  )
    return;
  const owner = {
    port,
    tabId: null,
    session: null,
    closed: false,
    generation: 0,
    revision: 0,
    mode: 'text',
    voiceName: '',
    rate: 1,
    requestId: 0,
  };
  owners.add(owner);
  port.onDisconnect.addListener(() => {
    owner.closed = true;
    void stop(owner);
    owners.delete(owner);
  });
  port.onMessage.addListener((message) => {
    void handlePanelMessage(owner, message);
  });
});

async function acknowledgePanel(owner, message) {
  const { interrupted } = message;
  if (
    Number.isInteger(interrupted?.tabId) &&
    interrupted.tabId >= 0 &&
    /^[a-f0-9-]{36}$/i.test(interrupted.session || '')
  ) {
    await chrome.tabs
      .sendMessage(interrupted.tabId, { type: 'DD_STOP', session: interrupted.session }, { frameId: 0 })
      .catch(() => {});
  }
  if (!owner.closed) owner.port.postMessage({ type: 'CHANNEL_READY' });
}

// Every awaited browser operation can outlive the tab or be superseded by Stop.
async function startOperation(owner, message, generation) {
  const valid = () => !owner.closed && generation === owner.generation;
  if (!valid()) return;
  const synchronized = message.mode === 'text-synchronized';
  const mode = message.mode === 'voice' ? 'voice' : 'text';
  const pair = languagePair(message);
  let voice;
  if (mode === 'voice' || message.type === 'TEST_VOICE') {
    voice = await findVoice(message.voiceName, pair.targetLanguage);
    if (!valid()) return;
    if (!voice) throw new Error('Выберите локальный голос языка перевода или режим субтитров.');
    if (
      [...owners].some(
        (o) => o !== owner && ((o.mode === 'voice' && o.tabId !== null) || speech?.owner === o),
      )
    )
      throw new Error('Голос уже используется другой панелью DubDojo.');
  }
  owner.rate = speechRate(message.rate);
  if (message.type === 'TEST_VOICE') {
    if (valid()) {
      post(owner, { type: 'TEST_STARTED' });
      speak(owner, normalize(message.sample) || '1, 2, 3', voice);
    }
    return;
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!valid()) return;
  if (!tab?.id || !allowed(tab.url))
    throw new Error('Откройте видео YouTube или урок Udemy и нажмите значок DubDojo в этой вкладке.');
  if (
    message.expectedTabId !== undefined &&
    (tab.id !== message.expectedTabId || tab.url !== message.expectedUrl)
  )
    throw new Error('Видео изменилось. Запустите перевод ещё раз.');
  const lesson = DubDojoLessonCore.lessonIdentity(tab.url);
  if (message.expectedVideo && lesson?.id !== message.expectedVideo)
    throw new Error('Видео изменилось. Запустите перевод ещё раз.');
  if ([...owners].some((o) => o !== owner && o.tabId === tab.id))
    throw new Error('Эта вкладка уже подключена к другой панели DubDojo.');
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  if (!valid()) return;
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['core.js', 'lesson-core.js', 'locale.js', 'caption-sources.js', 'content.js'],
  });
  if (!valid()) return;
  if (
    [...owners].some(
      (o) =>
        o !== owner &&
        (o.tabId === tab.id ||
          (mode === 'voice' && ((o.mode === 'voice' && o.tabId !== null) || speech?.owner === o))),
    )
  )
    throw new Error('Озвучка или вкладка уже используются другой панелью DubDojo.');
  if (injection?.frameId !== 0 || !injection.documentId)
    throw new Error('Видео изменилось. Запустите перевод ещё раз.');
  owner.documentId = injection.documentId;
  owner.trackReceived = false;
  owner.tabId = tab.id;
  owner.mode = mode;
  owner.synchronized = synchronized;
  owner.language = pair.targetLanguage;
  owner.voiceName = message.voiceName || '';
  owner.voice = voice;
  owner.session = crypto.randomUUID();
  const session = owner.session;
  post(owner, { type: 'CONNECTED', session, tabId: tab.id, title: normalize(tab.title), lesson });
  const started = await send(owner, {
    type: 'DD_START',
    expectedUrl: tab.url,
    session,
    voice: mode === 'voice',
    synchronized,
    ...pair,
    uiLanguage: message.uiLanguage,
    settings: owner.captionAppearance,
    track: message.track,
    originalLevel: message.originalLevel,
  });
  if (!valid() || owner.session !== session) return;
  if (!started?.ok) throw new Error('Видео изменилось. Запустите перевод ещё раз.');
  post(owner, { type: 'LESSON_READY', session, documentId: owner.documentId });
}

async function deliverTranslation(owner, message, revision) {
  const cue = message.cue;
  if (!cue || !Number.isSafeInteger(cue.seq) || typeof cue.translated !== 'string') return;
  const tabId = owner.tabId,
    session = owner.session;
  const valid = () =>
    !owner.closed && owner.tabId === tabId && owner.session === session && owner.revision === revision;
  if (message.replay) {
    if (owner.mode !== 'voice') return;
    stopSpeech(owner);
    const replay = await send(owner, { type: 'DD_REPLAY', session, seq: cue.seq });
    if (!valid() || !replay?.accepted) return;
  }
  const reply = await send(owner, {
    type: 'DD_RESULT',
    session,
    seq: cue.seq,
    text: normalize(cue.translated),
  });
  if (!valid() || !reply?.accepted || owner.mode !== 'voice') return;
  const voice = await findVoice(owner.voiceName, owner.language);
  if (!valid()) return;
  if (!voice) throw new Error('Локальный голос больше недоступен. Выберите другой голос.');
  speak(owner, cue.translated, voice, cue.seq);
}

// A request owns a panel operation, a generation owns a connection attempt,
// and a revision owns one cue. Check the same boundaries on failure as on success.
async function handlePanelMessage(owner, message) {
  if (owner.closed || !Number.isSafeInteger(message?.requestId)) return;
  const incoming = message.requestId;
  let attempt = owner.generation;
  let cueRevision = null;
  try {
    if (message.type === 'HELLO') {
      await acknowledgePanel(owner, message);
      return;
    }
    if (message.type === 'CONNECT' || message.type === 'TEST_VOICE') {
      if (message.type === 'CONNECT') owner.captionAppearance = captionSettings(message.settings);
      owner.requestId = incoming;
      const stopping = stop(owner);
      attempt = owner.generation;
      await stopping;
      await startOperation(owner, message, attempt);
      return;
    }
    if (incoming !== owner.requestId) return;
    if (message.type === 'STOP') {
      await stop(owner);
      if (incoming === owner.requestId) post(owner, { type: 'STOPPED' });
    } else if (
      message.type === 'READY' &&
      owner.mode === 'voice' &&
      owner.tabId !== null &&
      message.session === owner.session &&
      Number.isFinite(message.start)
    ) {
      await send(owner, { type: 'DD_READY', session: owner.session, starts: [message.start] }).catch(
        () => {},
      );
    } else if (message.type === 'SPEAKING') {
      if (speech?.owner === owner && speech.id === message.id)
        speech.started(Number.isFinite(message.seconds) ? message.seconds : undefined);
    } else if (message.type === 'SPOKEN') {
      if (speech?.owner === owner && speech.id === message.id)
        speech.finish(message.error ? normalize(message.error) : undefined);
    } else if (message.type === 'PING') {
      if (owner.tabId !== null) {
        const { session } = owner;
        const reply = await send(owner, { type: 'DD_PING', session }).catch(() => null);
        if (owner.session !== session) return;
        if (!reply?.ok) {
          await stop(owner);
          if (incoming === owner.requestId) post(owner, { type: 'LESSON_DISCONNECTED', session });
          return;
        }
        if (Number.isFinite(reply.position))
          post(owner, { type: 'POSITION', session, position: reply.position });
      }
    } else if (message.type === 'SETTINGS') {
      owner.captionAppearance = captionSettings(message.settings);
      if (owner.tabId !== null)
        await send(owner, {
          type: 'DD_SETTINGS',
          session: owner.session,
          settings: owner.captionAppearance,
        });
    } else if (
      message.type === 'ORIGINAL_LEVEL' &&
      owner.tabId !== null &&
      message.session === owner.session
    ) {
      await send(owner, { type: 'DD_ORIGINAL_LEVEL', session: owner.session, level: message.level });
    } else if (
      message.type === 'SELECT_PLAYER' &&
      owner.tabId !== null &&
      message.session === owner.session &&
      Number.isInteger(message.index)
    ) {
      await send(owner, { type: 'DD_SELECT_PLAYER', session: owner.session, index: message.index });
    } else if (
      message.type === 'SEEK' &&
      owner.tabId !== null &&
      message.session === owner.session &&
      Number.isFinite(message.position)
    ) {
      await send(owner, { type: 'DD_SEEK', session: owner.session, position: message.position });
    } else if (
      message.type === 'PREPARED' &&
      owner.synchronized &&
      owner.tabId !== null &&
      message.session === owner.session
    ) {
      const { session } = owner;
      const reply = await send(owner, {
        type: 'DD_PREPARED',
        session,
        translations: message.translations,
      });
      if (owner.session !== session) return;
      if (!reply?.ok) throw new Error('Урок изменился. Подготовьте его заново.');
      post(owner, { type: 'PREPARED', session });
    } else if (
      message.type === 'PLAY' &&
      owner.synchronized &&
      owner.tabId !== null &&
      message.session === owner.session
    ) {
      const { session } = owner;
      const reply = await send(owner, { type: 'DD_PLAY', session }).catch(() => null);
      if (owner.session === session) post(owner, { type: 'PLAY_RESULT', session, ok: reply?.ok === true });
    } else if (
      message.type === 'RESULT' &&
      !owner.synchronized &&
      owner.tabId !== null &&
      message.session === owner.session
    ) {
      cueRevision = ++owner.revision;
      await deliverTranslation(owner, message, cueRevision);
    }
  } catch (error) {
    if (owner.closed || incoming !== owner.requestId || attempt !== owner.generation) return;
    if (cueRevision !== null && cueRevision !== owner.revision) return;
    await stop(owner);
    if (incoming === owner.requestId) post(owner, { type: 'ERROR', message: String(error.message || error) });
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (
    !message ||
    typeof message.session !== 'string' ||
    sender.id !== chrome.runtime.id ||
    !sender.tab?.id ||
    sender.frameId !== 0
  )
    return;
  const owner = [...owners].find(
    (o) => o.tabId === sender.tab.id && o.documentId === sender.documentId && o.session === message.session,
  );
  if (!owner) return;
  if (message.type === 'DD_CUE' && Number.isSafeInteger(message.seq)) {
    owner.revision++;
    stopSpeech(owner);
    post(owner, {
      type: 'CUE',
      session: owner.session,
      seq: message.seq,
      text: normalize(message.text),
      translated: owner.synchronized ? normalize(message.translated) : undefined,
      start: message.start,
      room: Number.isFinite(message.room) ? message.room : undefined,
    });
  } else if (message.type === 'DD_AHEAD' && owner.mode === 'voice' && Array.isArray(message.lines)) {
    post(owner, {
      type: 'AHEAD',
      session: owner.session,
      lines: message.lines
        .slice(0, 8)
        .filter((line) => Number.isFinite(line?.start))
        .map(({ start, text, room }) => ({
          start,
          text: normalize(text).slice(0, 2000),
          room: Number.isFinite(room) ? room : undefined,
        }))
        .filter(({ text }) => text),
    });
  } else if (message.type === 'DD_GAP' && owner.synchronized) {
    owner.revision++;
    post(owner, { type: 'RESET' });
  } else if (message.type === 'DD_RESET') {
    owner.revision++;
    stopSpeech(owner);
    post(owner, { type: 'RESET' });
  } else if (message.type === 'DD_TRACK' && owner.synchronized && !owner.trackReceived) {
    const { cues, duration } = message;
    if (!DubDojoLessonCore.validTrack(cues, duration)) {
      void stop(owner);
      post(owner, { type: 'ERROR', message: 'Некорректная дорожка субтитров. Проверьте текст и таймкоды.' });
      return;
    }
    owner.trackReceived = true;
    post(owner, { type: 'TRACK', session: owner.session, cues, duration });
  } else if (message.type === 'DD_PLAYERS' && Array.isArray(message.players)) {
    const players = message.players.slice(0, 50).map((player, index) => ({
      index,
      label: normalize(player?.label).slice(0, 100),
      hasSourceCC: player?.hasSourceCC === true,
      duration: Number.isFinite(player?.duration) ? player.duration : null,
    }));
    if (players.length) post(owner, { type: 'PLAYERS', session: owner.session, players });
  } else if (message.type === 'DD_SYNC_FAILED') {
    void stop(owner, false);
    post(owner, {
      type: 'ERROR',
      message: normalize(message.message),
      changed: message.changed === true,
    });
  } else if (message.type === 'DD_POSITION' && Number.isFinite(message.position))
    post(owner, {
      type: 'POSITION',
      session: owner.session,
      position: message.position,
      ended: message.ended === true,
    });
  else if (message.type === 'DD_EXPIRED') {
    const { session } = owner;
    void stop(owner);
    post(owner, { type: 'LESSON_DISCONNECTED', session });
  } else if (message.type === 'DD_DIAGNOSTICS') {
    post(owner, {
      type: 'DIAGNOSTICS',
      session: owner.session,
      player: message.player === true,
      captions: message.captions,
      embed: /^[\w-]{11}$/.test(message.embed) ? message.embed : '',
    });
  } else if (message.type === 'DD_CAPTION_POSITION') {
    const position = captionPosition(message.position);
    if (position) post(owner, { type: 'CAPTION_POSITION', session: owner.session, position });
  }
});
chrome.tabs.onRemoved.addListener((tabId) => {
  for (const owner of owners)
    if (owner.tabId === tabId) {
      void stop(owner, false);
      post(owner, { type: 'ERROR', message: 'Вкладка с уроком закрыта.' });
    }
});
