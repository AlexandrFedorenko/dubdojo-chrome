/* Panel layout, fixture playback and file import. No network access. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { withChrome } = require('./chrome.cjs');

withChrome(async ({ cdp, open, openPanel, panelUrl }) => {
  const panel = await open(panelUrl);
  await panel.until('typeof start==="function"&&modelCheck>0', 'panel ready');
  assert.equal(await panel.run('document.documentElement.lang'), 'en');
  assert.equal(await panel.run("$('start').textContent"), 'Start translating');
  assert.deepEqual(
    await panel.run(`Array.from(document.querySelectorAll('body *'))
    .filter(el=>!el.children.length&&!el.closest('#ui-language,#voice,code')&&/[а-яёіїє]/i.test(el.textContent)).map(el=>el.textContent)`),
    [],
  );
  await panel.until("$('voice').value==='dubdojo:piper-lada'", 'default Ukrainian Piper voice');
  // Chrome delays sound in a tab that was never visible, so the samples are checked here.
  for (const [language, name] of [
    ['uk', 'mykyta'],
    ['ru', 'denis'],
    ['uk', 'lada'],
  ]) {
    await panel.run(
      `if($('target-language').value!=='${language}'){$('target-language').value='${language}';$('target-language').dispatchEvent(new Event('change'))}`,
    );
    await panel.until(
      `[...$('voice').options].some((o)=>o.value==='dubdojo:piper-${name}')`,
      name + ' offered',
    );
    await panel.run(`$('voice').value='dubdojo:piper-${name}';$('voice').dispatchEvent(new Event('change'))`);
    await panel.run("$('test-voice').click()");
    await panel.until('sample&&sample.currentTime>.1', name + ' sample before download');
    await panel.run("$('test-voice').click()");
    assert.equal(await panel.run('sample'), null);
  }
  // The button on the welcome page opens the side panel and then leads to a video.
  const welcome = await open(panelUrl.replace('panel.html', 'welcome.html'));
  await welcome.send('Page.bringToFront');
  await welcome.until(
    "document.body?.hidden===false&&!document.getElementById('intro').hidden",
    'welcome page',
  );
  await welcome.until("document.getElementById('demo').naturalWidth>0", 'welcome image');
  await new Promise((resolve) => setTimeout(resolve, 500));
  const panels = async () =>
    (await cdp('Target.getTargets')).targetInfos.filter(({ url }) => url === panelUrl).length;
  const before = await panels();
  const button = await welcome.run(
    "(({x,y,width,height})=>({x:x+width/2,y:y+height/2}))(document.getElementById('open-panel').getBoundingClientRect())",
  );
  for (const type of ['mousePressed', 'mouseReleased'])
    await welcome.send('Input.dispatchMouseEvent', { type, ...button, button: 'left', clickCount: 1 });
  await welcome.until("!document.getElementById('next-step').hidden", 'next step');
  assert.match(await welcome.run("document.getElementById('next-text').textContent"), /^The panel is open/);
  for (let i = 0; i < 30 && (await panels()) === before; i++)
    await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(await panels(), before + 1);
  await panel.send('Page.bringToFront');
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
  // The panel was opened before the video, so Chrome has not given access to this tab yet.
  await panel.run(
    "openTranslator=async()=>({translate:async text=>({'Open the editor.':'Откройте редактор.','Run the build.':'Запустите сборку.'})[text]??'?',destroy(){}})",
  );
  await video.send('Page.bringToFront');
  await panel.run("$('mode').value='text';$('start').click()");
  await panel.until("phase==='access'&&!$('access-icon').hidden", 'request to click the icon');
  assert.equal(await panel.run('chrome.action.getBadgeText({})'), '!');
  if (process.env.DUBDOJO_QA_SHOT) {
    const { data } = await panel.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(process.env.DUBDOJO_QA_SHOT, Buffer.from(data, 'base64'));
  }
  const tabs = (await cdp('Target.getTargets', { filter: [{ type: 'tab' }] })).targetInfos;
  await new Promise((resolve) => setTimeout(resolve, 1000));
  await cdp('Extensions.triggerAction', {
    id: new URL(panelUrl).host,
    targetId: tabs.find((target) => target.url === url).targetId,
  });
  await panel.until("$('translated').textContent==='Откройте редактор.'", 'start after the icon click');
  assert.equal(await panel.run('chrome.action.getBadgeText({})'), '');
  await panel.run("$('stop').click()");
  await panel.until("phase==='idle'", 'stop');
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
  assert.equal(await video.run('getComputedStyle(' + overlay + ').color'), 'rgb(230, 233, 240)');
  await video.until("[...document.fonts].some((font)=>font.family.includes('DubDojo Plex'))", 'overlay font');
  // Drag the subtitles by the handle to the top left corner of the page.
  const place = () => video.run('(({x,y,width})=>({x,y,width}))(' + overlay + '.getBoundingClientRect())');
  const from = await place();
  const mouse = (type, x, y) =>
    video.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 });
  await video.send('Page.bringToFront');
  const grip = { x: from.x + from.width - 18, y: from.y + 18 };
  await mouse('mousePressed', grip.x, grip.y);
  for (const part of [0.3, 0.6, 1]) await mouse('mouseMoved', grip.x * (1 - part), grip.y * (1 - part));
  await mouse('mouseReleased', 0, 0);
  const moved = await place();
  assert.deepEqual([moved.x, moved.y], [8, 8]);
  // The other button moves them to a window above all tabs, and closing it brings them back.
  await mouse('mousePressed', moved.x + 18, moved.y + 18);
  await mouse('mouseReleased', moved.x + 18, moved.y + 18);
  await video.until('documentPictureInPicture.window&&!' + overlay, 'separate window');
  await video.run('documentPictureInPicture.window.close()');
  await video.until(overlay, 'subtitles back on the page');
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
  await video.send('Page.reload');
  await side.until("phase==='idle'", 'stop after reloading the same address');
  console.log(
    'Panel passed: welcome page, access after the icon click, voice samples, English first run, keyboard tabs, 340 px layout, fixture captions, SRT import, seek and cleanup.',
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
