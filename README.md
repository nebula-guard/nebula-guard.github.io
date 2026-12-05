# NebulaGuard — project page

Static project page for **NebulaGuard: A Unified Content-Safety and Action-Risk Guardrail for Mobile GUI Agents**.

Plain HTML + CSS + a small vanilla-JS file. **No build step, no dependencies, no external network requests** — everything (fonts fall back to system fonts, figures, icons) is served from this folder, so it works offline and on GitHub Pages as-is.

## Deploy to `nebula-guard.github.io`

The repository is a *user/organization* Pages site, so the **contents of this `site/` folder must be at the repository root** (that is where GitHub Pages looks for `index.html`).

```bash
# from the repo root (the folder tracked by git)
cp -r site/. .
git add -A
git commit -m "Build NebulaGuard project page"
git push
```

Then in **Settings → Pages** choose *Deploy from a branch: `main` / `(root)`*.
`http://nebula-guard.github.io/` — note the hyphen in the owner name; the URL is `nebula-guard.github.io`, not `nebulaguard.github.io`.

`.nojekyll` is included so files/folders starting with `_` are served untouched.

### Local preview

```bash
python3 -m http.server 8000 --directory site
# then open http://localhost:8000
```

Opening `site/index.html` directly from disk also works.

## Structure

```
site/
├── index.html              # all page content
├── .nojekyll               # disable Jekyll on GitHub Pages
├── robots.txt / sitemap.xml
└── assets/
    ├── css/style.css       # styles (responsive, print, reduced-motion)
    ├── js/main.js          # sticky nav, active section, lightbox, BibTeX copy, toasts
    ├── og.png              # 1200×630 social preview image
    ├── icons/              # Hugging Face / ModelScope logos used by the hero buttons
    └── figs/               # all figures (PNG, exported from the paper's SVGs)
```

## Page structure

| # | Section | Content |
|---|---|---|
| 1 | **Hero** | title, authors, and four resource buttons — **arXiv / GitHub / Hugging Face / ModelScope** (all currently show a "coming soon" toast), followed by four key results |
| 2 | **Overview** | a short introduction to NebulaGuard plus the *Overview of NebulaGuard* pipeline figure |
| 3 | **Key Techniques** | five component blocks: ① Label System ② Automated Data Collection ③ Red-Team Testing ④ Probability Calibration ⑤ Multi-Head Architecture |
| 4 | **Evaluation** | A. Instruction-level content safety · B. Step-level action risk & content safety (B.1 open set → B.2 in-house set → B.3 business scenarios) · C. Deployment latency · plus Limitations |
| 5 | **Demo** | placeholder |
| 6 | **Case Study** | placeholder |
| 7 | **BibTeX** | citation with a copy button |

## Things you still need to fill in

Everything below is marked with a comment in `index.html`.

| What | Where | How |
|---|---|---|
| **Resource links** | hero buttons `data-placeholder="arxiv / github / huggingface / modelscope"` | Replace `href="#"` with the real URL (e.g. `https://arxiv.org/abs/…`, `https://github.com/nebula-guard/…`, `https://huggingface.co/…`, `https://modelscope.cn/…`). As soon as `href` is not `#`, the button behaves as a normal link and the toast stops firing. Optional: host the PDF at `assets/paper.pdf` and add a fifth button if you want a direct PDF entry. |
| **Demo** | `#demo` section | Replace the `.placeholder` block — two ready-made snippets (local `<video>` or embedded player) are in the comment right below it. |
| **Case study** | `#case-study` section | Replace the `.placeholder` block — an example `.case` layout is in the comment right below it. Two annotated examples from the paper are already exported as `assets/figs/fig_g1_annotation.png` and `assets/figs/fig_g2_case.png`. |
| **Venue / BibTeX** | hero `.venue`, `#bibtex` block | Change `Preprint` and the `booktitle`/`year` once accepted. Key is `ding2026nebulaguard`. |
| **Author details** | hero `.authors` / `.affiliations` | The corresponding-author line currently just says “Corresponding author” — add the e-mail if the preprint has one. |

## Updating a figure

Figures were exported from the original vector sources in the paper folder (`Desktop/paper/svg/*.svg`, `双重标签体系_v2.svg`, `NSFA 多分类头方案简图_en.svg`, `Agent 自动化红队攻击测试系统-技术架构图-en.svg`, `数采系统架构图.svg`) by rendering them in headless Chrome at 1.6–2.2× and trimming white borders. To re-export, see `prep_svg.py` in the workspace root.

If you replace a figure, keep the same filename (or update `src` **and** the `href` of its `<a class="zoomable">` wrapper — that is the enlarged version shown by the lightbox).

## Notes

- Figures 1–8 and the appendix figures are taken from the paper; results in the tables are transcribed from it. The paper's Fig. 5/6 are provided in the cleaner original SVG exports (`fig5_pr.png`, `fig6_radar_svg.png`) where available.
- The benchmark table labels `NebulaGuard-Badvalue / -Political / -Attack / -GUI`; in the Fig. 5 panels these datasets appear as `ZTE_Badvalue / ZTE_Political / ZTE_Attack` from an earlier naming. Rename in the SVG source if you want them consistent.
- Accessibility: the figures are focusable links with `alt` text and open in an in-page lightbox (Esc / click to close); with a modifier key they open in a new tab.
