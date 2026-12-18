const $ = (id) => document.getElementById(id);
const pairs = ['ru', 'uk'];
const pair = (targetLanguage) => ({ sourceLanguage: 'en', targetLanguage });
const nanoOptions = (targetLanguage) => ({
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: [targetLanguage] }],
});
let controller = null;

async function inspect() {
  $('capability').textContent = 'Translator API: недоступен';
  if ('Translator' in self) {
    const results = await Promise.allSettled(
      pairs.map((language) => Translator.availability(pair(language))),
    );
    $('capability').textContent =
      'Translator API · ' +
      results.map((result, index) => pairs[index] + ': ' + (result.value || 'ошибка')).join(' · ');
  }
}
async function inspectNano() {
  if (!('LanguageModel' in self)) {
    $('nano').textContent = 'Gemini Nano · API не найден';
    return;
  }
  const results = await Promise.allSettled(
    ['en', ...pairs].map((language) => LanguageModel.availability(nanoOptions(language))),
  );
  $('nano').textContent =
    'Gemini Nano · ' +
    results
      .map(
        (result, index) =>
          ['en', 'ru', 'uk'][index] + ': ' + (result.value || result.reason?.name || 'ошибка'),
      )
      .join(' · ');
}
async function inspectWebGpu() {
  try {
    $('webgpu').textContent =
      'WebGPU · ' + ((await navigator.gpu?.requestAdapter()) ? 'адаптер доступен' : 'адаптер недоступен');
  } catch {
    $('webgpu').textContent = 'WebGPU · адаптер недоступен';
  }
}
void Promise.allSettled([inspect(), inspectNano(), inspectWebGpu()]);

async function run(language) {
  controller = new AbortController();
  for (const id of pairs) $(id).disabled = true;
  $('cancel').disabled = false;
  $('results').replaceChildren();
  $('status').textContent = 'Подготавливаем модель…';
  let translator;
  const started = performance.now();
  try {
    translator = await Translator.create({
      ...pair(language),
      signal: controller.signal,
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', (event) => {
          $('download').hidden = false;
          $('download').value = event.loaded;
          $('status').textContent = 'Загрузка языкового пакета: ' + Math.round(event.loaded * 100) + '%';
        });
      },
    });
    if ($('with-terms').checked)
      translator = DubDojoTranslation.withTerms(
        translator,
        'S3 bucket = бакет S3\n' + 'npm run build = npm run build',
      );
    const ready = performance.now();
    for (const text of DubDojoCases) {
      const before = performance.now();
      const translation = await translator.translate(text, { signal: controller.signal });
      const source = document.createElement('dt'),
        target = document.createElement('dd');
      source.textContent = text;
      target.textContent = translation + ' · ' + Math.round(performance.now() - before) + ' мс';
      $('results').append(source, target);
    }
    $('status').textContent =
      'Готово · подготовка ' +
      Math.round(ready - started) +
      ' мс · перевод ' +
      Math.round(performance.now() - ready) +
      ' мс';
  } catch (error) {
    $('status').textContent = 'Перевод не выполнен: ' + error.name + ' ' + error.message;
  } finally {
    for (const id of pairs) $(id).disabled = false;
    $('cancel').disabled = true;
    $('download').hidden = true;
    translator?.destroy();
    controller = null;
  }
}
for (const language of pairs) {
  $(language).disabled = !('Translator' in self);
  $(language).addEventListener('click', () => void run(language));
}
$('cancel').addEventListener('click', () => controller?.abort());
window.addEventListener('pagehide', () => controller?.abort());
