/* Translates a full transcript in order. A checkpoint lets an interrupted run continue. */
(function (root) {
  const createCheckpoint = () => ({ translations: [], cache: new Map() });

  async function prepareLesson({ cues, translate, isCurrent, onProgress, checkpoint = createCheckpoint() }) {
    const { translations, cache } = checkpoint;
    for (let index = translations.length; index < cues.length; index++) {
      const { text } = cues[index];
      if (!cache.has(text)) {
        const translated = await translate(text);
        if (!isCurrent()) return;
        cache.set(text, translated);
      }
      translations.push(cache.get(text));
      onProgress(translations.length);
    }
    return translations;
  }
  root.DubDojoLessonPreparation = { prepareLesson, createCheckpoint };
})(globalThis);
