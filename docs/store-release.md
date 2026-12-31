# DubDojo 1.0.5 for the Chrome Web Store

After completing the checklist below, upload DubDojo-Chrome-1.0.5-Store.zip. Choose English as the default listing language.

## Store listing

The package contains `_locales` for English and Ukrainian, so the name and the short description are translated by the package. Paste the detailed description and upload the images for each language in the dashboard. Category: Education.

### English

DubDojo adds translated subtitles and voice-over to YouTube videos and Udemy lessons. Choose the language of the video and the language you want: more than 30 languages in Chrome's built-in translator, from English to Ukrainian by default. Translation runs on your computer. It is free, with no account and no ads.

HOW TO START
1. Open a YouTube video or a Udemy lesson.
2. Click the DubDojo icon and choose the video language, the translation language and a mode.
3. Click Start translating and play the video.

WHAT YOU GET
• Subtitles over the video. Change their size, font, color and position.
• Voice-over with seven built-in Ukrainian and Russian voices. Listen to a sample before you download one. For other languages, use the voices installed on your computer.
• Prepared subtitles: the whole transcript is translated first, then you can compare both languages, jump to a line and save an SRT file.
• Your own SRT or VTT file when a video has no captions.
• A glossary for technical terms.

TIP FOR VOICE-OVER
On YouTube, DubDojo opens the video transcript by itself, prepares several phrases once and then reads without pausing the video. If the voice falls behind, the video slows down a little.

GOOD TO KNOW
• Needs Chrome 138 or later on a computer. Chrome downloads a language pack the first time, and each built-in voice is a one-time download of 63 or 114 MB.
• The video needs captions in the language you choose, or your own subtitle file.
• Tested on YouTube, Udemy and Coursera. Loom, Apple Developer and other sites should work when the video is on the page itself and has captions.
• YouTube Shorts and embedded players are not supported.

Captions and viewing history are not sent to the developer. Source code (GPL-3.0): https://github.com/AlexandrFedorenko/dubdojo-chrome
Report a problem: https://github.com/AlexandrFedorenko/dubdojo-chrome/issues

Made by Agendojo: https://agendojo.com/

DubDojo is an independent project and is not affiliated with Google, YouTube, Udemy or Coursera.

### Українська

DubDojo додає до відео YouTube та уроків Udemy перекладені субтитри й озвучення. Виберіть мову відео й мову перекладу: доступно понад 30 мов. Переклад виконує вбудований перекладач Chrome на вашому комп’ютері. Безкоштовно, без акаунта й реклами.

ЯК ПОЧАТИ
1. Відкрийте відео YouTube або урок Udemy.
2. Натисніть значок DubDojo, виберіть мову відео, мову перекладу й режим.
3. Натисніть «Почати переклад» і запустіть відео.

ЩО ВМІЄ
• Субтитри поверх відео. Можна змінювати розмір, шрифт, колір і положення.
• Озвучення: сім вбудованих українських і російських голосів. Кожен можна послухати до завантаження. Для інших мов підійдуть голоси, установлені на комп’ютері.
• Підготовлені субтитри: спочатку перекладається весь текст, потім можна порівняти обидві мови, перейти до потрібної фрази й зберегти файл SRT.
• Власний файл SRT або VTT, якщо у відео немає субтитрів.
• Глосарій для технічних термінів.

ПОРАДА ДЛЯ ОЗВУЧЕННЯ
На YouTube DubDojo сам відкриває розшифровку відео, один раз готує кілька фраз і далі читає, не ставлячи відео на паузу. Якщо голос не встигає, відео трохи сповільнюється.

ЩО ВАРТО ЗНАТИ
• Потрібен Chrome 138 або новіший на комп’ютері. Під час першого запуску Chrome завантажить мовний пакет, а кожен вбудований голос завантажується один раз, 63 або 114 МБ.
• У відео мають бути субтитри вибраною мовою або ваш файл.
• Перевірено на YouTube, Udemy та Coursera. Loom, Apple Developer та інші сайти мають працювати, якщо відео розміщене на самій сторінці й має субтитри.
• YouTube Shorts і вбудовані плеєри не підтримуються.

Субтитри й історія переглядів не надсилаються розробнику. Вихідний код (GPL-3.0): https://github.com/AlexandrFedorenko/dubdojo-chrome
Повідомити про проблему: https://github.com/AlexandrFedorenko/dubdojo-chrome/issues

Розроблено Agendojo: https://agendojo.com/

DubDojo — незалежний проєкт, не пов’язаний із Google, YouTube, Udemy та Coursera.

## Single purpose and permissions

Single purpose — Translate the captions of the video selected by the user and read the translation aloud.

| Permission | Reason |
| --- | --- |
| activeTab | Access the current video tab after the user clicks the icon. |
| scripting | Inject the packaged caption reader and subtitle overlay into that tab. |
| sidePanel | Keep the controls beside the video. |
| tts | Read translations with a local system voice. |
| storage | Remember preferences on the device. |

No host permissions. No remote code: the speech engine (WebAssembly) is inside the package. The extension downloads only voice model files, which are data, from a fixed revision on huggingface.co and checks their SHA-256. The content security policy allows no other addresses.

## Data disclosures

The extension handles website content (captions, video title and address) on the device. On Udemy it may repeat the page's own request for the caption file, without cookies. It sends no captions or viewing history to the developer or voice provider. Downloading a voice from huggingface.co exposes the IP address to the host and sends no cookies. Check the dashboard wording against the included privacy.html when filling in the form.

## Reviewer instructions

1. In desktop Chrome 138+, open https://www.youtube.com/watch?v=aircAruvnKk.
2. Click the DubDojo icon. Keep Ukrainian and Subtitles selected and click Start translating. Chrome may download a language pack.
3. Play the video. Translated subtitles appear over it.
4. Click Stop to remove them.
5. For voice-over, choose Voice-over and click Start translating. The Lada voice (63 MB) is downloaded first.

No account or other software is needed for this check. Udemy lessons need a Udemy account with access to the course.

## Before submission

- Complete the manual run in docs/platform-testing.md, including the reviewer video above.
- Register the publisher, verify the contact email, enable two-step verification and declare the trader status.
- Publish dist/store/privacy.html at a public HTTPS address and provide a support contact.
- Make the matching Source ZIP publicly available at no charge, verify its download and include the direct link in the listing before distributing any builds. Review docs/licensing.md.
- Upload the four screenshots for each language from docs/store-assets and docs/store-assets/uk, plus icon128.png, tile.png and marquee.png.
- Start with an unlisted release for testers.

[Program policies](https://developer.chrome.com/docs/webstore/program-policies/policies) · [Images](https://developer.chrome.com/docs/webstore/images) · [Privacy dashboard](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)
