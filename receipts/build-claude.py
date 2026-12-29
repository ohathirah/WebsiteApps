#!/usr/bin/env python3
"""Build the version hosted on claude.ai: python3 build-claude.py OUTPUT_DIR"""
import base64, pathlib, re, shutil, sys

here, out = pathlib.Path(__file__).parent, pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
for name in ('store.js', 'pdf.js', 'merge.js', 'drive-claude.js', 'app.js'):
    shutil.copy(here / name, out / name)

css = (here / 'styles.css').read_text()
css = re.sub(r'url\((fonts/[^)]+)\)', lambda m: 'url(data:font/woff2;base64,' + base64.b64encode((here / m[1]).read_bytes()).decode() + ')', css)
(out / 'styles.css').write_text(css)

html = (here / 'index.html').read_text()
html = re.sub(r'  <meta http-equiv.*\n|  <link rel="(manifest|icon|apple-touch-icon)".*\n|  <meta name="(mobile|apple)[^>]*>\n|  <script src="config.js"></script>\n', '', html)
html = html.replace('src="drive.js"', 'src="drive-claude.js"')
html = html.replace('</title>', '</title>\n  <meta name="claude:search" content="Receipt organizer. Photograph or choose receipt photos, turn them into PDFs, and file them in folders in your own Google Drive, with totals in RM and search. Navy, grey and sky blue. Expense tracker, receipt scanner.">')
(out / 'index.html').write_text(html)
