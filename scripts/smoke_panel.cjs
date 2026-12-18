/* Panel layout, fixture playback and file import. No network access. Set DUBDOJO_SCREENSHOTS to update listing images. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { withChrome } = require('./chrome.cjs');
const shots = process.env.DUBDOJO_SCREENSHOTS;

async function save(page, name) {
  if (!shots) return;
  await page.run(
    'document.fonts.ready.then(()=>Promise.all(document.getAnimations().map(a=>a.finished))).then(()=>true)',
  );
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(shots, { recursive: true });
  fs.writeFileSync(join(shots, name), Buffer.from(data, 'base64'));
}

withChrome(async ({ open, openPanel, panelUrl }) => {
  const panel = await open(panelUrl);
  await panel.until('typeof start==="function"&&modelCheck>0', 'panel ready');
  assert.equal(await panel.run('document.documentElement.lang'), 'en');
  assert.equal(await panel.run("$('start').textContent"), 'Start translating');
  assert.deepEqual(
    await panel.run(`Array.from(document.querySelectorAll('body *'))
    .filter(el=>!el.children.length&&!el.closest('#ui-language,#voice,code')&&/[а-яёіїє]/i.test(el.textContent)).map(el=>el.textContent)`),
    [],
  );
  await panel.until("$('voice').value==='dubdojo:piper-denis'", 'default Russian Piper voice');
  await panel.send('Emulation.setDeviceMetricsOverride', {
    width: 340,
    height: 700,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await panel.run("$('lesson-tab').focus()");
  for (const [key, selected] of [
    ['ArrowRight', 'settings'],
    ['Home', 'lesson'],
    ['End', 'settings'],
    ['ArrowLeft', 'lesson'],
  ]) {
    await panel.send('Input.dispatchKeyEvent', { type: 'keyDown', key });
    await panel.send('Input.dispatchKeyEvent', { type: 'keyUp', key });
    assert.equal(await panel.run('document.activeElement.id'), selected + '-tab');
    assert.equal(await panel.run('document.documentElement.scrollWidth<=innerWidth'), true);
  }
  if (shots) {
    await panel.send('Emulation.setDeviceMetricsOverride', {
      width: 800,
      height: 500,
      deviceScaleFactor: 1.6,
      mobile: false,
    });
    await panel.run("selectTab('settings');$('voice-heading').scrollIntoView({behavior:'instant'})");
    await save(panel, '02-voice-over.png');
    await panel.run("$('captions-heading').scrollIntoView({behavior:'instant'})");
    await save(panel, '04-caption-style.png');
    await panel.run("selectTab('lesson');scrollTo(0,0)");
  }

  const url = 'https://www.youtube.com/watch?v=abcdefghijk';
  const video = await open('about:blank');
  video.on('Fetch.requestPaused', ({ requestId, request }) => {
    void (
      request.url === url
        ? video.send('Fetch.fulfillRequest', {
            requestId,
            responseCode: 200,
            responseHeaders: [{ name: 'Content-Type', value: 'text/html' }],
            body: fs.readFileSync(join(__dirname, '../preview/caption-fixture.html')).toString('base64'),
          })
        : video.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
    ).catch(() => {});
  });
  await video.send('Fetch.enable', { patterns: [{ urlPattern: 'https://www.youtube.com/*' }] });
  await video.send('Page.navigate', { url });
  await video.until(
    'document.readyState==="complete"&&document.querySelector("video")?.duration>0',
    'fixture',
  );
  if (shots)
    await video.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
  const side = await openPanel(video, url);
  const overlay = 'document.getElementById("dubdojo-caption-overlay")';
  await side.run(
    "openTranslator=async()=>({translate:async text=>({'Open the editor.':'Откройте редактор.','Run the build.':'Запустите сборку.'})[text]??'?',destroy(){}})",
  );
  await side.run("$('start').click()");
  await side.until("$('translated').textContent==='Откройте редактор.'", 'fixture caption');
  await video.until(
    overlay + '?.getBoundingClientRect().height>0&&getComputedStyle(' + overlay + ').position==="fixed"',
    'styled overlay',
  );
  if (shots) {
    await video.send('Page.bringToFront');
    await video.run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1))))');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  await save(video, '01-translated-captions.png');
  await side.run("$('stop').click()");
  await video.until('!' + overlay, 'overlay removed');

  await side.run(`(()=>{
    const transfer=new DataTransfer();
    transfer.items.add(new File(['1\\n00:00:00,000 --> 00:00:04,000\\nOpen the editor.\\n\\n2\\n00:00:05,000 --> 00:00:08,000\\nRun the build.\\n'],'example.srt'));
    $('caption-file').files=transfer.files;$('caption-file').dispatchEvent(new Event('change'));
  })()`);
  await side.until('importedTrack?.cues.length===2', 'file import');
  await side.run("$('mode').value='text-synchronized';$('start').click()");
  await side.until("phase==='ready'", 'prepared import');
  await side.run("$('start').click()");
  await side.until("$('translated').textContent==='Откройте редактор.'", 'prepared line');
  await side.run('seek(5.5)');
  await side.until("$('translated').textContent==='Запустите сборку.'", 'line after seek');
  if (shots) {
    await side.send('Emulation.setDeviceMetricsOverride', {
      width: 800,
      height: 500,
      deviceScaleFactor: 1.6,
      mobile: false,
    });
    await side.run(
      "$('lesson').textContent='Build your first project';$('compare-section').open=true;$('compare-section').scrollIntoView({block:'end',behavior:'instant'})",
    );
    await side.until("$('prepared-lines').children.length>0", 'comparison');
    await save(side, '03-bilingual-transcript.png');
  }
  await video.send('Page.reload');
  await side.until("phase==='idle'", 'stop after reloading the same address');
  console.log(
    'Panel passed: English first run, keyboard tabs, 340 px layout, fixture captions, SRT import, seek and cleanup.',
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
