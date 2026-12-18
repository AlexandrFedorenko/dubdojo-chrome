/* Optional check on public pages: does DubDojo show a live translation there? Needs network access.
   Pass page addresses as arguments. DUBDOJO_QA_MODE=text-synchronized checks preparation instead of playback.
   DUBDOJO_QA_CC=1 switches English CC on as a viewer would do. Reports results and never fails the build. */
const { withChrome } = require('./chrome.cjs');
const mode = process.env.DUBDOJO_QA_MODE || 'text';
Promise.all(
  process.argv.slice(2).map((url) =>
    withChrome(async ({ open, openPanel }) => {
      const page = await open('about:blank');
      await page.send('Page.navigate', { url });
      await page.until(
        "document.readyState!=='loading'&&!!document.querySelector('video')",
        'HTML5 video',
        20,
      );
      const address = await page.run('location.href');
      const info = await page.run(
        `new Promise(done=>setTimeout(()=>done([...document.querySelectorAll('video')].map(v=>[...v.textTracks].map(t=>t.kind+':'+t.language+':'+t.mode))),4000))`,
      );
      await page.run("[...document.querySelectorAll('video')][0].play().catch(()=>{});1");
      const side = await openPanel(page, address);
      await side.run(
        "openTranslator=async()=>({translate:async text=>'RU '+text,destroy(){}});$('mode').value='" +
          mode +
          "';$('start').click()",
      );
      // Several videos: take the first one that offers English captions.
      await side.until('connecting===false&&running', 'connection', 10);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await side.run(
        "if(!$('player-picker').hidden){const c=$('player-choice'),o=[...c.options].find(o=>/CC EN/.test(o.textContent));if(o){c.value=o.value;c.dispatchEvent(new Event('change'));}}1",
      );
      await page.run(
        "(()=>{const v=[...document.querySelectorAll('video')].find(v=>[...v.textTracks].some(t=>/^en/.test(t.language)));if(v&&!v.readyState)document.querySelector('button[aria-label^=Play],button[data-play-button]')?.click();v?.play().catch(()=>{});const t=v&&[...v.textTracks].find(t=>/^en/.test(t.language));if(t&&" +
          (process.env.DUBDOJO_QA_CC === '1') +
          ")t.mode='showing';})();1",
      );
      let result = 'translated';
      try {
        await side.until("phase==='ready'||/^RU ./.test($('translated').textContent)", 'caption', 25);
      } catch {
        result = 'no captions';
      }
      return {
        url,
        result,
        detail: await side.run("[$('status').textContent,$('translated').textContent.slice(0,60)]"),
        tracks: JSON.stringify(info).slice(0, 200),
        player: await page.run(
          "(()=>{const v=[...document.querySelectorAll('video')].find(v=>[...v.textTracks].some(t=>/^en/.test(t.language)))||document.querySelector('video');const t=[...v.textTracks].find(t=>/^en/.test(t.language));return {time:v.currentTime,paused:v.paused,ready:v.readyState,mode:t?.mode,cues:t?.cues?.length,firstCue:t?.cues?.[0]?.startTime,elements:[...v.querySelectorAll('track')].map(e=>e.srclang+':'+e.readyState).slice(0,5)};})()",
        ),
      };
    }).catch((error) => ({ url, result: 'failed', detail: error.message })),
  ),
).then((rows) => console.log(JSON.stringify(rows, null, 1)));
