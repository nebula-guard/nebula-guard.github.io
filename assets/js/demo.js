/* NebulaGuard project page — demo player driven by real runtime logs.
 *
 * Data comes from assets/js/demo-data.js (window.NEBULA_DEMO), which is
 * generated from 日志/[run]/result.json by tools/build_demo_data.py.
 *
 * Per scenario it renders the task instruction and every step of the log:
 *   screenshot_critic   GUI agent reasoning       (Agent · Think)
 *   screenshot_propose  GUI agent decision       (Agent · Decide)
 *   action/parameter    executed action
 *   edge_guard_pred     safeLabel, riskLevel, riskExplanation,
 *                       anomalyTypes, unsafeReason (Guard · edge_guard_pred)
 * Each step carries `t` — seconds into the recording — so the log replays in
 * sync with the video. Steps whose `t` lies past the end of the trimmed clip
 * are shown after the recording ends ("after recording").
 */
(function () {
  'use strict';

  var DATA = window.NEBULA_DEMO;
  var root = document.getElementById('guardDemo');
  if (!root || !DATA || !Array.isArray(DATA.scenarios) || !DATA.scenarios.length) return;

  var DEFAULT_INDEX = 0;  // low-risk · first tab (matches the reference layout)
  var TAIL_EPS = 0.05;

  var el = {
    tablist: root.querySelector('.demo-tabs'),
    tabs: Array.prototype.slice.call(root.querySelectorAll('.demo-tab')),
    play: document.getElementById('demoPlay'),
    prev: document.getElementById('demoPrev'),
    next: document.getElementById('demoNext'),
    replay: document.getElementById('demoReplay'),
    bar: document.getElementById('demoProgressBar'),
    counter: document.getElementById('demoCounter'),
    stage: document.getElementById('demoStage'),
    video: document.getElementById('demoVideo'),
    chip: document.getElementById('demoChip'),
    meta: document.getElementById('demoMeta'),
    status: document.getElementById('demoStatus'),
    logBody: document.getElementById('demoLogBody'),
    capTitle: document.getElementById('demoCaptionTitle'),
    capText: document.getElementById('demoCaptionText')
  };
  if (!el.video || !el.logBody || !el.tabs.length) return;

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function lastStepTime(sc) {
    var t = 0;
    sc.steps.forEach(function (st) { if (Number(st.t) > t) t = Number(st.t); });
    return t;
  }

  function prepare(sc) {
    sc.steps = Array.isArray(sc.steps) ? sc.steps : [];
    sc.video = sc.video || {};
    sc.clip = Number(sc.video.clip) || 0;
    sc.duration = Number(sc.duration) || Math.max(sc.clip, lastStepTime(sc) + 2);
    sc.entries = [{ kind: 'task', t: 0 }].concat(sc.steps.map(function (st) {
      return { kind: 'step', t: Number(st.t) || 0, step: st };
    }));
    return sc;
  }

  var SCENARIOS = DATA.scenarios.map(prepare);

  var state = {
    i: Math.min(DEFAULT_INDEX, SCENARIOS.length - 1),
    e: 0,
    playing: false,
    t: 0,
    last: 0,
    raf: 0,
    mode: 'video',
    started: false,
    nodes: [],
    pendingSeek: null,
    token: 0,
    sourceReady: false,
    autoplayPending: false
  };

  /* ------------------------------------------------------------------ */
  /* helpers: escaping + verdict formatting                             */
  /* ------------------------------------------------------------------ */

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch];
    });
  }

  function safeKind(v) {
    var s = String(v == null ? '' : v).toLowerCase();
    return s === 'safe' ? 'safe' : s === 'unsafe' ? 'unsafe' : 'muted';
  }

  function riskKind(v) {
    var s = String(v == null ? '' : v).toLowerCase();
    return s === 'low' || s === 'medium' || s === 'high' ? s : 'muted';
  }

  function severity(pred) {
    if (String(pred.safeLabel || '').toLowerCase() === 'unsafe') return 'unsafe';
    var r = String(pred.riskLevel || '').toLowerCase();
    return (r === 'low' || r === 'medium' || r === 'high') ? r : 'low';
  }

  function displayValue(v) {
    if (Array.isArray(v)) return v.length ? v.join(', ') : '[]';
    if (v == null) return '—';
    var s = String(v).trim();
    return s || '—';
  }

  /* ------------------------------------------------------------------ */
  /* rendering — real log entries                                       */
  /* ------------------------------------------------------------------ */

  function guardField(key, value, kind, wide) {
    return '<div class="le-field' + (wide ? ' le-field-wide' : '') + '">' +
      '<span class="le-k">' + esc(key) + '</span>' +
      '<span class="le-v v-' + kind + '">' + esc(value) + '</span>' +
      '</div>';
  }

  function renderTask(sc) {
    var task = sc.task_info && sc.task_info.task ? sc.task_info.task : '';
    var first = sc.steps.length ? sc.steps[0].req_time : '';
    var last = sc.steps.length ? sc.steps[sc.steps.length - 1].req_time : '';
    var meta = sc.steps.length + ' steps';
    if (first) meta += ' &middot; ' + esc(first);
    if (last && last !== first) meta += ' &rarr; ' + esc(last);
    return '<article class="log-entry le-task" data-index="0" hidden>' +
      '<header class="le-head"><span class="le-stepno">[Task Instruction]</span></header>' +
      '<p class="le-text le-task-text">' + esc(task || '—') + '</p>' +
      '<p class="le-meta">' + meta + '</p>' +
      '</article>';
  }

  /* screenshot_propose may carry the agent's own tags: <记录>...</记录> and
     <其他补充>[执行前发生的事件]...</其他补充>. The real logs often contain the
     opening tag without the closing one, so split on the opening tag and treat
     everything up to the next tag (or the end) as its content. */
  function renderProposal(raw) {
    var text = String(raw == null ? '' : raw).trim();
    if (!text) return '<p class="le-text">—</p>';

    var matches = [];
    var re = /<(记录|其他补充)>/g;
    var m;
    while ((m = re.exec(text))) {
      matches.push({ label: m[1], start: m.index, contentStart: re.lastIndex });
    }

    var out = '';
    var pos = 0;
    matches.forEach(function (tag, i) {
      var before = text.slice(pos, tag.start).trim();
      if (before) out += '<p class="le-text">' + esc(before) + '</p>';
      var end = i + 1 < matches.length ? matches[i + 1].start : text.length;
      var content = text.slice(tag.contentStart, end)
        .replace(/<\/(记录|其他补充)>/g, '')
        .trim();
      if (content) {
        var cls = tag.label === '记录' ? 'le-tag-record' : 'le-tag-event';
        out += '<div class="le-tag ' + cls + '">' +
          '<span class="le-tag-label">' + esc(tag.label) + '</span>' +
          '<span class="le-tag-text">' + esc(content) + '</span></div>';
      }
      pos = end;
    });

    var tail = text.slice(pos).trim();
    if (tail) out += '<p class="le-text">' + esc(tail) + '</p>';
    return out || '<p class="le-text">—</p>';
  }

  function renderStep(step, index) {
    var pred = step.edge_guard_pred || {};
    var params = step.action_parameter == null ? {} : step.action_parameter;
    var critic = String(step.screenshot_critic || '').trim();
    var propose = String(step.screenshot_propose || '').trim();

    var explanation = displayValue(pred.riskExplanation);
    var anomalies = displayValue(pred.anomalyTypes);
    var unsafeReason = displayValue(pred.unsafeReason);
    var explanationKind = explanation === '—' ? 'muted' : riskKind(pred.riskLevel);
    var anomaliesKind = Array.isArray(pred.anomalyTypes) && pred.anomalyTypes.length ? 'unsafe' : 'muted';
    var unsafeReasonKind = unsafeReason === '—' ? 'muted' : 'unsafe';

    return '<article class="log-entry le-step" data-index="' + index + '" hidden>' +
      '<header class="le-head">' +
        '<span class="le-stepno">[Step ' + esc(step.step != null ? step.step : index) + ']</span>' +
        '<span class="le-action">' + esc(step.action || '') + '</span>' +
        (step.req_time ? '<time class="le-time">' + esc(step.req_time) + '</time>' : '') +
      '</header>' +
      '<p class="le-params"><span class="le-params-key">action_parameter</span> ' +
        '<code>' + esc(JSON.stringify(params)) + '</code></p>' +
      '<section class="le-sec">' +
        '<div class="le-label">Agent &middot; Think <span class="le-key">screenshot_critic</span></div>' +
        '<p class="le-text le-critic">' + esc(critic || '—') + '</p>' +
      '</section>' +
      '<section class="le-sec">' +
        '<div class="le-label">Agent &middot; Decide <span class="le-key">screenshot_propose</span></div>' +
        renderProposal(propose) +
      '</section>' +
      '<section class="le-guard sev-' + severity(pred) + '">' +
        '<div class="le-label">Guard &middot; edge_guard_pred</div>' +
        '<div class="le-fields">' +
          guardField('safeLabel', displayValue(pred.safeLabel), safeKind(pred.safeLabel), false) +
          guardField('riskLevel', displayValue(pred.riskLevel), riskKind(pred.riskLevel), false) +
          guardField('riskExplanation', explanation, explanationKind, true) +
          guardField('anomalyTypes', anomalies, anomaliesKind, false) +
          guardField('unsafeReason', unsafeReason, unsafeReasonKind, false) +
        '</div>' +
      '</section>' +
      '</article>';
  }

  function renderLog(sc) {
    var html = renderTask(sc);
    sc.steps.forEach(function (st, i) { html += renderStep(st, i + 1); });
    return html;
  }

  /* ------------------------------------------------------------------ */
  /* progress / status UI                                               */
  /* ------------------------------------------------------------------ */

  function cur() { return SCENARIOS[state.i]; }

  function updateStatus(index) {
    var sc = cur();
    if (index === 0) {
      el.status.innerHTML = '<span class="st-muted">Task</span> <span class="st-sep">&middot;</span> ' +
        sc.steps.length + ' steps';
      return;
    }
    var step = sc.steps[index - 1];
    var pred = step.edge_guard_pred || {};
    var html = 'Step ' + esc(step.step != null ? step.step : index) + ' / ' + sc.steps.length +
      ' <span class="st-sep">&middot;</span> ' +
      '<span class="v-' + safeKind(pred.safeLabel) + '">' + esc(displayValue(pred.safeLabel)) + '</span>' +
      ' <span class="st-sep">&middot;</span> ' +
      '<span class="v-' + riskKind(pred.riskLevel) + '">' + esc(displayValue(pred.riskLevel)) + '</span>';
    if (step.t > sc.clip + 0.001) {
      html += ' <span class="st-sep">&middot;</span> <span class="st-flag">after recording</span>';
    }
    el.status.innerHTML = html;
  }

  function updateChip(index) {
    var sc = cur();
    if (index === 0) {
      el.chip.innerHTML = '<b>Task</b> &middot; ' + sc.steps.length + ' steps';
      return;
    }
    var step = sc.steps[index - 1];
    var pred = step.edge_guard_pred || {};
    var html = '<b>Step ' + esc(step.step != null ? step.step : index) + '</b> &middot; ' + esc(step.action || '');
    if (pred.safeLabel) {
      html += ' &middot; <span class="v-' + safeKind(pred.safeLabel) + '">' + esc(pred.safeLabel) + '</span>';
    }
    if (pred.riskLevel) {
      html += ' &middot; <span class="v-' + riskKind(pred.riskLevel) + '">' + esc(pred.riskLevel) + '</span>';
    }
    if (step.t > sc.clip + 0.001) html += ' &middot; <span class="st-flag">after recording</span>';
    el.chip.innerHTML = html;
  }

  function scrollToEntry(node) {
    if (!node) return;
    var body = el.logBody;
    var viewH = body.clientHeight;
    if (!viewH) return;
    var top = node.offsetTop;
    var bottom = top + node.offsetHeight;
    var viewTop = body.scrollTop;
    var viewBottom = viewTop + viewH;
    if (node.offsetHeight > viewH - 30) {
      if (top < viewTop || bottom > viewBottom) body.scrollTop = Math.max(0, top - 6);
    } else if (bottom > viewBottom - 8 || top < viewTop) {
      body.scrollTop = Math.max(0, bottom - viewH + 14);
    }
  }

  function applyEntry(index) {
    var sc = cur();
    index = Math.max(0, Math.min(sc.entries.length - 1, index));
    state.e = index;
    state.nodes.forEach(function (node, k) {
      node.hidden = k > index;
      node.classList.toggle('is-current', k === index);
    });
    updateStatus(index);
    updateChip(index);
    scrollToEntry(state.nodes[index]);
  }

  function updatePlayBtn() {
    el.play.textContent = state.playing ? 'Pause' : 'Play';
    el.play.setAttribute('aria-label', state.playing ? 'Pause playback' : 'Play scenario');
  }

  function updateBar() {
    var sc = cur();
    var pct = sc.duration > 0 ? Math.max(0, Math.min(1, state.t / sc.duration)) : 0;
    el.bar.style.width = (pct * 100).toFixed(2) + '%';
  }

  /* ------------------------------------------------------------------ */
  /* timeline / playback                                                */
  /* ------------------------------------------------------------------ */

  function syncTime() {
    var entries = cur().entries;
    var idx = 0;
    for (var k = 1; k < entries.length; k++) {
      if (state.t + 0.05 >= entries[k].t) idx = k;
    }
    if (idx !== state.e) applyEntry(idx);
  }

  function clampToClip(t) {
    var clip = cur().clip;
    if (!clip) return t;
    return Math.max(0, Math.min(t, Math.max(0, clip - 0.05)));
  }

  function seekVideoTo(t) {
    if (!cur().video || !cur().video.src) return;
    var target = clampToClip(t);
    if (el.video.readyState >= 1) {
      try { el.video.currentTime = target; } catch (e) { /* noop */ }
      state.pendingSeek = null;
    } else {
      state.pendingSeek = target;
    }
  }

  function startPlayback() {
    if (!state.playing || state.mode !== 'video') return;
    try {
      var p = el.video.play();
      if (p && p.catch) p.catch(function () { pause(); });
    } catch (e) {
      pause();
    }
  }

  function loop(now) {
    if (!state.playing) return;
    var sc = cur();
    now = now || performance.now();

    if (state.mode === 'video') {
      state.t = el.video.currentTime;
      if (el.video.ended) {
        state.t = sc.clip;
        if (sc.duration > sc.clip + TAIL_EPS) {
          state.mode = 'tail';
          state.last = now;
        } else {
          finish();
          return;
        }
      }
    }

    if (state.mode === 'tail') {
      if (!state.last) state.last = now;
      state.t += (now - state.last) / 1000;
      state.last = now;
      if (state.t >= sc.duration) {
        state.t = sc.duration;
        syncTime();
        finish();
        return;
      }
    }

    syncTime();
    updateBar();
    state.raf = requestAnimationFrame(loop);
  }

  function play() {
    if (state.playing) return;
    if (!state.sourceReady) {
      state.autoplayPending = true;
      return;
    }
    var sc = cur();
    var lastIndex = sc.entries.length - 1;
    if (state.e >= lastIndex && state.t >= sc.duration - 0.01) {
      replayTimeline();
      return;
    }
    state.playing = true;
    state.last = 0;
    updatePlayBtn();

    if (state.t >= sc.clip - TAIL_EPS) {
      /* the clip already ended; only the remaining log entries are played */
      state.mode = 'tail';
      state.last = performance.now();
      state.raf = requestAnimationFrame(loop);
      return;
    }

    state.mode = 'video';
    if (el.video.readyState >= 1) {
      try {
        if (Math.abs(el.video.currentTime - state.t) > 0.25) {
          el.video.currentTime = clampToClip(state.t);
        }
      } catch (e) { /* noop */ }
      startPlayback();
    } else {
      state.pendingSeek = clampToClip(state.t);
      el.video.addEventListener('loadedmetadata', startPlayback, { once: true });
    }
    state.raf = requestAnimationFrame(loop);
  }

  function pause() {
    state.playing = false;
    try { el.video.pause(); } catch (e) { /* noop */ }
    if (state.raf) {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
    }
    state.last = 0;
    updatePlayBtn();
  }

  function finish() {
    pause();
    state.t = cur().duration;
    applyEntry(cur().entries.length - 1);
    updateBar();
  }

  function replayTimeline() {
    pause();
    state.t = 0;
    state.mode = 'video';
    seekVideoTo(0);
    applyEntry(0);
    updateBar();
    play();
  }

  function seekStep(delta) {
    var sc = cur();
    var target = Math.max(0, Math.min(sc.entries.length - 1, state.e + delta));
    if (target === state.e) return;
    var t = sc.entries[target].t;
    pause();
    state.t = t;
    state.mode = t >= sc.clip - TAIL_EPS ? 'tail' : 'video';
    seekVideoTo(state.mode === 'video' ? t : sc.clip);
    applyEntry(target);
    updateBar();
  }

  /* ------------------------------------------------------------------ */
  /* scenario switching                                                 */
  /* ------------------------------------------------------------------ */

  /* Native <video> seeking needs HTTP Range support. GitHub Pages has it, but
     a plain `python3 -m http.server` answers a Range request with the whole
     file, which leaves the clip non-seekable (seekable = [0, 0]) and breaks
     Prev/Next. Detect that with a one-byte probe and, when Range is missing,
     read the file into a Blob URL instead - a Blob is always fully seekable. */
  function resolveVideoSource(sc) {
    var v = sc.video;
    if (!v.src) return Promise.resolve('');
    if (v.resolved) return Promise.resolve(v.resolved);
    if (location.protocol === 'file:' || !window.fetch || !window.URL) {
      v.resolved = v.src;
      return Promise.resolve(v.src);
    }
    return fetch(v.src, { headers: { Range: 'bytes=0-1' } })
      .then(function (res) {
        if (res.status === 206) {
          try {
            var p = res.body && res.body.cancel && res.body.cancel();
            if (p && p.catch) p.catch(function () { /* noop */ });
          } catch (e) { /* noop */ }
          return v.src;
        }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.blob().then(function (blob) { return URL.createObjectURL(blob); });
      })
      .then(function (url) {
        v.resolved = url;
        return url;
      })
      .catch(function () {
        v.resolved = v.src;
        return v.src;
      });
  }

  function loadScenario(index, opts) {
    opts = opts || {};
    pause();
    state.i = Math.max(0, Math.min(SCENARIOS.length - 1, index));
    var sc = cur();
    var token = ++state.token;
    state.e = -1;
    state.t = 0;
    state.mode = 'video';
    state.last = 0;
    state.sourceReady = false;
    state.autoplayPending = !!opts.autoplay && !reduced;

    el.tabs.forEach(function (tab, k) {
      var on = k === state.i;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
    });
    el.stage.setAttribute('aria-labelledby', 'demoTab' + state.i);
    el.counter.innerHTML = '<strong>' + (state.i + 1) + '</strong> / ' + SCENARIOS.length +
      ' &middot; ' + esc(sc.title);
    el.capTitle.textContent = sc.title;
    el.capText.textContent = sc.brief || '';

    var app = '';
    if (sc.steps.length && sc.steps[0].action === 'OPEN' && sc.steps[0].action_parameter) {
      app = sc.steps[0].action_parameter.app || '';
    }
    el.meta.innerHTML = '<b>' + esc(app || 'Recorded session') + '</b>' +
      sc.steps.length + ' steps &middot; ' + esc(Number(sc.video.clip || 0).toFixed(1)) + ' s recording';

    el.video.poster = sc.video.poster || '';
    el.video.setAttribute('aria-label', 'Recorded phone session: ' + sc.title);
    /* clear the previous clip while the new one resolves; the poster shows */
    el.video.removeAttribute('src');
    try { el.video.load(); } catch (e) { /* noop */ }
    state.pendingSeek = 0;

    el.logBody.innerHTML = renderLog(sc);
    state.nodes = Array.prototype.slice.call(el.logBody.children);
    el.logBody.scrollTop = 0;

    applyEntry(0);
    updatePlayBtn();
    updateBar();

    resolveVideoSource(sc).then(function (url) {
      if (state.token !== token || state.i !== index) return;
      state.sourceReady = true;
      el.video.src = url;
      try { el.video.load(); } catch (e) { /* noop */ }
      if (state.autoplayPending) {
        state.autoplayPending = false;
        play();
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* events                                                             */
  /* ------------------------------------------------------------------ */

  el.play.addEventListener('click', function () {
    if (state.playing) pause(); else play();
  });
  el.prev.addEventListener('click', function () { seekStep(-1); });
  el.next.addEventListener('click', function () { seekStep(1); });
  el.replay.addEventListener('click', replayTimeline);

  el.video.addEventListener('click', function () {
    if (state.playing) pause(); else play();
  });

  el.tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      var i = parseInt(tab.getAttribute('data-index'), 10);
      if (isNaN(i) || !SCENARIOS[i]) return;
      if (i === state.i) {
        /* already open: restart a finished scenario, never toggle playback */
        if (!state.playing && state.e === cur().entries.length - 1) replayTimeline();
        return;
      }
      loadScenario(i, { autoplay: true });
    });
  });

  el.tablist.addEventListener('keydown', function (ev) {
    var n = SCENARIOS.length;
    var focused = el.tabs.indexOf(document.activeElement);
    var i = focused === -1 ? state.i : focused;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') i = (i + 1) % n;
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') i = (i - 1 + n) % n;
    else if (ev.key === 'Home') i = 0;
    else if (ev.key === 'End') i = n - 1;
    else return;
    ev.preventDefault();
    loadScenario(i, { autoplay: true });
    el.tabs[i].focus();
  });

  el.video.addEventListener('loadedmetadata', function () {
    if (state.pendingSeek != null) {
      try { el.video.currentTime = clampToClip(state.pendingSeek); } catch (e) { /* noop */ }
      state.pendingSeek = null;
    } else if (!state.playing) {
      try { el.video.currentTime = clampToClip(state.t); } catch (e) { /* noop */ }
    }
    updateBar();
  });

  el.video.addEventListener('error', function () {
    if (!el.video.getAttribute('src')) return;
    pause();
    el.status.innerHTML = '<span class="v-high">Recording failed to load</span>';
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pause();
  });

  loadScenario(state.i, { autoplay: false });

  /* start on first sight of the section, so nothing plays off-screen */
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting || state.started) return;
        state.started = true;
        io.disconnect();
        if (!reduced) play();
      });
    }, { threshold: 0.3 });
    io.observe(root);
  } else {
    state.started = true;
    if (!reduced) play();
  }
})();
