/* Real YouTube player, Chrome Translator and the default voice.
   YouTube sends automated profiles an empty caption file, so this test supplies its own automatic captions.
   The transcript button is taken away for that part. Then it returns and YouTube's own transcript is used. */
const assert = require('node:assert/strict');
const { withChrome, supplyVoices } = require('./chrome.cjs');
const url = process.env.DUBDOJO_QA_VIDEO || 'https://www.youtube.com/watch?v=aircAruvnKk';
const target = process.env.DUBDOJO_QA_LANGUAGE || 'ru';
const mode = process.env.DUBDOJO_QA_MODE || 'voice';
const sentences = [
  'Today we are going to set up our first project.',
  'Then we open the editor and create a new file.',
  'After that we run the build and check the output.',
  'Finally we look at the logs and fix the last error.',
];

function automaticCaptions() {
  const events = [{ tStartMs: 0, dDurationMs: 600000, id: 1, wpWinPosId: 1, wsWinStyleId: 1 }];
  const words = Array.from({ length: 40 }, () => sentences)
    .flat()
    .join(' ')
    .split(' ');
  for (let line = 0; line * 6 < words.length; line++) {
    const tStartMs = line * 2000;
    if (line)
      events.push({
        tStartMs: tStartMs - 10,
        dDurationMs: 4000,
        wWinId: 1,
        aAppend: 1,
        segs: [{ utf8: '\n' }],
      });
    events.push({
      tStartMs,
      dDurationMs: 4500,
      wWinId: 1,
      segs: words
        .slice(line * 6, line * 6 + 6)
        .map((word, index) => ({ utf8: (index ? ' ' : '') + word, tOffsetMs: index * 300 })),
    });
  }
  return JSON.stringify({
    wireMagic: 'pb3',
    pens: [{}],
    wsWinStyles: [{}, { mhModeHint: 2, juJustifCode: 0, sdScrollDir: 3 }],
    wpWinPositions: [{}, { apPoint: 6, ahHorPos: 20, avVerPos: 100, rcRows: 2, ccCols: 40 }],
    events,
  });
}

withChrome(async ({ open, openPanel }) => {
  const video = await open('about:blank');
  video.on('Fetch.requestPaused', ({ requestId }) => {
    void video
      .send('Fetch.fulfillRequest', {
        requestId,
        responseCode: 200,
        responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
        body: Buffer.from(automaticCaptions()).toString('base64'),
      })
      .catch(() => {});
  });
  await video.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/timedtext*' }] });
  await video.send('Page.navigate', { url });
  const player = "document.querySelector('#movie_player')",
    media = "document.querySelector('#movie_player video')";
  await video.until(media + '?.duration>0&&document.readyState==="complete"', 'player', 25);
  await video.run(media + '.play().catch(()=>{});1');
  await video.until(
    "!document.querySelector('#movie_player.ad-showing')&&" + media + '.currentTime>0.3',
    'ad finished',
    45,
  );
  const asr = await video.run(`(()=>{const p=${player};p.loadModule?.('captions');
    const b=document.querySelector('.ytp-subtitles-button');if(b.getAttribute('aria-pressed')!=='true')b.click();return b.getAttribute('aria-pressed');})()`);
  assert.equal(asr, 'true');
  await video.until(
    "document.querySelector('.ytp-caption-window-rollup .ytp-caption-segment')",
    'automatic captions in the player',
    15,
  );
  // Keep setup time out of the playback sample. A fresh Chrome profile
  // downloads its translator and voice before it can process the first cue.
  await video.run(media + '.pause()');
  await video.until(media + '.paused', 'paused for first-run downloads');
  await video.run(`window.qa={pauses:0,changes:0,last:''};${media}.addEventListener('pause',()=>qa.pauses++);
    window.taken=[...document.querySelectorAll('ytd-video-description-transcript-section-renderer')].map(n=>[n,n.parentNode]);taken.forEach(([n])=>n.remove());
    setInterval(()=>{const t=[...document.querySelectorAll('.ytp-caption-window-rollup .ytp-caption-segment')].map(n=>n.textContent).join(' ');if(t!==qa.last){qa.last=t;qa.changes++;}},50);1`);
  const panel = await openPanel(video, url);
  await panel.run(`window.lines=[];new MutationObserver(()=>{const v=[$('original').textContent,$('translated').textContent];
    if(v[0]!=='—'&&!/^(Translating|—)/.test(v[1])&&lines.at(-1)?.[0]!==v[0])lines.push(v);}).observe($('translated'),{childList:true,characterData:true,subtree:true});
    $('target-language').value='${target}';$('target-language').dispatchEvent(new Event('change'));$('mode').value='${mode}';1`);
  if (mode === 'voice') await panel.until("$('voice').value", 'default voice');
  await supplyVoices(panel);
  await panel.run("$('start').click()");
  // The language model comes from Chrome's servers, so a slow network needs more time.
  await panel.until('running', 'language pack and voice', 200);
  await video.run(media + '.play()');
  try {
    await panel.until('lines.length>=4', 'four translated phrases', 40);
  } catch (error) {
    throw new Error(
      error.message +
        ' · ' +
        (await panel.run("JSON.stringify([phase,$('status').textContent,lines])")) +
        (await video.run('JSON.stringify(qa)')),
    );
  }
  const lines = await panel.run('lines'),
    qa = await video.run('qa');
  console.log(
    JSON.stringify(
      {
        mode,
        target,
        voice: await panel.run("$('voice').value"),
        captionChanges: qa.changes,
        pauses: qa.pauses,
        lines,
      },
      null,
      1,
    ),
  );
  const text = sentences.join(' ');
  for (const [source] of lines.slice(1))
    assert.ok((text + ' ' + text).includes(source), 'Unexpected phrase: ' + source);
  assert.ok(lines.every(([, translated]) => /[а-яіїє]/i.test(translated)));
  if (mode === 'voice') {
    assert.ok(qa.pauses <= lines.length + 1, 'Too many pauses: ' + qa.pauses);
    assert.equal(await video.run(media + '.muted'), true);
  } else assert.equal(qa.pauses, 0);
  await panel.run("$('stop').click()");
  await video.until(
    '!document.getElementById("dubdojo-caption-overlay")&&!' + media + '.muted',
    'restored player',
  );
  const section = 'ytd-video-description-transcript-section-renderer button';
  await video.run(
    `taken.forEach(([n,parent])=>parent.append(n));qa.pauses=0;${media}.currentTime=0;${media}.play();1`,
  );
  await video.until(`document.querySelector('${section}')`, 'transcript button');
  await panel.run("lines.length=0;$('start').click()");
  await panel.until('lines.length>=2', 'two phrases from the transcript', 30);
  const known = await panel.run('lines');
  assert.ok(!known.some(([source]) => text.includes(source)), 'The transcript was not used');
  const opened = await video.run(
    `!!document.querySelector('ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"][target-id*="transcript"]')`,
  );
  assert.equal(opened, false, 'The transcript panel stayed open');
  // The video may wait for a slow voice, but not on every phrase.
  const waits = await video.run('qa.pauses');
  assert.ok(waits < known.length, 'Too many pauses with a transcript: ' + waits);
  console.log(JSON.stringify({ transcript: known, pauses: waits }));
  await panel.run("$('stop').click()");
  console.log('Real YouTube player passed with supplied automatic captions and its own transcript.');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
