/* Built-in voices in Chrome: first download, preview and voice-over with phrases prepared ahead.
   The translation and the video are supplied by the test. Voice files are read from DUBDOJO_VOICE_MODELS when it is
   set, otherwise they are downloaded (about 63 MB each). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { withChrome, supplyVoices } = require('./chrome.cjs');
const url = 'https://www.youtube.com/watch?v=abcdefghijk';
const lines = [
  [1, 'First, open the editor.', 'Сначала откроем редактор.'],
  [
    4,
    'Now create a file.',
    'Теперь создадим новый файл и добавим в него первую функцию, которая складывает два числа.',
  ],
  [8, 'Run the tests.', 'Запустим тесты.'],
  [12, 'Everything works.', 'Всё работает.'],
];
const rows = lines
  .map(
    ([at, text]) =>
      `<transcript-segment-view-model><span class="ytwTranscriptSegmentViewModelTimestamp">0:${String(at).padStart(2, '0')}</span><span class="ytAttributedStringHost">${text}</span></transcript-segment-view-model>`,
  )
  .join('');
const page = fs
  .readFileSync(join(__dirname, '../preview/caption-fixture.html'), 'utf8')
  .replaceAll('rate*10', 'rate*16')
  .replace(
    '</main>',
    `</main><ytd-engagement-panel-section-list-renderer visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED">${rows}</ytd-engagement-panel-section-list-renderer>`,
  );
const isolatedPanels = (states) =>
  states.length > 1 && states.every((state) => /^true,complete,true,./.test(state));
withChrome(async ({ cdp, open, openPanel, panelUrl }) => {
  const video = await open('about:blank');
  video.on('Fetch.requestPaused', ({ requestId, request }) => {
    void (
      request.url === url
        ? video.send('Fetch.fulfillRequest', {
            requestId,
            responseCode: 200,
            responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
            body: Buffer.from(page).toString('base64'),
          })
        : video.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
    ).catch(() => {});
  });
  await video.send('Fetch.enable', { patterns: [{ urlPattern: 'https://www.youtube.com/*' }] });
  await video.send('Page.navigate', { url });
  await video.until('document.querySelector("video")?.duration>0', 'fixture');
  // Chrome ignores a toolbar click in the first moments of a new page.
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const panel = await openPanel(video, url);
  const report = {};
  // The icon click also opened the real side panel. It must load with the same isolation.
  let states = [];
  for (let i = 0; i < 40 && !isolatedPanels(states); i++) {
    if (i) await new Promise((resolve) => setTimeout(resolve, 250));
    states = [];
    for (const target of (await cdp('Target.getTargets')).targetInfos.filter(
      (target) => target.url === panelUrl,
    )) {
      const { sessionId } = await cdp('Target.attachToTarget', { targetId: target.targetId, flatten: true });
      const ready = await cdp(
        'Runtime.evaluate',
        {
          expression: "[crossOriginIsolated,document.readyState,modelCheck>0,$('voice').value].join()",
          returnByValue: true,
        },
        sessionId,
      ).catch((error) => ({ result: { value: error.message } }));
      states.push(ready.result.value ?? ready.result.description);
    }
  }
  report.panels = states;
  assert.ok(isolatedPanels(states), 'side panel: ' + states.join(' | '));
  // The real catalogue must be reachable under the extension's own rules. Only the first bytes are read.
  report.catalogue = await panel.run(`(async()=>{const stop=new AbortController();let first=0;
    try{await piper.download('dubdojo:piper-denis',{signal:stop.signal,onProgress(part){first=part;stop.abort();}});}catch{}
    return first>0;})()`);
  assert.equal(report.catalogue, true, 'voice catalogue');
  await supplyVoices(panel);
  report.isolated = await panel.run('crossOriginIsolated');
  // Record what is really played and when.
  await panel.run(`window.clips=[];const create=AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource=function(){const source=create.call(this),start=source.start,clip={};
      source.start=function(){const data=source.buffer.getChannelData(0);Object.assign(clip,{from:performance.now(),seconds:source.buffer.duration,loud:data.some(x=>Math.abs(x)>.5),state:source.context.state});
        clips.push(clip);source.addEventListener('ended',()=>{clip.to=performance.now();});start.call(source);};return source;};1`);
  for (const [language, name] of [
    ['uk', 'lada'],
    ['ru', 'denis'],
  ]) {
    await panel.run(
      `$('target-language').value='${language}';$('target-language').dispatchEvent(new Event('change'))`,
    );
    await panel.until(
      `$('voice').value==='dubdojo:piper-${name}'&&!$('voice-download').hidden`,
      name + ' is the default and not downloaded',
    );
    await panel.run("$('download-voice').click()");
    await panel.until('testing===false&&clips.length===1&&clips[0].to>0', name + ' preview', 90);
    assert.equal(await panel.run("$('voice-download').hidden"), true);
    const [clip] = await panel.run('clips.splice(0)');
    assert.ok(clip.loud && clip.state === 'running' && clip.seconds > 3, JSON.stringify(clip));
    report[name] = +clip.seconds.toFixed(1);
  }
  await panel.run(`openTranslator=async()=>({translate:async text=>{await new Promise(done=>setTimeout(done,150));return (${JSON.stringify(Object.fromEntries(lines.map(([, a, b]) => [a, b])))})[text]??'?';},destroy(){}});
    $('mode').value='voice';$('start').click()`);
  await panel.until('running', 'lesson');
  await video.run(`window.v=document.querySelector('video');window.waits=[];v.addEventListener('pause',()=>waits.push([+v.currentTime.toFixed(2),performance.now()]));
    v.addEventListener('play',()=>{const last=waits.at(-1);if(last&&last.length===2)last.push(performance.now());});v.currentTime=.5;v.play();1`);
  await panel.until(`clips.length===${lines.length}&&clips.at(-1).to>0`, 'all lines voiced', 40);
  const clips = await panel.run('clips');
  report.voiceGaps = clips.slice(1).map((clip, index) => Math.round(clip.from - clips[index].to));
  report.clips = clips.map((clip) => +clip.seconds.toFixed(1));
  report.videoWaits = await video.run(
    'waits.map(([at,from,to])=>[at,Math.round((to??performance.now())-from)])',
  );
  assert.equal(await video.run('v.muted'), true);
  await panel.run("$('stop').click()");
  await video.until('!v.muted', 'sound restored');
  await panel.run("$('delete-voice').click()");
  await panel.until("$('delete-voice').hidden&&!$('voice-download').hidden", 'voice deletion');
  assert.equal(await panel.run("piper.downloaded('dubdojo:piper-denis')"), false);
  assert.equal(await panel.run("piper.downloaded('dubdojo:piper-lada')"), true);
  console.log(JSON.stringify(report));
  assert.ok(report.voiceGaps[1] < 600, 'the phrase after a long one starts at once');
  assert.ok(
    report.videoWaits.every(([at, wait]) => (at > 7 ? wait < 4000 : wait < 800)),
    'the video waits noticeably only after the long phrase',
  );
  console.log('Built-in voices passed: download, preview and voice-over prepared ahead.');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
