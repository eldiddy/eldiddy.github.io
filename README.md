# eldiddy.github.io

Personal site of Sebastián Calderón, published with GitHub Pages.

Plain HTML and CSS: no build step, no framework, no JavaScript and no external requests.

```
index.html          English (default)
es/index.html       Spanish
404.html            Not-found page (served by GitHub Pages)
assets/css/style.css
assets/img/         Optimized project images and the Open Graph card
favicon.svg
.nojekyll           Serve files as-is, without Jekyll
```

## Preview locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000/> and <http://localhost:8000/es/>. Pages use root-relative paths (`/assets/...`), so serve the repository root rather than opening the files directly.

## Editing

- Both languages share `assets/css/style.css`. Keep `index.html` and `es/index.html` in sync when content changes.
- The colour theme follows the visitor's system setting (`prefers-color-scheme`).
- Keep images under 200 KB (for example `convert in.jpg -resize 960x -strip -quality 80 -interlace JPEG out.jpg`).
