const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AudioLease } = require('../core.js');
const { lessonIdentity, parseCaptionFile, translatedSrt, sameTrack } = require('../lesson-core.js');

test('a video keeps its identity across playlists and transient parameters', () => {
  assert.deepEqual(lessonIdentity('https://www.youtube.com/watch?v=abcdefghijk&list=PL-01&t=15'), {
    id: 'https://www.youtube.com/watch?v=abcdefghijk',
  });
  assert.deepEqual(
    lessonIdentity('https://team.udemy.com/course/sample-course/learn/lecture/123/?start=15#overview'),
    { id: 'https://team.udemy.com/course/sample-course/learn/lecture/123' },
  );
  assert.deepEqual(lessonIdentity('https://example.org/player?lesson=2#part'), {
    id: 'https://example.org/player?lesson=2#part',
  });
  for (const invalid of [
    'http://example.org/lesson',
    'https://u:p@www.youtube.com/watch?v=abcdefghijk',
    'https://www.udemy.com/course/sample/',
  ]) {
    assert.equal(lessonIdentity(invalid), null);
  }
});

test('SRT and VTT import preserve timings and export translated text', () => {
  const srt =
    '2\r\n00:00:02,040 --> 00:00:03,000\r\nSecond\r\n\r\n1\r\n00:00:00,500 --> 00:00:01,250\r\nFirst';
  const vtt = 'WEBVTT\n\n00:00.500 --> 00:01.250\nFirst\n\n00:02.040 --> 00:03.000\nSecond';
  const cues = parseCaptionFile(srt, 'caption.SRT');
  assert.equal(sameTrack(cues, parseCaptionFile(vtt, 'caption.vtt')), true);
  assert.equal(sameTrack(cues, [{ ...cues[0], start: 0.4 }, cues[1]]), false);
  assert.deepEqual(parseCaptionFile(vtt, 'caption.json'), []);
  assert.match(translatedSrt(cues, ['Первая', 'Вторая']), /00:00:00,500 --> 00:00:01,250\nПервая/);
});

test('ducking restores volume and respects manual volume changes', () => {
  const video = { muted: false, volume: 0.8 };
  const lease = new AudioLease(video);
  lease.setLevel(0.25);
  assert.equal(video.volume, 0.2);
  lease.setLevel(0.5);
  assert.equal(video.volume, 0.4);
  assert.equal(lease.release(), true);
  assert.equal(video.volume, 0.8);
  lease.setLevel(0.25);
  video.volume = 0.6;
  lease.changed();
  assert.equal(lease.release(), false);
  assert.equal(video.volume, 0.6);
});

require('../transcript-panel.js');
const turn = () => new Promise((resolve) => setImmediate(resolve));
function filePanel() {
  const nodes = new Map();
  const get = (id) => {
    if (!nodes.has(id))
      nodes.set(id, {
        addEventListener(event, fn) {
          this[event] = fn;
        },
      });
    return nodes.get(id);
  };
  const state = { target: 'lesson-1' };
  globalThis.DubDojoTranscriptPanel.createTranscriptPanel({
    get,
    t: (text) => text,
    currentVideo: async () => state.target,
    importing: (value) => {
      state.pending = value;
    },
    imported: (value) => {
      state.track = value;
    },
  });
  const input = get('caption-file');
  const load = (text) => {
    input.files = [{ name: 'example.srt', size: 100, text }];
    input.change();
  };
  return { get, state, load };
}
const captions = '1\n00:00:00,000 --> 00:00:02,000\nHello.\n';

test('an import cannot follow the user to another page while reading the file', async () => {
  const { get, state, load } = filePanel();
  let finish;
  load(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await turn();
  assert.equal(state.pending, true);
  state.target = 'lesson-2';
  finish(captions);
  await turn();
  assert.equal(state.pending, false);
  assert.equal(state.track, null);
  assert.match(get('caption-file-status').textContent, /изменилось/);
});

test('a stale file read error cannot overwrite the latest successful import', async () => {
  const { get, state, load } = filePanel();
  let rejectOld;
  load(
    () =>
      new Promise((_, reject) => {
        rejectOld = reject;
      }),
  );
  await turn();
  load(async () => captions);
  await turn();
  rejectOld(new Error('Old error'));
  await turn();
  assert.equal(state.pending, false);
  assert.equal(state.track.cues[0].text, 'Hello.');
  assert.match(get('caption-file-status').textContent, /Загружено/);
});

test('an interrupted preparation continues without translating finished lines again', async () => {
  require('../lesson-preparation.js');
  const { prepareLesson, createCheckpoint } = globalThis.DubDojoLessonPreparation;
  const cues = ['First', 'Second', 'First'].map((text) => ({ text })),
    checkpoint = createCheckpoint(),
    calls = [];
  let current = true;
  const run = () =>
    prepareLesson({
      cues,
      checkpoint,
      isCurrent: () => current,
      onProgress: (done) => {
        if (done === 1) current = false;
      },
      translate: async (text) => {
        calls.push(text);
        return 'RU ' + text;
      },
    });
  assert.equal(await run(), undefined);
  current = true;
  assert.deepEqual(await run(), ['RU First', 'RU Second', 'RU First']);
  assert.deepEqual(calls, ['First', 'Second', 'Second']);
});
