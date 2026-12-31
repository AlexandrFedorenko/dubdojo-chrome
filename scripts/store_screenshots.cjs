/* Listing and welcome page images for the store and the welcome page: the sample lesson next to the real panel. No network access. */
const fs = require('node:fs');
const { join } = require('node:path');
const { withChrome } = require('./chrome.cjs');
const root = join(__dirname, '..');
const url = 'https://www.youtube.com/watch?v=abcdefghijk';
const languages = {
  en: {
    folder: '',
    target: 'uk',
    titles: [
      'Watch English lessons with translated subtitles',
      'Hear the translation read aloud',
      'Read both languages and jump to any line',
      'Make the subtitles comfortable to read',
    ],
  },
  // The welcome page follows a Russian Chrome, but the store has no Russian listing.
  ru: { target: 'ru' },
  uk: {
    folder: 'uk',
    target: 'uk',
    titles: [
      'Дивіться англійські уроки з українськими субтитрами',
      'Увімкніть озвучення українською',
      'Порівнюйте тексти й переходьте до потрібної фрази',
      'Налаштуйте субтитри під себе',
    ],
  },
};
const names = ['01-translated-captions', '02-voice-over', '03-bilingual-transcript', '04-caption-style'];
const translations = {
  ru: { 'Open the editor.': 'Откройте редактор.', 'Run the build.': 'Запустите сборку.' },
  uk: { 'Open the editor.': 'Відкрийте редактор.', 'Run the build.': 'Запустіть збірку.' },
  es: { 'Open the editor.': 'Abre el editor.', 'Run the build.': 'Ejecuta la compilación.' },
};
const srt =
  '1\n00:00:00,000 --> 00:00:04,000\nOpen the editor.\n\n2\n00:00:05,000 --> 00:00:08,000\nRun the build.\n';
const size = (page, width, height, deviceScaleFactor) =>
  page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
async function shot(page, format = { format: 'png' }) {
  // Chrome suspends animations in background tabs, so finish them instead of waiting.
  await page.run(
    'document.getAnimations().forEach(a=>{try{a.finish()}catch{}});document.fonts.ready.then(()=>true)',
  );
  await new Promise((resolve) => setTimeout(resolve, 300));
  return (await page.send('Page.captureScreenshot', format)).data;
}
const layout = (title, video, panel) => {
  const font = fs.readFileSync(join(root, 'assets/IBMPlexSans-SemiBold.ttf')).toString('base64');
  return `<!doctype html><meta charset="utf-8"><style>
    @font-face{font-family:Plex;src:url(data:font/ttf;base64,${font})}
    body{margin:0;width:1280px;height:800px;background:linear-gradient(110deg,#0c1017,#1c2b44);color:#f4f7fc;font:38px/1.2 Plex}
    h1{margin:0;padding:38px 32px 0;font-size:38px;font-weight:400}
    img{position:absolute;top:120px;height:648px;border-radius:12px;outline:1px solid #41536c}
    </style><h1>${title}</h1><img style="left:32px;width:840px" src="data:image/png;base64,${video}"><img style="left:888px;width:360px" src="data:image/png;base64,${panel}">`;
};
// The welcome page shows one browser window: the video with the panel beside it.
const browser = (video, panel) => `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;width:1200px;height:696px;background:#1b2130;overflow:hidden}
    i{position:absolute;top:18px;width:12px;height:12px;border-radius:50%;background:#3a4358}
    b{position:absolute;left:104px;top:11px;width:520px;height:26px;border-radius:13px;background:#0f141f}
    img{position:absolute;top:48px;height:648px}
    </style><i style="left:20px"></i><i style="left:42px"></i><i style="left:64px"></i><b></b>
    <img style="left:0;width:840px" src="data:image/png;base64,${video}"><img style="left:840px;width:360px" src="data:image/png;base64,${panel}">`;
