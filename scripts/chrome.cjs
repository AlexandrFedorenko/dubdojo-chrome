/* Starts an isolated Chrome profile with the extension and exposes small DevTools helpers. */
const { spawn } = require('node:child_process');
const { mkdtemp, rm } = require('node:fs/promises');
const { readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

async function withChrome(work) {
  const profile = await mkdtemp(join(tmpdir(), 'dubdojo-smoke-'));
  const browser = spawn(
    process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    [
      ...(process.env.DUBDOJO_HEADED ? [] : ['--headless=new']),
      '--remote-debugging-pipe',
      '--enable-unsafe-extension-debugging',
      '--no-first-run',
      '--mute-audio',
      '--window-size=1280,960',
      '--no-default-browser-check',
      '--lang=en',
      '--user-data-dir=' + profile,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
  );
  const pending = new Map(),
    listeners = new Map();
  let id = 0,
    buffer = '';
  browser.stdio[4].setEncoding('utf8').on('data', (chunk) => {
    buffer += chunk;
    for (let end; (end = buffer.indexOf('\0')) >= 0;) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (message.id) pending.get(message.id)?.(message);
      else listeners.get(message.sessionId + message.method)?.(message.params);
    }
  });
  const cdp = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const requestId = ++id;
      const timeout = setTimeout(() => reject(new Error(method + ' timed out')), 45000);
      pending.set(requestId, (message) => {
        clearTimeout(timeout);
        pending.delete(requestId);
        if (message.error) reject(new Error(method + ': ' + message.error.message));
        else resolve(message.result);
      });
      browser.stdio[3].write(JSON.stringify({ id: requestId, method, params, sessionId }) + '\0');
    });
  async function attach(targetId) {
    const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
    const page = {
      targetId,
      send: (method, params) => cdp(method, params, sessionId),
      on: (method, run) => listeners.set(sessionId + method, run),
      async run(expression) {
        const result = await cdp(
          'Runtime.evaluate',
          { expression, returnByValue: true, awaitPromise: true, userGesture: true },
          sessionId,
        );
        if (result.exceptionDetails)
          throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
      },
      async until(expression, label, seconds = 10) {
        for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
          // The panel is cross-origin isolated, so Chrome replaces its process while it opens.
          const value = await page.run(expression).catch((error) => {
            if (!/execution context/.test(error.message)) throw error;
          });
          if (value) return value;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        throw new Error('Timed out: ' + label);
      },
    };
    return page;
  }
  const open = async (url) => attach((await cdp('Target.createTarget', { url })).targetId);
  try {
    const { id: extension } = await cdp('Extensions.loadUnpacked', {
      path: process.env.DUBDOJO_QA_PATH || join(__dirname, '..'),
    });
    const panelUrl = 'chrome-extension://' + extension + '/panel.html';
    // A new installation opens the welcome page. Close it, so that it does not cover the tested tab.
    const welcome = 'chrome-extension://' + extension + '/welcome.html';
    let page;
    for (let i = 0; i < 50 && !page; i++) {
      if (i) await new Promise((resolve) => setTimeout(resolve, 100));
      page = (await cdp('Target.getTargets')).targetInfos.find((target) => target.url === welcome);
    }
    if (page) await cdp('Target.closeTarget', { targetId: page.targetId });
    else if (process.env.DUBDOJO_QA_WELCOME !== '0') throw new Error('The welcome page did not open');
    // Click the toolbar icon on the video tab, then drive the same panel document in a background tab.
    async function openPanel(video, url) {
      await cdp('Target.activateTarget', { targetId: video.targetId });
      const tabs = (await cdp('Target.getTargets', { filter: [{ type: 'tab' }] })).targetInfos;
      const tab = tabs.find((target) => target.url === url);
      if (!tab) throw new Error('Video tab not found');
      const press = async () => {
        await cdp('Target.activateTarget', { targetId: video.targetId });
        await cdp('Extensions.triggerAction', { id: extension, targetId: tab.targetId });
      };
      await press();
      const panel = await attach(
        (await cdp('Target.createTarget', { url: panelUrl, background: true })).targetId,
      );
      await panel.until('typeof start==="function"&&modelCheck>0', 'panel ready');
      await cdp('Target.activateTarget', { targetId: video.targetId });
      const granted = 'activeTab().then(tab=>DubDojoCore.allowed(tab?.url))';
      if (!(await panel.run(granted))) {
        await press();
        await panel.until(granted, 'toolbar grant');
      }
      return panel;
    }
    return await work({ cdp, open, openPanel, panelUrl });
  } finally {
    const closed = new Promise((resolve) => browser.once('close', resolve));
    browser.kill();
    await closed;
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
// Serves voice files from DUBDOJO_VOICE_MODELS. Without it the extension downloads them, about 63 MB each.
async function supplyVoices(panel) {
  const folder = process.env.DUBDOJO_VOICE_MODELS;
  if (!folder) return;
  panel.on('Fetch.requestPaused', ({ requestId, request }) => {
    void panel
      .send('Fetch.fulfillRequest', {
        requestId,
        responseCode: 200,
        responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }],
        body: readFileSync(join(folder, request.url.split('/').at(-1))).toString('base64'),
      })
      .catch(console.error);
  });
  await panel.send('Fetch.enable', { patterns: [{ urlPattern: 'https://huggingface.co/*' }] });
}
module.exports = { withChrome, supplyVoices };
