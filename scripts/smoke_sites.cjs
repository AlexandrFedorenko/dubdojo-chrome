/* Udemy and HTML5 markup on local test pages served at the real addresses. No network access. */
const fs = require('node:fs');
const { join } = require('node:path');
const { withChrome } = require('./chrome.cjs');

const silence = fs
  .readFileSync(join(__dirname, '../preview/caption-fixture.html'), 'utf8')
  .match(/<script>[\s\S]*<\/script>/)[0];
const sites = [
  {
    name: 'Udemy live',
    url: 'https://www.udemy.com/course/example/learn/lecture/1',
    mode: 'text',
    body: '<video></video><p data-purpose="captions-cue-text">Open the editor.</p>',
  },
  {
    name: 'Udemy transcript',
    url: 'https://www.udemy.com/course/example/learn/lecture/2',
    mode: 'text-synchronized',
    body:
      '<video></video><p data-purpose="captions-cue-text">Open the editor.</p><div data-purpose="transcript-panel">' +
      ['Open the editor.', 'Run the build.']
        .map(
          (text) => '<p data-purpose="transcript-cue"><span data-purpose="cue-text">' + text + '</span></p>',
        )
        .join('') +
      '</div>',
  },
  {
    // The player on Udemy course previews in December 2026.
    name: 'Udemy captions menu',
    url: 'https://www.udemy.com/course/example/learn/lecture/3',
    mode: 'text',
    menu: true,
    body: `<video></video><div id="line"></div><button aria-label="Captions"><svg><use xlink:href="#icon-captions-outline"></use></svg></button><div id="menu"></div><script>
      let chosen = 'Off', menu = document.getElementById('menu'), cc = document.querySelector('button');
      cc.onclick = () => {
        const open = cc.getAttribute('aria-expanded') === 'true';
        cc.setAttribute('aria-expanded', String(!open));
        menu.replaceChildren();
        if (!open) setTimeout(() => ['Off', 'English [Auto]', 'English (US)', 'Spanish [Auto]'].forEach((name) => {
          const item = document.createElement('button');
          item.setAttribute('role', 'menuitemradio');
          item.setAttribute('aria-checked', String(name === chosen));
          item.textContent = name;
          item.onclick = async () => {
            chosen = name;
            document.getElementById('line').innerHTML = '';
            if (name !== 'English (US)') return;
            await fetch('https://vtt-cf.udemycdn.com/1/en_US/a.vtt');
            document.getElementById('line').innerHTML = '<div class="_caption-container_x_1"><div class="_cue-text_x_2">Open the editor.</div></div>';
          };
          menu.append(item);
        }), 60);
      };
    </script>`,
  },
  {
    name: 'HTML5 players',
    url: 'https://example.org/lesson',
    mode: 'text',
    choose: true,
    body: '<video></video><video><track kind="captions" srclang="en" src="data:text/vtt,WEBVTT%0A%0A00:00.000 --> 00:09.000%0AOpen the editor."></video>',
  },
];
withChrome(async ({ open, openPanel }) => {
  for (const site of sites) {
    const page = await open('about:blank');
    page.on('Fetch.requestPaused', ({ requestId, request }) => {
      void (
        request.url.startsWith('https://vtt-cf.udemycdn.com/')
          ? page.send('Fetch.fulfillRequest', {
              requestId,
              responseCode: 200,
              responseHeaders: [
                { name: 'Content-Type', value: 'text/vtt' },
                { name: 'Access-Control-Allow-Origin', value: '*' },
              ],
              body: Buffer.from(
                'WEBVTT\n\n00:00.000 --> 00:03.000\nOpen the editor.\n\n00:03.000 --> 00:09.000\nRun the build.\n',
              ).toString('base64'),
            })
          : request.url === site.url
            ? page.send('Fetch.fulfillRequest', {
                requestId,
                responseCode: 200,
                responseHeaders: [{ name: 'Content-Type', value: 'text/html' }],
                body: Buffer.from(
                  '<!doctype html><title>Fixture</title><body>' +
                    site.body +
                    silence.replace(
                      "document.querySelector('video').src",
                      "[...document.querySelectorAll('video')].at(-1).src",
                    ),
                ).toString('base64'),
              })
            : page.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
      ).catch(() => {});
    });
    await page.send('Fetch.enable', {
      patterns: [
        { urlPattern: new URL(site.url).origin + '/*' },
        { urlPattern: 'https://vtt-cf.udemycdn.com/*' },
      ],
    });
    await page.send('Page.navigate', { url: site.url });
    await page.until('[...document.querySelectorAll("video")].at(-1)?.duration>0', site.name + ' fixture');
    // Chrome activates native cues only once playback starts.
    await page.run("[...document.querySelectorAll('video')].at(-1).play().then(()=>1)");
    const side = await openPanel(page, site.url);
    await side.run(
      "openTranslator=async()=>({translate:async text=>text==='Open the editor.'?'Откройте редактор.':'Запустите сборку.',destroy(){}});$('mode').value='" +
        site.mode +
        "';$('start').click()",
    );
    if (site.choose) {
      await side.until(
        "!$('player-picker').hidden&&/CC EN/.test($('player-choice').options[2]?.textContent)",
        site.name + ' choice',
      );
      await side.run("$('player-choice').value='1';$('player-choice').dispatchEvent(new Event('change'))");
    }
    if (site.mode === 'text-synchronized') {
      await side.until("phase==='ready'", site.name + ' prepared');
      await side.run("$('start').click()");
    }
    await side.until("$('translated').textContent==='Откройте редактор.'", site.name + ' translation');
    await page.until(
      "document.getElementById('dubdojo-caption-overlay')?.getBoundingClientRect().height>0",
      site.name + ' overlay',
    );
    // The second line is only in the caption file, never on the page.
    if (site.menu) await side.until("$('translated').textContent==='Запустите сборку.'", site.name + ' file');
    await side.run("$('stop').click()");
    if (site.menu)
      await page.until("chosen==='Off'&&!menu.children.length", site.name + ' restores the earlier choice');
    await page.until("!document.getElementById('dubdojo-caption-overlay')", site.name + ' cleanup');
  }
  console.log(
    'Sites passed: Udemy captions, transcript and automatic CC choice, HTML5 track and player choice on test pages.',
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
