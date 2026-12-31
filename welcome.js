/* Shown once after installation, in the language of Chrome. */
(async function () {
  const $ = (id) => document.getElementById(id);
  const chromeLanguage = chrome.i18n.getUILanguage().split('-')[0];
  const language = ['ru', 'uk'].includes(chromeLanguage) ? chromeLanguage : 'en';
  const t = (phrase) => DubDojoLocale.translate(language, phrase);
  document.documentElement.lang = language;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent.trim();
    if (text) walker.currentNode.textContent = t(text);
  }
  $('demo').src = 'assets/welcome-' + language + '.webp';
  $('demo').alt = t('Урок с переведёнными субтитрами, рядом панель DubDojo.');
  document.body.hidden = false;
  // Chrome opens the panel only straight after a click, so the window is found in advance.
  const { id: windowId } = await chrome.windows.getCurrent();
  $('open-panel').addEventListener('click', async () => {
    try {
      await chrome.sidePanel.open({ windowId });
    } catch {
      $('next-text').textContent = t('Откройте видео и нажмите значок DubDojo рядом с адресной строкой.');
    }
    $('intro').hidden = true;
    $('next-step').hidden = false;
    $('next-link').focus();
  });
})();
