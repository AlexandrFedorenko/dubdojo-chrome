/* Runs a Piper voice: espeak-ng turns text into phonemes, ONNX Runtime turns phonemes into sound. */
importScripts('ort.wasm.min.js', 'piper_phonemize.js');
const SAMPLE_RATE = 22050;
let session = null,
  language = '',
  knownSymbols = Infinity,
  variation = [],
  assets = null;
const file = async (name, type) => {
  const response = await fetch(name);
  if (!response.ok) throw new Error('Missing ' + name);
  return response[type]();
};
async function load({ model, lang, threads, symbols = Infinity, noise = [0.5, 0.333] }) {
  ort.env.wasm.numThreads = self.crossOriginIsolated ? threads : 1;
  ort.env.wasm.wasmPaths = new URL('.', location.href).href;
  assets ??= await Promise.all([
    file('piper_phonemize.wasm', 'arrayBuffer'),
    file('piper_phonemize.data', 'arrayBuffer'),
    file('phonemes.json', 'json'),
  ]);
  const previous = session;
  session = null;
  await previous?.release();
  session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
  language = lang;
  knownSymbols = symbols;
  variation = noise;
}
async function phonemeIds(text) {
  const [binary, data, ids] = assets,
    lines = [];
  // The phonemizer is a command line program, so every phrase needs a fresh instance.
  const program = await createPiperPhonemize({
    print: (line) => lines.push(line),
    printErr() {},
    wasmBinary: binary,
    getPreloadedPackage: () => data,
    locateFile: (name) => name,
  });
  program.callMain([
    '-l',
    language,
    '--input',
    JSON.stringify([{ text }]),
    '--espeak_data',
    '/espeak-ng-data',
  ]);
  const result = [...ids['^'], ...ids._];
  for (const line of lines)
    for (const phoneme of JSON.parse(line).phonemes)
      if (ids[phoneme]?.[0] < knownSymbols) result.push(...ids[phoneme], ...ids._);
  return [...result, ...ids.$];
}
async function say({ text, rate }) {
  const ids = await phonemeIds(text);
  const { output } = await session.run({
    input: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(ids.length)), [1]),
    scales: new ort.Tensor('float32', Float32Array.of(variation[0], 1 / rate, variation[1]), [3]),
  });
  // Each phrase uses its own full volume range, as in Piper itself.
  const samples = Float32Array.from(output.data);
  const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0.01);
  return { samples: samples.map((value) => value / peak), sampleRate: SAMPLE_RATE };
}
let queue = Promise.resolve();
onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      const result = data.type === 'load' ? await load(data) : await say(data);
      postMessage({ id: data.id, ...result }, result ? [result.samples.buffer] : []);
    } catch (error) {
      postMessage({ id: data.id, error: String(error?.message || error) });
    }
  });
};
