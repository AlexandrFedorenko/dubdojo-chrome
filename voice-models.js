// Model persistence is separate from the short-lived synthesis worker.
// Only a complete, verified model can replace the cached response.
(function (root) {
  const SOURCE =
    'https://huggingface.co/rhasspy/piper-voices/resolve/fec14c5593f04daee96577858146fbe02efa85b3/';
  const MODEL_BYTES = 63221984,
    STORE = 'dubdojo-voices';
  const models = {
    'dubdojo:piper-denis': [
      'ru/ru_RU/denis/medium/ru_RU-denis-medium.onnx',
      '879bc365cb14d1380e3f5ed6044162ccf54c99f6161871569b7f830aec3ce841',
    ],
    'dubdojo:piper-dmitri': [
      'ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium.onnx',
      '9ed9941bac7373f2ec1be36627e0e71a349a59ca5522d4363fd50701db05193a',
    ],
    'dubdojo:piper-lada': [
      'uk/uk_UA/lada/medium/uk_UA-lada-medium.onnx',
      '12a880820fa1088643a46c8d483624ca7df7bdca945c3496f5f9fa4386c75317',
    ],
  };

  const IDLE_TIMEOUT_MS = 60_000;
  const DOWNLOAD_ERROR = 'Не удалось скачать голос. Проверьте интернет и попробуйте ещё раз.';
  const INVALID_MODEL = 'Файл голоса загрузился с ошибкой. Попробуйте ещё раз.';
  const isPiper = (name) => Object.hasOwn(models, name);

  function modelInfo(name) {
    if (!isPiper(name)) throw new RangeError('Unknown Piper voice');
    const [path, checksum] = models[name];
    return { url: SOURCE + path, checksum };
  }

  async function cached(name) {
    const { url } = modelInfo(name);
    const store = await caches.open(STORE);
    return store.match(url);
  }

  async function readModel(url, signal, onProgress) {
    signal?.throwIfAborted();
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    // Reset the timeout on progress so slow connections can still finish.
    let timer = setTimeout(abort, IDLE_TIMEOUT_MS);
    let reader;
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      });
      if (!response.ok || !response.body) throw new Error(DOWNLOAD_ERROR);
      reader = response.body.getReader();
      const data = new Uint8Array(MODEL_BYTES);
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        controller.signal.throwIfAborted();
        if (done) break;
        if (value.length > MODEL_BYTES - size) {
          await reader.cancel().catch(() => {});
          return null;
        }
        clearTimeout(timer);
        timer = setTimeout(abort, IDLE_TIMEOUT_MS);
        data.set(value, size);
        size += value.length;
        onProgress?.(size / MODEL_BYTES);
      }
      return size === MODEL_BYTES ? data : null;
    } catch (cause) {
      signal?.throwIfAborted();
      throw new Error(DOWNLOAD_ERROR, { cause });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      reader?.releaseLock();
    }
  }

  async function download(name, { signal, onProgress } = {}) {
    const { url, checksum } = modelInfo(name);
    const data = await readModel(url, signal, onProgress);
    if (!data) throw new Error(INVALID_MODEL);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    const actual = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
    if (actual !== checksum) throw new Error(INVALID_MODEL);
    signal?.throwIfAborted();
    const store = await caches.open(STORE);
    signal?.throwIfAborted();
    try {
      await store.put(url, new Response(data));
    } catch (cause) {
      throw new Error('Не хватает места, чтобы сохранить голос.', { cause });
    }
    void navigator.storage?.persist?.().catch(() => {});
  }

  root.DubDojoVoiceModels = { cached, download, isPiper };
})(globalThis);
