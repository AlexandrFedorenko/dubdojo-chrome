/* Piper voices that run inside the extension. The voice files are downloaded once and kept on this device. */
(function (root) {
  const { piperVoices, spokenLetters } = root.DubDojoCore;
  const { cached, download, remove, isPiper, megabytes } = root.DubDojoVoiceModels;
  const MAX_PENDING_PHRASES = 2;
  const MAX_CACHED_CLIPS = 16;
  const WORKER_TIMEOUT_MS = 120_000;
  const pronunciations = {
    'npm run build': 'эн пи эм ран билд',
    'cdk synth': 'си ди кей синт',
    'cdk deploy': 'си ди кей диплой',
    npm: 'эн пи эм',
    cli: 'си эл ай',
    json: 'джейсон',
    yaml: 'ямл',
    iam: 'ай эй эм',
    sdk: 'эс ди кей',
    ec2: 'и си ту',
  };
  const terms = new RegExp(
    '(?<![\\p{L}\\p{N}_])(?:' + Object.keys(pronunciations).join('|') + ')(?![\\p{L}\\p{N}_])',
    'giu',
  );
  const spokenText = (text, language) => {
    const letters = spokenLetters(text) || text;
    return language === 'ru' ? letters.replace(terms, (term) => pronunciations[term.toLowerCase()]) : letters;
  };

  class Piper {
    constructor() {
      this.worker = null;
      this.active = null;
      this.queue = [];
      this.epoch = 0;
      this.id = 0;
      this.loaded = '';
      this.loading = null;
      this.clips = new Map();
      this.context = null;
      this.source = null;
      this.job = 0;
    }
    async downloaded(voiceName) {
      return Boolean(await cached(voiceName));
    }
    download(voiceName, options) {
      return download(voiceName, options);
    }
    async remove(voiceName) {
      if (this.loaded === voiceName) this.stop();
      await remove(voiceName);
    }
    // Keep work on this side of the worker boundary so obsolete requests can be discarded.
    ask(message, transfer = []) {
      return new Promise((resolve, reject) => {
        if (this.queue.length >= MAX_PENDING_PHRASES)
          this.queue.shift().reject(new DOMException('Superseded', 'AbortError'));
        this.queue.push({ message: { ...message, id: ++this.id }, transfer, resolve, reject });
        this.dispatch();
      });
    }
    dispatch() {
      if (this.active || !this.queue.length) return;
      const request = (this.active = this.queue.shift());
      const failed = () => new Error('Piper не смог создать аудио.');
      try {
        if (!this.worker) {
          const worker = (this.worker = new Worker('piper/worker.js'));
          worker.onmessage = ({ data }) => {
            const current = this.active;
            if (worker !== this.worker || !current || data.id !== current.message.id) return;
            clearTimeout(current.timer);
            this.active = null;
            if (data.error) current.reject(new Error('Piper не смог создать аудио.', { cause: data.error }));
            else current.resolve(data);
            this.dispatch();
          };
          worker.onerror = worker.onmessageerror = () => {
            if (worker === this.worker) this.reset(failed());
          };
        }
        request.timer = setTimeout(() => {
          if (this.active === request) this.reset(failed());
        }, WORKER_TIMEOUT_MS);
        request.timer.unref?.();
        this.worker.postMessage(request.message, request.transfer);
      } catch {
        this.reset(failed());
      }
    }
    load(voiceName) {
      if (this.loaded === voiceName) return this.loading;
      if (this.loaded) this.stop();
      const epoch = this.epoch;
      this.loaded = voiceName;
      const loading = (this.loading = (async () => {
        const saved = await cached(voiceName);
        if (epoch !== this.epoch) throw new DOMException('Superseded', 'AbortError');
        if (!saved) throw new Error('Голос ещё не скачан.');
        const model = await saved.arrayBuffer();
        if (epoch !== this.epoch) throw new DOMException('Superseded', 'AbortError');
        const threads = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
        const { lang, symbols, noise } = piperVoices.find((voice) => voice.voiceName === voiceName);
        await this.ask({ type: 'load', model, threads, lang, symbols, noise }, [model]);
      })());
      loading.catch(() => {
        if (this.loading === loading) this.loaded = '';
      });
      return loading;
    }
    // Phrases prepared in advance are reused when their turn comes.
    prepare(text, voiceName, rate) {
      const key = JSON.stringify([voiceName, rate, text]);
      let clip = this.clips.get(key);
      if (!clip) {
        const language = piperVoices.find((voice) => voice.voiceName === voiceName)?.lang;
        const loading = this.load(voiceName);
        clip = loading.then(() => {
          if (this.loading !== loading) throw new DOMException('Superseded', 'AbortError');
          return this.ask({ type: 'say', text: spokenText(text, language), rate });
        });
        this.clips.set(key, clip);
        clip.catch(() => {
          if (this.clips.get(key) === clip) this.clips.delete(key);
        });
        if (this.clips.size > MAX_CACHED_CLIPS) this.clips.delete(this.clips.keys().next().value);
      }
      return clip;
    }
    // Call during a click so that Chrome allows sound later.
    unlock() {
      this.context ??= new AudioContext();
      void this.context.resume().catch(() => {});
    }
    // Resolves to false when a newer phrase or a stop replaced this one.
    async speak(text, voiceName, rate, onStart) {
      this.stopPlayback();
      const clip = this.prepare(text, voiceName, rate);
      const job = this.job;
      let result;
      try {
        result = await clip;
      } catch (error) {
        if (job !== this.job) return false;
        throw error;
      }
      const { samples, sampleRate } = result;
      if (job !== this.job) return false;
      this.unlock();
      const audio = this.context.createBuffer(1, samples.length, sampleRate);
      audio.copyToChannel(samples, 0);
      return new Promise((resolve) => {
        const source = this.context.createBufferSource();
        this.source = {
          stop: () => {
            source.onended = null;
            source.stop();
            source.disconnect();
            resolve(false);
          },
        };
        source.buffer = audio;
        source.connect(this.context.destination);
        source.onended = () => {
          this.source = null;
          source.disconnect();
          resolve(true);
        };
        source.start();
        onStart?.(samples.length / sampleRate);
      });
    }
    stopPlayback() {
      this.job++;
      const source = this.source;
      this.source = null;
      source?.stop();
    }
    // After a seek the loaded voice stays ready. Only phrases that have not started are dropped.
    silence() {
      this.stopPlayback();
      const dropped = this.queue.filter(({ message }) => message.type === 'say');
      this.queue = this.queue.filter(({ message }) => message.type !== 'say');
      for (const { reject } of dropped) reject(new DOMException('Superseded', 'AbortError'));
    }
    stop() {
      this.stopPlayback();
      this.reset(new DOMException('Stopped', 'AbortError'));
    }
    reset(error) {
      this.epoch++;
      this.loading = null;
      this.worker?.terminate();
      this.worker = null;
      this.loaded = '';
      this.clips.clear();
      if (this.active) {
        clearTimeout(this.active.timer);
        this.active.reject(error);
        this.active = null;
      }
      for (const request of this.queue.splice(0)) request.reject(error);
    }
    close() {
      this.stop();
      void this.context?.close().catch(() => {});
      this.context = null;
    }
  }
  root.DubDojoPiper = { Piper, spokenText, isPiper, megabytes };
})(globalThis);