const marquee = (panel) => {
  const mark = fs.readFileSync(join(root, 'assets/mark.svg')).toString('base64');
  const font = fs.readFileSync(join(root, 'assets/IBMPlexSans-SemiBold.ttf')).toString('base64');
  return `<!doctype html><meta charset="utf-8"><style>
    @font-face{font-family:Plex;src:url(data:font/ttf;base64,${font})}
    body{margin:0;width:1400px;height:560px;overflow:hidden;background:linear-gradient(110deg,#0c1017,#1c2b44);color:#f4f7fc;font:30px/1.4 Plex}
    main{position:absolute;left:90px;top:112px;width:800px}
    .mark{height:76px}h1{margin:26px 0 14px;font-size:62px;line-height:1.1;font-weight:400}p{margin:0;color:#bfcbe0}b{display:block;margin-top:30px;font-weight:400;color:#38d5f2}
    .panel{position:absolute;left:960px;top:40px;height:648px;border-radius:12px;outline:1px solid #41536c}
    </style><main><img class="mark" src="data:image/svg+xml;base64,${mark}"><h1>Subtitles and voice-over in your language</h1><p>More than 30 languages, translated on your computer</p><b>YouTube · Udemy · Coursera</b></main><img class="panel" src="data:image/png;base64,${panel}">`;
};
const images = [];
const welcomeImages = [];
async function capture({ open, openPanel }) {
  const video = await open('about:blank');
  video.on('Fetch.requestPaused', ({ requestId, request }) => {
    void (
      request.url === url
        ? video.send('Fetch.fulfillRequest', {
            requestId,
            responseCode: 200,
            responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
            body: fs.readFileSync(join(root, 'preview/caption-fixture.html')).toString('base64'),
          })
        : video.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
    ).catch(() => {});
  });
  await video.send('Fetch.enable', { patterns: [{ urlPattern: 'https://www.youtube.com/*' }] });
  await video.send('Page.navigate', { url });
  await video.until('document.querySelector("video")?.duration>0', 'fixture');
  await size(video, 840, 648, 1);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const panel = await openPanel(video, url);
  await size(panel, 360, 648, 1);
  const change = (id, value) =>
    panel.run(`$('${id}').value='${value}';$('${id}').dispatchEvent(new Event('change'))`);
  for (const [language, { folder, target, titles }] of Object.entries(languages)) {
    const out = join(root, 'docs/store-assets', folder ?? '');
    fs.mkdirSync(out, { recursive: true });
    const save = (index, lesson, controls) =>
      images.push({ file: join(out, names[index] + '.png'), title: titles[index], lesson, controls });
    await change('ui-language', language);
    await change('caption-size', 30);
    await change('mode', 'text');
    const startLesson = async (target) => {
      await change('target-language', target);
      await panel.run(
        `selectTab('lesson');$('quick-start').open=false;openTranslator=async()=>({translate:async text=>(${JSON.stringify(translations[target])})[text]??'?',destroy(){}});$('start').click()`,
      );
      const first = translations[target]['Open the editor.'];
      await panel.until(`$('translated').textContent==='${first}'`, 'fixture caption');
      await video.until('document.getElementById("dubdojo-caption-overlay")?.offsetHeight>0', 'overlay');
      await panel.run("$('lesson').textContent='Build your first project';scrollTo(0,0)");
      return first;
    };
    // The English page shows Spanish, because the example needs a translation.
    await startLesson(language === 'en' ? 'es' : target);
    await size(video, 840, 648, 2);
    await size(panel, 360, 648, 2);
    welcomeImages.push({
      file: join(root, 'assets/welcome-' + language + '.webp'),
      lesson: await shot(video),
      controls: await shot(panel),
    });
    await size(video, 840, 648, 1);
    await size(panel, 360, 648, 1);
    await panel.run("$('stop').click()");
    await panel.until("phase==='idle'", 'stop');
    if (!titles) continue;
    const first = await startLesson(target);
    const lesson = await shot(video);
    save(0, lesson, await shot(panel));
    await panel.run("$('stop').click()");
    await change('mode', 'voice');
    await panel.until("$('voice').value.startsWith('dubdojo:')", 'voice');
    await panel.run("$('status').textContent=t('Откройте видео и нажмите «Начать перевод».')");
    save(1, lesson, await shot(panel));
    await panel.run(
      `(()=>{const transfer=new DataTransfer();transfer.items.add(new File([${JSON.stringify(srt)}],'example.srt'));$('caption-file').files=transfer.files;$('caption-file').dispatchEvent(new Event('change'))})()`,
    );
    await panel.until('importedTrack?.cues.length===2', 'file import');
    await video.run("Object.assign(document.querySelector('video'),{currentTime:0}).pause()");
    await panel.run("$('mode').value='text-synchronized';$('start').click()");
    await panel.until("phase==='ready'", 'prepared import');
    await panel.run("$('start').click()");
    await panel.until(`$('translated').textContent==='${first}'`, 'prepared line');
    await panel.run("$('lesson').textContent='Build your first project';$('compare-section').open=true");
    await panel.until("$('prepared-lines').children.length>0", 'comparison');
    await panel.run("$('compare-section').scrollIntoView({block:'end',behavior:'instant'})");
    save(2, lesson, await shot(panel));
    await panel.run(
      "$('stop').click();$('clear-caption-file').click();selectTab('settings');$('captions-heading').scrollIntoView({behavior:'instant'})",
    );
    save(3, lesson, await shot(panel));
  }
}
// Images are decoded only in a visible tab, so they are combined in a separate window.
async function compose({ open }) {
  const canvas = await open('about:blank');
  await canvas.send('Page.bringToFront');
  const show = (html) =>
    canvas.run(
      `document.open();document.write(${JSON.stringify(html)});document.close();Promise.all([...document.images].map(i=>i.decode())).then(()=>true)`,
    );
  await size(canvas, 1200, 696, 1.5);
  for (const { file, lesson, controls } of welcomeImages) {
    await show(browser(lesson, controls));
    fs.writeFileSync(file, Buffer.from(await shot(canvas, { format: 'webp', quality: 85 }), 'base64'));
  }
  await size(canvas, 1280, 800, 1);
  for (const { file, title, lesson, controls } of images) {
    await show(layout(title, lesson, controls));
    fs.writeFileSync(file, Buffer.from(await shot(canvas), 'base64'));
  }
  await size(canvas, 1400, 560, 1);
  await show(marquee(images[0].controls));
  fs.writeFileSync(join(root, 'docs/store-assets/marquee.png'), Buffer.from(await shot(canvas), 'base64'));
  console.log('Images saved to docs/store-assets and assets/welcome-*.webp.');
}
withChrome(capture)
  .then(() => withChrome(compose))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
