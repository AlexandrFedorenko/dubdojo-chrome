# DubDojo Privacy Policy

Version 1.0.4, December 31, 2026.

DubDojo translates video captions between the languages you choose and can read the translation aloud. It runs only in the video tab where you click its icon, on YouTube, Udemy or another site with an HTML5 video. There it reads the video address and title, the captions shown in the player, the transcript, and the player state. After you start translating, it can open the video transcript, turn captions on and choose their language. During voice-over it can slow down or briefly hold the video and change its volume. It does not record your microphone or the video's audio.

Translation uses Chrome's built-in Translator API on your device. Chrome may download a language pack the first time. Caption language detection also uses a Chrome function on your device. Speech uses system voices that Chrome reports as local, or a Piper voice that runs inside the extension. DubDojo downloads a Piper voice once from huggingface.co when you first preview it or start voice-over with it. This request carries no cookies and no caption text, but the server sees your IP address. On Udemy, DubDojo may read again the caption file that the lesson page already loaded from Udemy's server. This request carries no cookies. DubDojo does not send captions, files or viewing activity to the developer or to any third-party service.

DubDojo stores your preferences in `chrome.storage.local` in your Chrome profile. These are the interface and translation languages, mode, voice, speech rate, original volume, caption style and position, and your glossary. Downloaded voices are kept in the extension's cache. Captions and translations are processed in memory. After an interruption, the panel may keep partial translations so you can resume preparation. Imported subtitles stay available in the panel after Stop until you clear or replace them or close the panel. If you export a translated SRT file, it is saved to your downloads folder.

Permissions:
- activeTab and scripting read captions in the tab you choose and show the translation over the video.
- sidePanel displays the controls.
- tts reads translations with a system voice.
- storage saves your preferences.

DubDojo has no analytics or advertising. The developer does not receive, sell or share your data.

Uninstalling DubDojo removes its stored preferences and voices. Files you exported stay on your computer. For privacy questions, use the developer contact on the Chrome Web Store listing.
