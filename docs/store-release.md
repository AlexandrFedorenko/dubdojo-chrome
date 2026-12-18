# DubDojo 1.0.3 for the Chrome Web Store

After completing the checklist below, upload DubDojo-Chrome-1.0.3-Store.zip. Choose English as the default listing language.

## Store listing

**Name**

DubDojo – Subtitle Translator and Voice-over

**Short description**

Translate English YouTube and Udemy captions into Russian or Ukrainian on your device and hear them read aloud.

**Category**

Education

**Detailed description**

DubDojo is free and open source. Watch English YouTube videos and Udemy lessons with Russian or Ukrainian subtitles, or listen to the translation in a natural voice. Translation runs on your device with Chrome's built-in translator. No account or API key is needed.

- Show translated subtitles over the video. Change their size, font, color, background and position.
- Listen to the translation. The next phrases are prepared while the current one is read, and the video waits if the voice falls behind. On YouTube, open the transcript for this. Without it the video pauses for each phrase.
- Prepare subtitles for the whole video from the YouTube or Udemy transcript and compare both languages. Export the translation as SRT when the transcript has timestamps.
- Use your own SRT or VTT file when a video has no captions.
- Add a glossary to control how terms are translated.

To start, open a YouTube video or a Udemy lesson you have access to, turn on English CC, click the DubDojo icon and choose a language. Click Stop or close the panel to remove the subtitles and restore the sound.

Requires desktop Chrome 138 or later. Chrome downloads a language pack the first time. The built-in Russian and Ukrainian voices are downloaded once, 63 MB each, and then work offline. You can also use the voices installed on your computer. Works on regular YouTube watch pages and Udemy lessons with English captions. Support for other sites is experimental and requires a compatible HTML5 player with English captions or your own SRT or VTT file. Shorts and embedded players are not supported. The interface is available in English, Russian and Ukrainian.

DubDojo is an independent product and is not affiliated with YouTube, Google or Udemy.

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

1. In desktop Chrome 138+, open https://www.youtube.com/watch?v=aircAruvnKk and turn on English CC.
2. Click the DubDojo icon. Keep Russian and Subtitles selected and click Start translating. Chrome may download a language pack.
3. Play the video. Translated subtitles appear over it.
4. Click Stop to remove them.
5. For voice-over, choose Voice-over and click Start translating. The Denis voice (63 MB) is downloaded first.

No account or other software is needed for this check. Udemy lessons need a Udemy account with access to the course.

## Before submission

- Complete the manual run in docs/platform-testing.md, including the reviewer video above.
- Register the publisher, verify the contact email, enable two-step verification and declare the trader status.
- Publish dist/store/privacy.html at a public HTTPS address and provide a support contact.
- Make the matching Source ZIP publicly available at no charge, verify its download and include the direct link in the listing before distributing any builds. Review docs/licensing.md.
- Upload the four screenshots from dist/store/screenshots, icon128.png and tile.png.
- Start with an unlisted release for testers.

[Program policies](https://developer.chrome.com/docs/webstore/program-policies/policies) · [Images](https://developer.chrome.com/docs/webstore/images) · [Privacy dashboard](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)
