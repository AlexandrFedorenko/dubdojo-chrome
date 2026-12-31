"""Build the privacy page and collect the listing materials outside the extension."""
from pathlib import Path
from html import escape
import re
from shutil import copyfile

root = Path(__file__).resolve().parents[1]
out = root / 'dist' / 'store'
out.mkdir(exist_ok=True, parents=True)
art = root / 'docs/store-assets'
(out / 'screenshots').mkdir(exist_ok=True)
copyfile(art / 'tile.png', out / 'tile.png')
copyfile(art / 'marquee.png', out / 'marquee.png')
for shot in art.glob('[0-9][0-9]-*.png'):
    copyfile(shot, out / 'screenshots' / shot.name)
copyfile(root / 'assets/icon128.png', out / 'icon128.png')
copyfile(root / 'docs/store-release.md', out / 'store-release.md')
parts = ['''<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>DubDojo Privacy Policy</title>
<style>body{margin:4vw auto;padding:0 5vw;max-width:44em;background:#0b0e14;color:#e6e9f0;font:17px/1.6 system-ui;overflow-wrap:anywhere}h1{line-height:1.2}code{color:#38d5f2}</style><main>''']
for paragraph in (root / 'docs/privacy-en.md').read_text(encoding='utf-8').strip().split('\n\n'):
    text = re.sub(r'`([^`]+)`', r'<code>\1</code>', escape(paragraph))
    if text.startswith('# '):
        parts.append('<h1>' + text[2:] + '</h1>')
    elif '\n- ' in text:
        heading, *rows = text.split('\n- ')
        parts.append('<h2>' + heading.rstrip(':') + '</h2><ul>' + ''.join('<li>'+row+'</li>' for row in rows) + '</ul>')
    else:
        parts.append('<p>' + text + '</p>')
(out / 'privacy.html').write_text('\n'.join(parts + ['</main></html>']), encoding='utf-8')
