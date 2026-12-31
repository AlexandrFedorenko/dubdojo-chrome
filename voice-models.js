// Model persistence is separate from the short-lived synthesis worker.
// Only a complete, verified model can replace the cached response.
(function (root) {
  // A downloaded voice is found by its address, so the first revision must stay for the voices that use it.
  const SOURCE = 'https://huggingface.co/rhasspy/piper-voices/resolve/';
  const FIRST = 'fec14c5593f04daee96577858146fbe02efa85b3/',
    SECOND = 'b35e8d70c72a6e090b48d2886a80bce91d8a9593/';
  const MEDIUM = 63221984,
    HIGH = 114204024;
  const STORE = 'dubdojo-voices';
  const models = {
    'dubdojo:piper-denis': [
      FIRST + 'ru/ru_RU/denis/medium/ru_RU-denis-medium.onnx',
      '879bc365cb14d1380e3f5ed6044162ccf54c99f6161871569b7f830aec3ce841',
    ],
    'dubdojo:piper-dmitri': [
      FIRST + 'ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium.onnx',
      '9ed9941bac7373f2ec1be36627e0e71a349a59ca5522d4363fd50701db05193a',
    ],
    'dubdojo:piper-lada': [
      FIRST + 'uk/uk_UA/lada/medium/uk_UA-lada-medium.onnx',
      '12a880820fa1088643a46c8d483624ca7df7bdca945c3496f5f9fa4386c75317',
    ],
    'dubdojo:piper-natasha': [
      SECOND + 'ru/ru_RU/natasha/medium/ru_RU-natasha-medium.onnx',
      'e8b6fda373e043e0e45d806c92eb782aec3b92e7c04633f44eecde6cd9538b7e',
    ],
    'dubdojo:piper-mykyta': [
      SECOND + 'uk/uk_UA/mykyta/high/uk_UA-mykyta-high.onnx',
      '081d253cd246d7d4d698c6dd147b74cad498dafd213527887a3a490519138243',
      HIGH,
    ],
    'dubdojo:piper-oleksa': [
      SECOND + 'uk/uk_UA/oleksa/high/uk_UA-oleksa-high.onnx',
      'e5524d8d6b3685abd6daa616edae22c782b1eaa1541c0e5922183cf5f2d155b7',
      HIGH,
    ],
    'dubdojo:piper-tetiana': [
      SECOND + 'uk/uk_UA/tetiana/high/uk_UA-tetiana-high.onnx',
      '1206d8447b99632badeb63d6132241f76cf551874e5254eb8836db36aed7c85c',
      HIGH,
    ],
  };

  const IDLE_TIMEOUT_MS = 60_000;
  const DOWNLOAD_ERROR = 'Не удалось скачать голос. Проверьте интернет и попробуйте ещё раз.';
  const INVALID_MODEL = 'Файл голоса загрузился с ошибкой. Попробуйте ещё раз.';
  const isPiper = (name) => Object.hasOwn(models, name);

  function modelInfo(name) {
    if (!isPiper(name)) throw new RangeError('Unknown Piper voice');
    const [path, checksum, bytes = MEDIUM] = models[name];
    return { url: SOURCE + path, checksum, bytes };
  }

  async function cached(name) {
    const { url } = modelInfo(name);
    const store = await caches.open(STORE);
    return store.match(url);
  }

  async function readModel(url, bytes, signal, onProgress) {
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
      const data = new Uint8Array(bytes);
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        controller.signal.throwIfAborted();
        if (done) break;
        if (value.length > bytes - size) {
          await reader.cancel().catch(() => {});
          return null;
        }
        clearTimeout(timer);
        timer = setTimeout(abort, IDLE_TIMEOUT_MS);
        data.set(value, size);
        size += value.length;
        onProgress?.(size / bytes);
      }
      return size === bytes ? data : null;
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
    const { url, checksum, bytes } = modelInfo(name);
    const data = await readModel(url, bytes, signal, onProgress);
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

  async function remove(name) {
    const store = await caches.open(STORE);
    await store.delete(modelInfo(name).url);
  }
  const megabytes = (name) => Math.round(modelInfo(name).bytes / 1e6);

  root.DubDojoVoiceModels = { cached, download, remove, isPiper, megabytes };
})(globalThis);
