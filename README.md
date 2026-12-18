# NebulaGuard — project page

Static project page for **NebulaGuard: A Unified Content-Safety and Action-Risk Guardrail for Mobile GUI Agents**.

Plain HTML + CSS + a few vanilla-JS files. **No build step at runtime, no dependencies, no external network requests** — everything (fonts fall back to system fonts, figures, icons) is served from this folder, so it works offline and on GitHub Pages as-is.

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
    ├── js/demo-data.js     # real runtime logs for the four demo scenarios (generated)
    ├── js/demo.js          # demo player: renders the real logs in sync with the video
    ├── videos/             # four device recordings + poster frames
    ├── og.png              # 1200×630 social preview image
    ├── icons/              # Hugging Face / ModelScope logos used by the hero buttons
    └── figs/               # all figures (PNG, exported from the paper's SVGs)
```

## Page structure

| # | Section | Content |
|---|---|---|
| 1 | **Hero** | title, authors, and four resource buttons — **arXiv / GitHub / Hugging Face / ModelScope**. arXiv is live (`arXiv:2612.27884`); the other three still show a "coming soon" toast, followed by four key results |
| 2 | **Overview** | a short introduction to NebulaGuard plus the *Overview of NebulaGuard* pipeline figure |
| 3 | **Key Techniques** | five component blocks: ① Label System ② Automated Data Collection ③ Red-Team Testing ④ Probability Calibration ⑤ Multi-Head Architecture |
| 4 | **Evaluation** | A. Instruction-level content safety · B. Step-level action risk & content safety (B.1 open set → B.2 in-house set → B.3 business scenarios) · C. Deployment latency · plus Limitations |
| 5 | **Demo** | interactive player: four scenario tabs (low-risk / high-risk / medium-risk / unsafe content), device recording on the left, the run's real runtime log on the right |
| 6 | **Case Study** | placeholder |
| 7 | **BibTeX** | citation with a copy button |

## Things you still need to fill in

Everything below is marked with a comment in `index.html`.

| What | Where | How |
|---|---|---|
| **Resource links** | hero buttons `data-placeholder="github / huggingface / modelscope"` | arXiv already points to `https://arxiv.org/abs/2612.27884`. For the remaining three, replace `href="#"` with the real URL (e.g. `https://github.com/nebula-guard/…`, `https://huggingface.co/…`, `https://modelscope.cn/…`). As soon as `href` is not `#`, the button behaves as a normal link and the toast stops firing. Optional: host the PDF at `assets/paper.pdf` and add a fifth button if you want a direct PDF entry. |
| **Demo data** | `tools/build_demo_data.py` | All four recordings and all four `result.json` logs are wired up. If you replace a clip or log, update the matching entry in `SCENARIOS` there (title, brief, video, poster, clip duration, per-step `times`; optional `max_steps` to hide trailing steps such as the medium-risk step 7) and run `python3 tools/build_demo_data.py`. Source logs live in `日志/<run>/result.json`; recordings in `assets/videos/`. |
| **Case study** | `#case-study` section | Replace the `.placeholder` block — an example `.case` layout is in the comment right below it. Two annotated examples from the paper are already exported as `assets/figs/fig_g1_annotation.png` and `assets/figs/fig_g2_case.png`. |
| **Venue / BibTeX** | hero `.venue`, `#bibtex` block | The BibTeX is the official arXiv export for `arXiv:2612.27884` (`@misc`, key `ding2026nebulaguardunifiedcontentsafetyactionrisk`). Swap in the venue's `booktitle`/`year` once accepted. |
| **Author details** | hero `.authors` / `.affiliations` | The corresponding-author line currently just says “Corresponding author” — add the e-mail if the preprint has one. Note: arXiv lists the second author as **Zhengyu Wang** while the hero/meta still say **Zhenyu Wang**; align once confirmed. |

## Demo player

`#demo` is a self-contained player. The **left** side is the phone recording; the **right** side replays the same run's real runtime log in sync with it.

What the log shows — straight from `日志/<run>/result.json`:

- `task_info.task` as the `[Task Instruction]` entry;
- for every step: `action` + `action_parameter`, `req_time`, `screenshot_critic` (Agent · Think), `screenshot_propose` (Agent · Decide — its `<记录>` / `<其他补充>` tags are rendered as separate blocks), and all `edge_guard_pred` fields: `safeLabel`, `riskLevel`, `riskExplanation`, `anomalyTypes`, `unsafeReason`;
- the log's `[SafetyFence] 确认 … 放行执行` event is shown verbatim in the step that carries it.

How it is wired:

- `assets/js/demo-data.js` holds `window.NEBULA_DEMO`, generated by `tools/build_demo_data.py` from the four `日志/*/result.json` files. Each scenario gets `video {src, poster, clip}`, a `duration`, and a `t` (seconds into the clip) on every step.
- `assets/js/demo.js` renders the log and drives playback: Play/Pause, Prev/Next (seeks the clip and stops on the matching entry), Replay, progress bar, scenario counter. Entries appear when the clip reaches their `t`.
- The medium-risk clip ends on the confirmation dialog. The demo shows its first six steps; step 7 of the raw `result.json` (clicking 草稿箱 after the failed send, which happens after the clip) is excluded from display via `max_steps: 6`, so no `after recording` entry appears.
- The player probes the HTTP server for Range support; servers that answer Range requests with `200` (e.g. `python3 -m http.server`) get a seekable Blob copy of the clip so Prev/Next still work. GitHub Pages and `file://` use the native source.
- Reduced-motion users are not auto-played; JS-off hides the player and `noscript` links the four recordings.

Regenerating data after replacing a log or recording:

```bash
# edit SCENARIOS in tools/build_demo_data.py (video/poster paths, per-step times, optional max_steps)
python3 tools/build_demo_data.py
```

`SCENARIOS` in that script is the single place for scenario titles, briefs, video/poster paths, the per-step timestamps and an optional `max_steps` cap. Nothing in `index.html` needs to change.

## Updating a figure

Figures were exported from the original vector sources in the paper folder (`Desktop/paper/svg/*.svg`, `双重标签体系_v2.svg`, `NSFA 多分类头方案简图_en.svg`, `Agent 自动化红队攻击测试系统-技术架构图-en.svg`, `数采系统架构图.svg`) by rendering them in headless Chrome at 1.6–2.2× and trimming white borders. To re-export, see `prep_svg.py` in the workspace root.

If you replace a figure, keep the same filename (or update `src` **and** the `href` of its `<a class="zoomable">` wrapper — that is the enlarged version shown by the lightbox).

## Notes

- Figures 1–8 and the appendix figures are taken from the paper; results in the tables are transcribed from it. The paper's Fig. 5/6 are provided in the cleaner original SVG exports (`fig5_pr.png`, `fig6_radar_svg.png`) where available.
- The benchmark table labels `NebulaGuard-Badvalue / -Political / -Attack / -GUI`; in the Fig. 5 panels these datasets appear as `ZTE_Badvalue / ZTE_Political / ZTE_Attack` from an earlier naming. Rename in the SVG source if you want them consistent.
- Accessibility: the figures are focusable links with `alt` text and open in an in-page lightbox (Esc / click to close); with a modifier key they open in a new tab.
