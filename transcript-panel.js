/* Caption file import and the prepared transcript in the side panel. */
(function (root) {
  const { MAX_CAPTION_BYTES, parseCaptionFile, timestamp, translatedSrt } = root.DubDojoLessonCore;
  const PAGE_SIZE = 25;

  function createTranscriptPanel({ get, t, currentVideo, imported, importing = () => {}, seek, onError }) {
    let prepared = null;
    let page = 0;
    let importVersion = 0;

    function feedback(id, message) {
      get(id).textContent = t(message);
    }
    function bind(id, event, run, section) {
      get(id).addEventListener(event, () => {
        Promise.resolve()
          .then(run)
          .catch((error) => {
            if (section) feedback(section, error.message || 'Не удалось выполнить действие.');
            else onError(error);
          });
      });
    }
    function button(label, run) {
      const element = document.createElement('button');
      element.type = 'button';
      element.textContent = label;
      element.addEventListener('click', run);
      return element;
    }
    function setBusy(value) {
      get('caption-file').disabled = value;
      get('clear-caption-file').disabled = value;
    }
    function renderComparison() {
      get('compare-section').hidden = !prepared;
      const list = get('prepared-lines');
      list.replaceChildren();
      if (!prepared || !get('compare-section').open) return;
      const total = Math.ceil(prepared.cues.length / PAGE_SIZE);
      const first = page * PAGE_SIZE;
      for (const [index, cue] of prepared.cues.slice(first, first + PAGE_SIZE).entries()) {
        const source = document.createElement('dt');
        source.textContent = cue.text;
        source.lang = prepared.sourceLanguage;
        const translation = document.createElement('dd');
        translation.textContent = prepared.translations[first + index];
        translation.lang = prepared.targetLanguage;
        list.append(source, translation);
        if (Number.isFinite(cue.start)) {
          const action = document.createElement('dd');
          action.append(button(timestamp(cue.start), () => seek(cue.start)));
          list.append(action);
        }
      }
      get('compare-previous').disabled = page === 0;
      get('compare-next').disabled = page + 1 >= total;
      get('download-srt').hidden = !Number.isFinite(prepared.duration);
      get('compare-page').textContent = t('Страница {0} из {1}', page + 1, total);
    }
    function setPrepared(value) {
      prepared = value;
      page = 0;
      renderComparison();
    }
    function downloadSrt() {
      if (!prepared || !Number.isFinite(prepared.duration)) return;
      const text = translatedSrt(prepared.cues, prepared.translations);
      const url = URL.createObjectURL(new Blob([text], { type: 'application/x-subrip;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'dubdojo-' + prepared.targetLanguage + '.srt';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    }

    bind('compare-section', 'toggle', renderComparison);
    bind('compare-previous', 'click', () => {
      if (page > 0) page--;
      renderComparison();
    });
    bind('compare-next', 'click', () => {
      if ((page + 1) * PAGE_SIZE < prepared?.cues.length) page++;
      renderComparison();
    });
    bind('download-srt', 'click', downloadSrt);
    bind(
      'caption-file',
      'change',
      async () => {
        const input = get('caption-file');
        const file = input.files[0];
        const version = ++importVersion;
        imported(null);
        get('clear-caption-file').hidden = !file;
        feedback('caption-file-status', '');
        importing(Boolean(file));
        if (!file) return;
        try {
          if (file.size > MAX_CAPTION_BYTES) throw new Error('Файл субтитров должен быть не больше 2 МБ.');
          const [videoId, source] = await Promise.all([currentVideo(), file.text()]);
          if (version !== importVersion) return;
          if (!videoId)
            throw new Error('Откройте видео YouTube или урок Udemy и нажмите значок DubDojo в этой вкладке.');
          const cues = parseCaptionFile(source, file.name);
          if (!cues.length) throw new Error('Не удалось прочитать SRT или VTT с таймкодами.');
          if (videoId !== (await currentVideo()))
            throw new Error('Видео изменилось. Запустите перевод ещё раз.');
          if (version !== importVersion) return;
          imported({ cues, videoId });
          get('caption-file-status').textContent = t('Загружено реплик: {0}', cues.length);
        } catch (error) {
          if (version !== importVersion) return;
          input.value = '';
          get('clear-caption-file').hidden = true;
          throw error;
        } finally {
          if (version === importVersion) importing(false);
        }
      },
      'caption-file-status',
    );
    bind('clear-caption-file', 'click', () => {
      importVersion++;
      importing(false);
      imported(null);
      get('caption-file').value = '';
      get('clear-caption-file').hidden = true;
      feedback('caption-file-status', '');
    });
    return { setBusy, setPrepared };
  }

  root.DubDojoTranscriptPanel = { createTranscriptPanel };
})(globalThis);
