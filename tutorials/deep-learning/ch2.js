/* ============================================================
   Deep Learning · Chapter 2: interactive figures
   Same house style as ch1.js: plain ES5-ish, no dependencies,
   inline SVG, and every colour written as a CSS custom property
   through a style attribute so the theme toggle needs no redraw.
   ============================================================ */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';

  /* ---------- tiny DOM helpers ---------- */
  function E(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function TX(parent, x, y, str, o) {
    o = o || {};
    var n = E('text', {
      x: x, y: y,
      'font-size': o.size || 12,
      'text-anchor': o.anchor || 'start',
      'font-weight': o.weight || 400,
      'dominant-baseline': o.base || 'auto'
    }, parent);
    if (o.cls) n.setAttribute('class', o.cls);
    if (o.style) n.setAttribute('style', o.style);
    n.textContent = str;
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function $(id) { return document.getElementById(id); }
  function fx(v, n) { return (Math.abs(v) < 5e-9 ? 0 : v).toFixed(n == null ? 2 : n); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sgnstr(v, dp) { return (v < 0 ? ' − ' : ' + ') + fx(Math.abs(v), dp); }
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches;

  /* ---------- maths ---------- */
  function sigmoid(z) { return 1 / (1 + Math.exp(-z)); }
  function relu(z) { return z > 0 ? z : 0; }

  /* Deterministic PRNG (mulberry32). Reloading a figure must give the same
     starting weights, and "new random start" just advances the seed. */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* On a phone the stage overflows its scroller; a touch there must scroll it, not drag
     the figure. Mouse and pen always drag. */
  function dragAllowed(svg, ev) {
    if (ev.pointerType !== 'touch') return true;
    var box = svg.parentNode;
    return !(box && box.scrollWidth > box.clientWidth + 4);
  }
  /* pointer position in the svg's own viewBox units */
  function local(svg, ev) {
    var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    return [((ev.clientX - r.left) / r.width) * vb.width,
            ((ev.clientY - r.top) / r.height) * vb.height];
  }
  function onDrag(svg, move, guard) {
    var live = false;
    svg.addEventListener('pointerdown', function (ev) {
      if (!dragAllowed(svg, ev) || (guard && !guard())) return;
      live = true;
      try { svg.setPointerCapture(ev.pointerId); } catch (e) {}
      move(ev); ev.preventDefault();
    });
    svg.addEventListener('pointermove', function (ev) { if (live) move(ev); });
    svg.addEventListener('pointerup', function (ev) {
      live = false;
      try { svg.releasePointerCapture(ev.pointerId); } catch (e) {}
    });
    svg.addEventListener('pointercancel', function () { live = false; });
  }

  /* ---------- controls (same factories as ch1) ---------- */
  function slider(host, cfg) {
    var wrap = document.createElement('div');
    wrap.className = 'lb-ctrl' + (cfg.cls ? ' ' + cfg.cls : '');
    var lab = document.createElement('label');
    var name = document.createElement('span');
    name.innerHTML = cfg.label;
    var val = document.createElement('b');
    lab.appendChild(name); lab.appendChild(val);
    var inp = document.createElement('input');
    inp.type = 'range';
    inp.min = cfg.min; inp.max = cfg.max; inp.step = cfg.step; inp.value = cfg.value;
    inp.setAttribute('aria-label', cfg.aria || name.textContent);
    wrap.appendChild(lab); wrap.appendChild(inp);
    host.appendChild(wrap);
    function show() { val.textContent = cfg.fmt ? cfg.fmt(api.get()) : inp.value; }
    var api = {
      el: inp,
      get: function () { return parseFloat(inp.value); },
      set: function (v, quiet) {
        inp.value = clamp(v, parseFloat(cfg.min), parseFloat(cfg.max));
        show();
        if (!quiet && cfg.on) cfg.on(api.get());
      }
    };
    inp.addEventListener('input', function () { show(); if (cfg.on) cfg.on(api.get()); });
    show();
    return api;
  }

  function seg(host, items, initial, on) {
    var box = document.createElement('div');
    box.className = 'lb-seg';
    box.setAttribute('role', 'group');
    var btns = items.map(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = it.label;
      b.addEventListener('click', function () { pick(it.id); on(it.id); });
      box.appendChild(b);
      return { id: it.id, el: b };
    });
    function pick(id) {
      btns.forEach(function (b) {
        var on_ = b.id === id;
        b.el.classList.toggle('on', on_);
        b.el.setAttribute('aria-pressed', on_ ? 'true' : 'false');
      });
    }
    pick(initial);
    host.appendChild(box);
    return { pick: pick, el: box };
  }

  function button(host, label, ghost, on) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'lb-btn' + (ghost ? ' ghost' : '');
    b.textContent = label;
    b.addEventListener('click', on);
    host.appendChild(b);
    return b;
  }

  function pill(host, cls) {
    var p = document.createElement('div');
    p.className = 'lb-pill' + (cls ? ' ' + cls : '');
    host.appendChild(p);
    return p;
  }

  /* ============================================================
     A panel: one set of axes inside a stage, with its own data range.
     Chapter 2 needs several panels side by side in one SVG (input space
     next to the space the network has bent), so unlike ch1's plotFrame
     this takes an explicit screen box and an explicit data window.
     ============================================================ */
  var CLIP = 0;
  function panel(svg, o) {
    var L = o.left, R = o.right, T = o.top, B = o.bottom;
    var x0 = o.x0, x1 = o.x1, y0 = o.y0, y1 = o.y1;
    var id = 'c2clip' + (++CLIP);
    var g = {
      L: L, R: R, T: T, B: B, x0: x0, x1: x1, y0: y0, y1: y1,
      sx: function (v) { return L + ((v - x0) / (x1 - x0)) * (R - L); },
      sy: function (v) { return B - ((v - y0) / (y1 - y0)) * (B - T); },
      ix: function (px) { return x0 + ((px - L) / (R - L)) * (x1 - x0); },
      iy: function (py) { return y0 + ((B - py) / (B - T)) * (y1 - y0); },
      inside: function (px, py) { return px >= L - 1 && px <= R + 1 && py >= T - 1 && py <= B + 1; }
    };
    var defs = E('defs', null, svg);
    var cp = E('clipPath', { id: id }, defs);
    E('rect', { x: L, y: T, width: R - L, height: B - T }, cp);
    g.clip = 'url(#' + id + ')';

    E('rect', { x: L, y: T, width: R - L, height: B - T, rx: 6,
      style: 'fill:var(--surface)' }, svg);

    // grid lines and tick labels are independent: a panel that carries its own
    // warped grid still wants numbers down the side
    var gr = E('g', null, svg), v;
    var xs = o.xstep || 2, ys = o.ystep || 2;
    for (v = Math.ceil(x0 / xs) * xs; v <= x1 + 1e-9; v += xs) {
      if (o.grid !== false) E('line', { x1: g.sx(v), y1: T, x2: g.sx(v), y2: B, class: 'grid' }, gr);
      if (o.ticks !== false) {
        TX(svg, g.sx(v), B + 16, fx(v, o.xdp == null ? 0 : o.xdp),
          { size: 9.5, anchor: 'middle', cls: 'mono' });
      }
    }
    for (v = Math.ceil(y0 / ys) * ys; v <= y1 + 1e-9; v += ys) {
      if (o.grid !== false) E('line', { x1: L, y1: g.sy(v), x2: R, y2: g.sy(v), class: 'grid' }, gr);
      if (o.ticks !== false) {
        TX(svg, L - 7, g.sy(v) + 3.5, fx(v, o.ydp == null ? 0 : o.ydp),
          { size: 9.5, anchor: 'end', cls: 'mono' });
      }
    }
    E('rect', { x: L, y: T, width: R - L, height: B - T, rx: 6, fill: 'none',
      style: 'stroke:var(--hair)', 'stroke-width': 1 }, svg);

    if (o.xlabel) {
      TX(svg, (L + R) / 2, B + (o.ticks === false ? 20 : 35), o.xlabel,
        { size: 11, anchor: 'middle', weight: 600, cls: 'ink' });
    }
    if (o.ylabel) {
      var yx = o.ylx == null ? L - 34 : o.ylx;
      var yl = TX(svg, yx, (T + B) / 2, o.ylabel,
        { size: 11, anchor: 'middle', weight: 600, cls: 'ink' });
      yl.setAttribute('transform', 'rotate(-90 ' + yx + ' ' + ((T + B) / 2) + ')');
    }
    if (o.title) {
      TX(svg, L, T - 11, o.title, { size: 11.5, weight: 680, cls: 'ink' });
    }
    if (o.sub) {
      TX(svg, R, T - 11, o.sub, { size: 10, anchor: 'end', cls: 'mono' });
    }
    return g;
  }

  /* ---------- straight-line helpers (data coords, arbitrary window) ---------- */
  /* the half-plane w1*x + w2*y + b > 0, clipped to the panel, as a polygon */
  function halfPlane(w1, w2, b, g, flip) {
    var n2 = w1 * w1 + w2 * w2;
    if (n2 < 1e-12) return null;
    var n = Math.sqrt(n2);
    var ux = (flip ? -w1 : w1) / n, uy = (flip ? -w2 : w2) / n;
    var ax = -w2 / n, ay = w1 / n;
    var px = (-b * w1) / n2, py = (-b * w2) / n2;
    var S = Math.abs(g.x1 - g.x0) * 12 + Math.abs(g.y1 - g.y0) * 12 + 60;
    return [[px + ax * S, py + ay * S],
            [px - ax * S, py - ay * S],
            [px - ax * S + ux * S, py - ay * S + uy * S],
            [px + ax * S + ux * S, py + ay * S + uy * S]]
      .map(function (p) { return g.sx(p[0]) + ',' + g.sy(p[1]); }).join(' ');
  }

  /* the line w1*x + w2*y + b = 0, clipped to the panel's window */
  function lineEnds(w1, w2, b, g) {
    var hits = [], i, j;
    if (Math.abs(w2) > 1e-9) {
      [g.x0, g.x1].forEach(function (x) {
        var y = -(w1 * x + b) / w2;
        if (y >= Math.min(g.y0, g.y1) - 1e-6 && y <= Math.max(g.y0, g.y1) + 1e-6) hits.push([x, y]);
      });
    }
    if (Math.abs(w1) > 1e-9) {
      [g.y0, g.y1].forEach(function (y) {
        var x = -(w2 * y + b) / w1;
        if (x >= Math.min(g.x0, g.x1) - 1e-6 && x <= Math.max(g.x0, g.x1) + 1e-6) hits.push([x, y]);
      });
    }
    if (hits.length < 2) return null;
    var best = null, bd = -1;
    for (i = 0; i < hits.length; i++) for (j = i + 1; j < hits.length; j++) {
      var d = Math.hypot(hits[i][0] - hits[j][0], hits[i][1] - hits[j][1]);
      if (d > bd) { bd = d; best = [hits[i], hits[j]]; }
    }
    return bd < 1e-9 ? null : best;
  }

  function drawLine(layer, w1, w2, b, g, col, width) {
    var e = lineEnds(w1, w2, b, g);
    if (!e) return;
    E('line', { x1: g.sx(e[0][0]), y1: g.sy(e[0][1]), x2: g.sx(e[1][0]), y2: g.sy(e[1][1]),
      style: 'stroke:' + (col || 'var(--ink)'), 'stroke-width': width || 2.4,
      'stroke-linecap': 'round' }, layer);
  }

  /* ---------- markers: cat = green circle, dog = orange triangle ---------- */
  function mark(layer, x, y, isCat, o) {
    o = o || {};
    var r = o.r || 5.4;
    var col = o.col || (isCat ? 'var(--lb-c1)' : 'var(--lb-c3)');
    var st = 'fill:' + col + ';stroke:var(--surface)' + (o.op ? ';opacity:' + o.op : '');
    if (isCat) {
      return E('circle', { cx: x, cy: y, r: r, style: st, 'stroke-width': o.sw || 1.4 }, layer);
    }
    var h = r * 1.15, w = r * 1.09;
    return E('path', { d: 'M' + x + ',' + (y - h) + 'L' + (x + w) + ',' + (y + r * 0.85) +
      'L' + (x - w) + ',' + (y + r * 0.85) + 'Z', style: st, 'stroke-width': o.sw || 1.4 }, layer);
  }

  function drawPoints(layer, pts, g, predict) {
    clear(layer);
    var wrong = 0;
    pts.forEach(function (p) {
      var x = g.sx(p[0]), y = g.sy(p[1]), isCat = p[2] === 1;
      if (predict) {
        var got = predict(p[0], p[1]);
        if (got !== p[2]) {
          wrong++;
          E('circle', { cx: x, cy: y, r: 10.5, fill: 'none', 'stroke-width': 1.6,
            'stroke-dasharray': '3 3', style: 'stroke:var(--ink);opacity:.6' }, layer);
        }
      }
      mark(layer, x, y, isCat);
    });
    return wrong;
  }

  /* ============================================================
     Marching squares. Used twice: to draw the p = 0.5 boundary the
     network has learnt, and to draw contour rings on a loss surface.
     f is a flat (ny+1) x (nx+1) array of samples on a regular grid.
     Returns screen-space line segments.
     ============================================================ */
  function contour(f, nx, ny, level, tox, toy) {
    var segs = [], i, j;
    function at(ix, iy) { return f[iy * (nx + 1) + ix]; }
    for (j = 0; j < ny; j++) {
      for (i = 0; i < nx; i++) {
        var a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
        var code = (a > level ? 1 : 0) | (b > level ? 2 : 0) | (c > level ? 4 : 0) | (d > level ? 8 : 0);
        if (code === 0 || code === 15) continue;
        // crossing points on the four edges, linearly interpolated
        function ip(p, q, ix1, iy1, ix2, iy2) {
          var t = (level - p) / (q - p);
          return [tox(ix1 + (ix2 - ix1) * t), toy(iy1 + (iy2 - iy1) * t)];
        }
        var top = null, right = null, bot = null, left = null;
        if ((code & 1) !== (code & 2) >> 1) top = ip(a, b, i, j, i + 1, j);
        if ((code & 2) >> 1 !== (code & 4) >> 2) right = ip(b, c, i + 1, j, i + 1, j + 1);
        if ((code & 8) >> 3 !== (code & 4) >> 2) bot = ip(d, c, i, j + 1, i + 1, j + 1);
        if ((code & 1) !== (code & 8) >> 3) left = ip(a, d, i, j, i, j + 1);
        var have = [top, right, bot, left].filter(Boolean);
        if (have.length === 2) segs.push([have[0], have[1]]);
        else if (have.length === 4) { segs.push([top, left]); segs.push([right, bot]); }
      }
    }
    return segs;
  }

  function drawSegs(layer, segs, style, width, dash) {
    var d = segs.map(function (s) {
      return 'M' + s[0][0].toFixed(1) + ',' + s[0][1].toFixed(1) +
             'L' + s[1][0].toFixed(1) + ',' + s[1][1].toFixed(1);
    }).join('');
    if (!d) return null;
    var a = { d: d, fill: 'none', style: style, 'stroke-width': width, 'stroke-linecap': 'round' };
    if (dash) a['stroke-dasharray'] = dash;
    return E('path', a, layer);
  }

  /* ============================================================
     THE DATA
     ------------------------------------------------------------
     RING · 60 animals, [size, loudness, 1 = cat].
     Cats sit in a middling blob; dogs ring them at the extremes.
     Made up, and shaped on purpose: it is the smallest problem a
     straight line cannot do. Best possible straight line = 41/60.
     ============================================================ */
  var RING = [[5.4,5,1],[6.2,4.8,1],[4.1,4.9,1],[3.8,4.6,1],[5,5.6,1],[5.1,3.9,1],[5.3,5.9,1],[4.7,6.1,1],[5,6.4,1],[6.3,5.6,1],[4.4,3.7,1],[4,4,1],[5.1,4.7,1],[4.8,5.1,1],[4.3,5.7,1],[3.6,5.3,1],[5.7,4.6,1],[5.8,5.7,1],[6,6.1,1],[5.8,4,1],[4.1,6.1,1],[3.8,5.8,1],[4.7,4.5,1],[4.8,3.5,1],[6.2,4.3,1],[5.4,4.3,1],[6,5.3,1],[5.5,6.3,1],[9,5.1,0],[8.7,6,0],[8.6,6.8,0],[7.7,7.1,0],[7.5,8,0],[7.2,8.6,0],[6.4,8.6,0],[5.3,8.4,0],[4.4,9.1,0],[4,8.2,0],[3.4,8.5,0],[2.8,7.9,0],[2.4,7.2,0],[1.8,6.9,0],[1,6.1,0],[1.1,5.3,0],[1.4,4.7,0],[1.5,4.2,0],[1.6,3.1,0],[2.5,2.7,0],[2.5,2,0],[3.6,1.9,0],[4,1,0],[4.6,0.9,0],[5.5,1.3,0],[5.8,1.6,0],[6.8,2.1,0],[7.5,1.8,0],[7.9,2.7,0],[8.5,3.1,0],[8.8,4,0],[8.4,4.6,0]];
  var BEST_LINE = { deg: 14, off: 4.7, acc: 68.3 };   // brute-forced over every angle and offset

  /* the same shape with one measurement instead of two: cat in the middle,
     dog at both ends. Best possible single threshold = 16/22 = 72.7%. */
  var LINE1D = [[3.9,1],[4.3,1],[4.6,1],[5.0,1],[5.2,1],[5.5,1],[5.8,1],[6.1,1],[4.1,1],[5.35,1],
    [0.6,0],[1.1,0],[1.6,0],[2.2,0],[2.7,0],[3.1,0],[7.0,0],[7.5,0],[8.0,0],[8.5,0],[9.0,0],[9.4,0]];

  /* 18 animals weighed in kg, 1 = dog. Two knobs only, so its whole loss
     surface can be drawn. Minimum loss 0.349 at w = 3.18, b = -0.02. */
  var KG = [[2.4,0],[3.1,0],[3.6,0],[4.2,0],[4.9,0],[5.5,0],[6.4,0],[7.8,0],[8.9,0],
    [5.1,1],[6.2,1],[9.5,1],[11.5,1],[14,1],[18,1],[23,1],[29,1],[36,1]];
  var KG_MU = 8, KG_SD = 6;      // the neuron sees (kg - 8) / 6

  /* ============================================================
     FIGURE 1: your data is a cloud of points, and a line can't do it
     ============================================================ */
  function figData() {
    var host = $('w-data'); if (!host) return;
    var svg = host.querySelector('svg.lb-stage');
    var scroll = host.querySelector('.lb-scroll');
    var tbl = host.querySelector('.lb-tbl');
    var ctrls = host.querySelector('.lb-ctrls');
    var btns = host.querySelector('.lb-btns');
    var pills = host.querySelector('.lb-pills');
    var keys = host.querySelector('.lb-key');

    var g = panel(svg, { left: 62, right: 722, top: 24, bottom: 356,
      x0: 0, x1: 10, y0: 0, y1: 10, xlabel: 'size  →', ylabel: 'loudness  →' });
    var shade = E('g', { 'clip-path': g.clip }, svg);
    var lineG = E('g', { 'clip-path': g.clip }, svg);
    var ptsG = E('g', null, svg);

    var pAcc = pill(pills), pWrong = pill(pills), pBest = pill(pills, 'wide');
    var S = {};

    /* the table view: the same 60 animals as rows of numbers */
    (function () {
      var rows = ['<tr><th>#</th><th>size</th><th>loudness</th><th>animal</th></tr>'];
      RING.forEach(function (p, i) {
        rows.push('<tr><td>' + (i + 1) + '</td><td>' + fx(p[0], 1) + '</td><td>' + fx(p[1], 1) +
          '</td><td class="' + (p[2] ? 'c1' : 'c3') + '">' + (p[2] ? 'cat' : 'dog') + '</td></tr>');
      });
      tbl.innerHTML = '<div class="lb-tbl-in"><table>' + rows.join('') + '</table></div>' +
        '<p class="lb-tbl-note">60 rows, 3 columns. Everything the network will ever know about ' +
        'these animals is in here — and it is impossible to see the pattern.</p>';
    })();

    function draw() {
      var w1 = S.w1.get(), w2 = S.w2.get(), b = S.b.get();
      clear(shade); clear(lineG);
      var pos = halfPlane(w1, w2, b, g, false), neg = halfPlane(w1, w2, b, g, true);
      if (pos) E('polygon', { points: pos, style: 'fill:var(--lb-c1);opacity:.12' }, shade);
      if (neg) E('polygon', { points: neg, style: 'fill:var(--lb-c3);opacity:.12' }, shade);
      drawLine(lineG, w1, w2, b, g);

      var wrong = drawPoints(ptsG, RING, g, function (x, y) {
        return w1 * x + w2 * y + b > 0 ? 1 : 0;
      });
      var acc = Math.round(((RING.length - wrong) / RING.length) * 1000) / 10;
      pAcc.className = 'lb-pill ' + (acc >= 90 ? 'good' : acc >= 75 ? '' : 'warn');
      pAcc.innerHTML = 'correct <b>' + acc.toFixed(1) + '%</b>';
      pWrong.innerHTML = 'got wrong <b>' + wrong + '</b> of ' + RING.length;
      pBest.className = 'lb-pill wide' + (acc >= BEST_LINE.acc - 0.05 ? ' good' : '');
      pBest.innerHTML = 'no straight line anywhere beats <b>' + BEST_LINE.acc + '%</b>';
    }

    S.w1 = slider(ctrls, { label: 'weight w₁ · size', min: -2.5, max: 2.5, step: 0.01, value: 0.6,
      cls: 'is-c1', fmt: function (v) { return fx(v); }, on: draw });
    S.w2 = slider(ctrls, { label: 'weight w₂ · loudness', min: -2.5, max: 2.5, step: 0.01, value: 0.5,
      cls: 'is-c1', fmt: function (v) { return fx(v); }, on: draw });
    S.b = slider(ctrls, { label: 'bias b', min: -16, max: 16, step: 0.05, value: -4,
      fmt: function (v) { return fx(v, 1); }, on: draw });

    svg.style.cursor = 'crosshair';
    onDrag(svg, function (ev) {
      var p = local(svg, ev);
      if (!g.inside(p[0], p[1])) return;
      S.b.set(-(S.w1.get() * g.ix(p[0]) + S.w2.get() * g.iy(p[1])), true);
      draw();
    });

    button(btns, 'Show me the best line', false, function () {
      var t = (BEST_LINE.deg * Math.PI) / 180;
      S.w1.set(Math.cos(t), true); S.w2.set(Math.sin(t), true); S.b.set(-BEST_LINE.off, true);
      draw();
    });
    button(btns, 'Start over', true, function () {
      S.w1.set(0.6, true); S.w2.set(0.5, true); S.b.set(-4, true); draw();
    });

    var view = seg(btns, [{ id: 'plot', label: 'As points' }, { id: 'tbl', label: 'As numbers' }],
      'plot', function (id) {
        var isPlot = id === 'plot';
        scroll.hidden = !isPlot; tbl.hidden = isPlot;
        keys.hidden = !isPlot; ctrls.hidden = !isPlot; pills.hidden = !isPlot;
        var tip = scroll.nextSibling;
        if (tip && tip.className === 'lb-swipe') tip.hidden = !isPlot;
      });
    view.el.style.marginLeft = 'auto';   // park the view switch on the right

    tbl.hidden = true;
    draw();
  }

  /* ============================================================
     FIGURE 2: what one layer does to the whole space
     Left: the input space, with a grid drawn on it. Right: where that
     same grid lands after h = f(Wx + b). The grid is the point of the
     figure — it shows what happened to the space between the points.
     ============================================================ */

  /* Draws a grid of the input space through an arbitrary map, by sampling
     each grid line and joining the images with a polyline. */
  function warpGrid(layer, map, g, o) {
    var n = o.n || 9, m = o.samples || 26, i, k, pts, x, y, t;
    var colA = o.colA || 'var(--lb-c2)', colB = o.colB || 'var(--lb-c1)';
    var x0 = o.x0, x1 = o.x1, y0 = o.y0, y1 = o.y1;
    for (i = 0; i < n; i++) {
      // lines of constant x
      t = x0 + ((x1 - x0) * i) / (n - 1);
      pts = [];
      for (k = 0; k < m; k++) {
        y = y0 + ((y1 - y0) * k) / (m - 1);
        var q = map(t, y);
        pts.push(g.sx(q[0]).toFixed(1) + ',' + g.sy(q[1]).toFixed(1));
      }
      E('polyline', { points: pts.join(' '), fill: 'none',
        style: 'stroke:' + colA + ';opacity:' + (o.op || 0.42), 'stroke-width': o.w || 1.3 }, layer);
      // lines of constant y
      t = y0 + ((y1 - y0) * i) / (n - 1);
      pts = [];
      for (k = 0; k < m; k++) {
        x = x0 + ((x1 - x0) * k) / (m - 1);
        var r = map(x, t);
        pts.push(g.sx(r[0]).toFixed(1) + ',' + g.sy(r[1]).toFixed(1));
      }
      E('polyline', { points: pts.join(' '), fill: 'none',
        style: 'stroke:' + colB + ';opacity:' + (o.op || 0.42), 'stroke-width': o.w || 1.3 }, layer);
    }
  }

  /* A window big enough to hold everything the map produced, quantised so it
     only changes in visible jumps instead of jittering under every slider move. */
  function fitWindow(map, o) {
    var lo = [1e9, 1e9], hi = [-1e9, -1e9], i, k;
    for (i = 0; i <= 12; i++) for (k = 0; k <= 12; k++) {
      var q = map(o.x0 + ((o.x1 - o.x0) * i) / 12, o.y0 + ((o.y1 - o.y0) * k) / 12);
      for (var d = 0; d < 2; d++) {
        if (q[d] < lo[d]) lo[d] = q[d];
        if (q[d] > hi[d]) hi[d] = q[d];
      }
    }
    var out = [];
    for (i = 0; i < 2; i++) {
      var pad = Math.max((hi[i] - lo[i]) * 0.12, 0.25);
      var a = lo[i] - pad, b = hi[i] + pad;
      var step = o.quant || 1;
      a = Math.floor(a / step) * step; b = Math.ceil(b / step) * step;
      if (b - a < step * 2) b = a + step * 2;
      out.push([a, b]);
    }
    return out;
  }

  var ACTS = {
    none:  { label: 'None', f: function (z) { return z; },   d: function () { return 1; } },
    tanh:  { label: 'Tanh', f: Math.tanh,                    d: function (h) { return 1 - h * h; } },
    relu:  { label: 'ReLU', f: relu,                         d: function (h) { return h > 0 ? 1 : 0; } }
  };

  function figWarp() {
    var host = $('w-warp'); if (!host) return;
    var svg = host.querySelector('svg.lb-stage');
    var ctrls = host.querySelector('.lb-ctrls');
    var btns = host.querySelector('.lb-btns');
    var pills = host.querySelector('.lb-pills');

    var A = panel(svg, { left: 54, right: 330, top: 34, bottom: 324,
      x0: 0, x1: 10, y0: 0, y1: 10, xstep: 2, ystep: 2, grid: false,
      xlabel: 'size', ylabel: 'loudness', title: 'the space you start with' });
    // the left panel never changes: the same grid, unbent, with the animals on it
    (function () {
      var g0 = E('g', { 'clip-path': A.clip }, svg);
      warpGrid(g0, function (x, y) { return [x, y]; }, A,
        { x0: 0, x1: 10, y0: 0, y1: 10, n: 9, samples: 2 });
      RING.forEach(function (p) {
        mark(g0, A.sx(p[0]), A.sy(p[1]), p[2] === 1, { r: 4.6, sw: 1.1 });
      });
    })();

    // the right-hand panel is redrawn from scratch whenever its window changes
    var rightBox = { left: 470, right: 746, top: 34, bottom: 324 };
    var rightG = E('g', null, svg);
    var out = E('g', null, svg);

    // the arrow between the panels
    TX(svg, 383, 160, 'a layer', { size: 11, anchor: 'middle', weight: 680, cls: 'ink' });
    E('path', { d: 'M344,178 L412,178', fill: 'none', style: 'stroke:var(--accent)',
      'stroke-width': 2, 'stroke-linecap': 'round' }, svg);
    E('path', { d: 'M404,171 L413,178 L404,185', fill: 'none', style: 'stroke:var(--accent)',
      'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    TX(svg, 383, 202, 'h = f(Wx+b)', { size: 9.5, anchor: 'middle', cls: 'mono' });

    var S = {}, act = 'none', win = null, G = null;
    var TRACK = [[6, 6.1, 1], [8.7, 6, 0]];    // two animals to follow across the map

    function map(x, y) {
      var f = ACTS[act].f;
      return [f(S.a.get() * x + S.b1.get() * y + S.p.get()),
              f(S.c.get() * x + S.d.get() * y + S.q.get())];
    }

    function draw() {
      var o = { x0: 0, x1: 10, y0: 0, y1: 10 };
      var w = fitWindow(map, { x0: 0, x1: 10, y0: 0, y1: 10, quant: act === 'tanh' ? 0.5 : 1 });
      var same = win && Math.abs(win[0][0] - w[0][0]) < 1e-9 && Math.abs(win[0][1] - w[0][1]) < 1e-9 &&
        Math.abs(win[1][0] - w[1][0]) < 1e-9 && Math.abs(win[1][1] - w[1][1]) < 1e-9;
      if (!same) {
        win = w;
        clear(rightG);
        var sub = document.createElementNS(NS, 'g');
        rightG.appendChild(sub);
        G = panel(sub, { left: rightBox.left, right: rightBox.right, top: rightBox.top,
          bottom: rightBox.bottom, x0: w[0][0], x1: w[0][1], y0: w[1][0], y1: w[1][1],
          xstep: (w[0][1] - w[0][0]) / 4, ystep: (w[1][1] - w[1][0]) / 4, xdp: 1, ydp: 1,
          grid: false, xlabel: 'h₁  (what neuron 1 says)', ylabel: 'h₂  (neuron 2)',
          ylx: rightBox.left - 38, title: 'the space the layer makes' });
      }
      clear(out);
      var gridL = E('g', { 'clip-path': G.clip }, out);
      warpGrid(gridL, map, G, { x0: 0, x1: 10, y0: 0, y1: 10, n: 9, samples: act === 'none' ? 2 : 34 });

      var ptsL = E('g', { 'clip-path': G.clip }, out);
      RING.forEach(function (p) {
        var q = map(p[0], p[1]);
        mark(ptsL, G.sx(q[0]), G.sy(q[1]), p[2] === 1, { r: 4.6, sw: 1.1 });
      });
      TRACK.forEach(function (p, i) {
        var q = map(p[0], p[1]);
        [[A, p[0], p[1]], [G, q[0], q[1]]].forEach(function (t) {
          E('circle', { cx: t[0].sx(t[1]), cy: t[0].sy(t[2]), r: 10, fill: 'none',
            'stroke-width': 2, style: 'stroke:var(--ink);opacity:.8' }, out);
          // one caption above, one below: the two can land on top of each other once bent
          TX(out, t[0].sx(t[1]), t[0].sy(t[2]) + (i ? 23 : -15), i ? 'this dog' : 'this cat',
            { size: 9.5, anchor: 'middle', weight: 640, cls: 'mono halo ink' });
        });
      });

      var straight = act === 'none';
      pStraight.className = 'lb-pill wide ' + (straight ? '' : 'good');
      pStraight.innerHTML = straight
        ? 'every grid line is still <b>straight</b>, and still parallel to its neighbours'
        : 'the grid lines have <b>bent</b> — the space itself is curved now';
      pEq.innerHTML = 'h₁ = f(' + fx(S.a.get(), 1) + '·size' + sgnstr(S.b1.get(), 1) +
        '·loud' + sgnstr(S.p.get(), 1) + ')';
    }

    // the four numbers of W, then the two biases
    S.a  = slider(ctrls, { label: 'W · row 1, size', min: -2, max: 2, step: 0.01, value: 1,
      cls: 'is-c2', fmt: function (v) { return fx(v); }, on: draw });
    S.b1 = slider(ctrls, { label: 'W · row 1, loud', min: -2, max: 2, step: 0.01, value: 0,
      cls: 'is-c2', fmt: function (v) { return fx(v); }, on: draw });
    S.p  = slider(ctrls, { label: 'bias b₁', min: -8, max: 8, step: 0.05, value: -5,
      cls: 'is-c2', fmt: function (v) { return fx(v, 1); }, on: draw });
    S.c  = slider(ctrls, { label: 'W · row 2, size', min: -2, max: 2, step: 0.01, value: 0,
      cls: 'is-c1', fmt: function (v) { return fx(v); }, on: draw });
    S.d  = slider(ctrls, { label: 'W · row 2, loud', min: -2, max: 2, step: 0.01, value: 1,
      cls: 'is-c1', fmt: function (v) { return fx(v); }, on: draw });
    S.q  = slider(ctrls, { label: 'bias b₂', min: -8, max: 8, step: 0.05, value: -5,
      cls: 'is-c1', fmt: function (v) { return fx(v, 1); }, on: draw });

    var pStraight = pill(pills, 'wide'), pEq = pill(pills, 'wide');

    seg(btns, [{ id: 'none', label: 'No bend' }, { id: 'tanh', label: 'Tanh' },
      { id: 'relu', label: 'ReLU' }], 'none', function (id) { act = id; win = null; draw(); });

    button(btns, 'Rotate it', true, function () {
      S.a.set(0.71, true); S.b1.set(-0.71, true); S.c.set(0.71, true); S.d.set(0.71, true);
      S.p.set(0, true); S.q.set(-7.1, true); draw();
    });
    button(btns, 'Squash it', true, function () {
      S.a.set(1.6, true); S.b1.set(0.9, true); S.c.set(0.25, true); S.d.set(0.3, true);
      S.p.set(-12.5, true); S.q.set(-2.75, true); draw();
    });
    button(btns, 'Start over', true, function () {
      S.a.set(1, true); S.b1.set(0, true); S.p.set(-5, true);
      S.c.set(0, true); S.d.set(1, true); S.q.set(-5, true); draw();
    });

    draw();
  }

  /* ============================================================
     FIGURE 3: run the data through both layers and watch it move.
     One space, not three. The depth slider is the state; the play
     button just animates it, so scrubbing back and forth works too.
     ============================================================ */
  function figStack() {
    var host = $('w-stack'); if (!host) return;
    var svg = host.querySelector('svg.lb-stage');
    var ctrls = host.querySelector('.lb-ctrls');
    var btns = host.querySelector('.lb-btns');
    var pills = host.querySelector('.lb-pills');
    var note = host.querySelector('.lb-note');

    // square box, and (below) a square window to go with it: this figure claims
    // squares stay squares, so the drawing must not stretch one axis
    var BOX = { L: 200, R: 580, T: 48, B: 428 };
    var act = 'none', seed = 5, W1, W2, playing = false, SG = null, S = {};

    /* ---- the model: two layers, applied to centred inputs ---- */
    function norm(x, y) { return [(x - 5) / 3.3, (y - 5) / 3.3]; }
    function thru(W, x, y) {
      var f = ACTS[act].f;
      return [f(W[0] * x + W[1] * y + W[4]), f(W[2] * x + W[3] * y + W[5])];
    }
    function at(stage, x, y) {
      var p = norm(x, y);
      if (stage === 0) return p;
      p = thru(W1, p[0], p[1]);
      return stage === 1 ? p : thru(W2, p[0], p[1]);
    }

    /* Random weights sometimes squash everything onto a curve, which teaches
       nothing and looks broken. Measure the spread of the result and reroll
       until both layers leave something with actual shape. */
    function spread(pts) {
      var n = pts.length, mx = 0, my = 0, i;
      for (i = 0; i < n; i++) { mx += pts[i][0]; my += pts[i][1]; }
      mx /= n; my /= n;
      var sxx = 0, syy = 0, sxy = 0;
      for (i = 0; i < n; i++) {
        var dx = pts[i][0] - mx, dy = pts[i][1] - my;
        sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
      }
      sxx /= n; syy /= n; sxy /= n;
      var tr = sxx + syy, dt = Math.sqrt(Math.max(0, (sxx - syy) * (sxx - syy) + 4 * sxy * sxy));
      var hi = (tr + dt) / 2, lo = (tr - dt) / 2;
      return hi < 1e-9 ? 0 : Math.sqrt(Math.max(0, lo) / hi);   // 1 = round, 0 = a line
    }
    /* ReLU can also squash most of the data into one corner, which is true to life
       but reads as a broken figure. Bucket the points and reject the worst pile-ups. */
    function crowd(pts) {
      var lo = [1e9, 1e9], hi = [-1e9, -1e9], i, d;
      for (i = 0; i < pts.length; i++) for (d = 0; d < 2; d++) {
        if (pts[i][d] < lo[d]) lo[d] = pts[i][d];
        if (pts[i][d] > hi[d]) hi[d] = pts[i][d];
      }
      var bins = {}, worst = 0;
      for (i = 0; i < pts.length; i++) {
        var bx = Math.floor(((pts[i][0] - lo[0]) / Math.max(1e-9, hi[0] - lo[0])) * 11);
        var by = Math.floor(((pts[i][1] - lo[1]) / Math.max(1e-9, hi[1] - lo[1])) * 11);
        var k = bx + ',' + by;
        bins[k] = (bins[k] || 0) + 1;
        if (bins[k] > worst) worst = bins[k];
      }
      return worst / pts.length;
    }
    function roll() {
      var r, pk = function (s) { return Math.round((r() * 2 - 1) * s * 100) / 100; };
      for (var k = 0; k < 60; k++) {
        r = rng(seed + k * 977);
        W1 = [pk(1.1), pk(1.1), pk(1.1), pk(1.1), pk(0.45), pk(0.45)];
        W2 = [pk(1.1), pk(1.1), pk(1.1), pk(1.1), pk(0.45), pk(0.45)];
        var p1 = RING.map(function (p) { return at(1, p[0], p[1]); });
        var p2 = RING.map(function (p) { return at(2, p[0], p[1]); });
        if (spread(p1) > 0.3 && spread(p2) > 0.26 && crowd(p1) < 0.3 && crowd(p2) < 0.3) {
          seed += k * 977; return;
        }
      }
    }

    /* ---- the three stages, precomputed, then interpolated between ---- */
    function fitPts(pts) {
      var lo = [1e9, 1e9], hi = [-1e9, -1e9];
      pts.forEach(function (p) {
        for (var d = 0; d < 2; d++) {
          if (p[d] < lo[d]) lo[d] = p[d];
          if (p[d] > hi[d]) hi[d] = p[d];
        }
      });
      var span = Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 1.1 + 0.08;
      return [0, 1].map(function (d) {
        var c = (lo[d] + hi[d]) / 2;
        return [c - span / 2, c + span / 2];
      });
    }
    function build() {
      var N = 9, M = act === 'none' ? 2 : 30;
      SG = [0, 1, 2].map(function (s) {
        var pts = RING.map(function (p) { return at(s, p[0], p[1]); });
        var lines = [], i, k, arr, v;
        for (i = 0; i < N; i++) {
          v = (10 * i) / (N - 1);
          arr = [];
          for (k = 0; k < M; k++) arr.push(at(s, v, (10 * k) / (M - 1)));
          lines.push({ pts: arr, c: 2 });
          arr = [];
          for (k = 0; k < M; k++) arr.push(at(s, (10 * k) / (M - 1), v));
          lines.push({ pts: arr, c: 1 });
        }
        var all = pts.slice();
        lines.forEach(function (l) { all = all.concat(l.pts); });
        return { pts: pts, lines: lines, win: fitPts(all) };
      });
    }

    /* ---- static chrome: the panel, and the stack down the left ---- */
    var defs = E('defs', null, svg);
    var cp = E('clipPath', { id: 'c2-stack' }, defs);
    E('rect', { x: BOX.L, y: BOX.T, width: BOX.R - BOX.L, height: BOX.B - BOX.T }, cp);
    E('rect', { x: BOX.L, y: BOX.T, width: BOX.R - BOX.L, height: BOX.B - BOX.T, rx: 6,
      style: 'fill:var(--surface)' }, svg);
    var artG = E('g', { 'clip-path': 'url(#c2-stack)' }, svg);
    E('rect', { x: BOX.L, y: BOX.T, width: BOX.R - BOX.L, height: BOX.B - BOX.T, rx: 6,
      fill: 'none', style: 'stroke:var(--hair)', 'stroke-width': 1 }, svg);
    var stackG = E('g', null, svg);
    var capG = E('g', null, svg);

    var STEPS = [
      { y: 118, lab: 'the animals', sub: 'as they arrive' },
      { y: 238, lab: 'layer 1', sub: 'first reshape' },
      { y: 358, lab: 'layer 2', sub: 'second reshape' }
    ];

    function drawStack(d) {
      clear(stackG);
      STEPS.forEach(function (st, i) {
        // thresholds match the caption exactly, so the box and the wording never disagree
        var live = i === 0 ? d < 0.02 : i === 1 ? d >= 0.02 && d < 1.02 : d >= 1.02;
        if (i < 2) {
          var lit = d > (i === 0 ? 0.02 : 1.02) ? 'var(--accent)' : 'var(--hair)';
          E('path', { d: 'M90,' + (st.y + 26) + 'L90,' + (STEPS[i + 1].y - 28), fill: 'none',
            style: 'stroke:' + lit, 'stroke-width': 2, 'stroke-linecap': 'round' }, stackG);
          E('path', { d: 'M84,' + (STEPS[i + 1].y - 35) + 'L90,' + (STEPS[i + 1].y - 27) +
            'L96,' + (STEPS[i + 1].y - 35), fill: 'none', style: 'stroke:' + lit,
            'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, stackG);
        }
        E('rect', { x: 20, y: st.y - 25, width: 140, height: 50, rx: 11,
          style: 'fill:' + (live ? 'var(--accent-soft)' : 'var(--paper)') + ';stroke:' +
            (live ? 'var(--accent)' : 'var(--hair)'), 'stroke-width': live ? 2 : 1.2 }, stackG);
        TX(stackG, 90, st.y - 2, st.lab, { size: 11.5, anchor: 'middle', weight: 680,
          cls: live ? 'ink' : '' });
        TX(stackG, 90, st.y + 14, st.sub, { size: 9.5, anchor: 'middle', cls: 'mono' });
      });
    }

    function render(d) {
      var i0 = d < 1 ? 0 : 1, t = clamp(d - i0, 0, 1);
      var e = t * t * (3 - 2 * t);
      var A = SG[i0], B = SG[i0 + 1];
      function mix(a, b) { return a + (b - a) * e; }
      var wx0 = mix(A.win[0][0], B.win[0][0]), wx1 = mix(A.win[0][1], B.win[0][1]);
      var wy0 = mix(A.win[1][0], B.win[1][0]), wy1 = mix(A.win[1][1], B.win[1][1]);
      function sx(v) { return BOX.L + ((v - wx0) / (wx1 - wx0)) * (BOX.R - BOX.L); }
      function sy(v) { return BOX.B - ((v - wy0) / (wy1 - wy0)) * (BOX.B - BOX.T); }

      clear(artG);
      A.lines.forEach(function (ln, idx) {
        var b = B.lines[idx], s = [];
        for (var k = 0; k < ln.pts.length; k++) {
          s.push(sx(mix(ln.pts[k][0], b.pts[k][0])).toFixed(1) + ',' +
                 sy(mix(ln.pts[k][1], b.pts[k][1])).toFixed(1));
        }
        E('polyline', { points: s.join(' '), fill: 'none',
          style: 'stroke:var(--lb-c' + ln.c + ');opacity:.4', 'stroke-width': 1.3 }, artG);
      });
      A.pts.forEach(function (p, k) {
        var q = B.pts[k];
        mark(artG, sx(mix(p[0], q[0])), sy(mix(p[1], q[1])), RING[k][2] === 1, { r: 4.3, sw: 1 });
      });

      drawStack(d);
      clear(capG);
      var cap = d < 0.02 ? 'the space you start with'
        : d < 0.98 ? 'moving through layer 1'
        : d < 1.02 ? 'after layer 1'
        : d < 1.98 ? 'moving through layer 2' : 'after layer 2';
      TX(capG, BOX.L, BOX.T - 14, cap, { size: 12, weight: 680, cls: 'ink' });
      TX(capG, BOX.R, BOX.T - 14, act === 'none' ? 'no bend between the layers'
        : ACTS[act].label + ' between the layers',
        { size: 9.5, anchor: 'end', cls: 'mono' });

      if (act === 'none') {
        var a = W2[0] * W1[0] + W2[1] * W1[2], b2 = W2[0] * W1[1] + W2[1] * W1[3];
        var c = W2[2] * W1[0] + W2[3] * W1[2], dd = W2[2] * W1[1] + W2[3] * W1[3];
        pNote.className = 'lb-pill wide warn';
        pNote.innerHTML = 'still a plain grid: <b>every line straight, every cell identical</b>';
        pEq.innerHTML = 'both layers = one matrix <b>[' + fx(a) + ' ' + fx(b2) + ' ; ' +
          fx(c) + ' ' + fx(dd) + ']</b>';
      } else {
        pNote.className = 'lb-pill wide good';
        pNote.innerHTML = 'layer 2 is bending a space that is <b>already bent</b>';
        pEq.innerHTML = 'no single matrix can do this';
      }
      var ph = d < 0.02 ? 0 : d < 0.98 ? 1 : d < 1.02 ? 2 : d < 1.98 ? 3 : 4;
      note.innerHTML = (act === 'none' ? [
        '<b>Where we start.</b> The cats in the middle, the dogs around them, and a grid drawn on the space so you can see what happens to the gaps as well as the animals.',
        '<b>Watch the grid, not the dots.</b> The whole space is turning and stretching as one piece.',
        '<b>Layer 1 done.</b> The picture is tilted and stretched, but every line is still straight and every cell is identical to its neighbours. The cats are exactly as surrounded as they were.',
        '<b>Layer 2 does the same kind of thing again.</b> Another turn, another stretch.',
        '<b>Two layers, and it is still a plain grid.</b> One matrix could have taken the data here in a single step, and the pill above tells you which one. The second layer cost you weights and bought you nothing.'
      ] : [
        '<b>Where we start.</b> Same data, but this time there is an activation function between the two layers.',
        '<b>Watch the grid.</b> The bend curves it, so the cells stop matching each other.',
        '<b>Layer 1 done.</b> The space is genuinely curved now. Straight lines have become bent ones.',
        '<b>Layer 2 goes to work on a space that is already curved.</b> Its bending compounds with layer 1’s.',
        '<b>Two layers, and the grid curves in several directions at once.</b> Try to picture a single rotate-and-stretch that lands here. There isn’t one, and that is what depth buys.'
      ])[ph];
    }

    var pNote = pill(pills, 'wide'), pEq = pill(pills, 'wide');

    S.d = slider(ctrls, { label: 'how deep', min: 0, max: 2, step: 0.01, value: 0,
      fmt: function (v) { return v < 0.5 ? 'the data' : v < 1.5 ? 'layer 1' : 'layer 2'; },
      on: function (v) { if (!playing) render(v); } });

    function play() {
      if (playing) return;
      playing = true; playBtn.disabled = true;
      if (REDUCED) {
        S.d.set(2, true); render(2);
        playing = false; playBtn.disabled = false;
        return;
      }
      var t0 = null, LEG = 1500, HOLD = 550;
      (function frame(now) {
        if (t0 === null) t0 = now;
        var ms = now - t0, d;
        if (ms < LEG) d = ms / LEG;
        else if (ms < LEG + HOLD) d = 1;
        else if (ms < LEG * 2 + HOLD) d = 1 + (ms - LEG - HOLD) / LEG;
        else d = 2;
        S.d.set(d, true); render(d);
        if (d >= 2) { playing = false; playBtn.disabled = false; return; }
        requestAnimationFrame(frame);
      })(performance.now());
    }

    var playBtn = button(btns, 'Run the data through', false, function () {
      S.d.set(0, true); render(0);
      setTimeout(play, 120);
    });
    button(btns, 'New random weights', true, function () {
      if (playing) return;
      seed += 31; roll(); build(); S.d.set(0, true); render(0);
    });
    /* Only two choices here on purpose. Two random ReLU layers really do flatten most
       of the plane onto the axes, which is honest but says nothing about creases, and
       ReLU gets its own figure next. */
    seg(btns, [{ id: 'none', label: 'No bend' }, { id: 'tanh', label: 'A bend (tanh)' }],
      'none', function (id) {
        if (playing) return;
        act = id; roll(); build(); render(S.d.get());
      });

    roll(); build(); render(0);
  }

  /* ============================================================
     FIGURE 4: the fold. One measurement, an impossible question, and
     a bend that makes it possible. This is the chapter in one figure.
        h_A = ReLU(size − a)   "how far above the top edge"
        h_B = ReLU(b − size)   "how far below the bottom edge"
     ============================================================ */
  function figFold() {
    var host = $('w-fold'); if (!host) return;
    var svg = host.querySelector('svg.lb-stage');
    var ctrls = host.querySelector('.lb-ctrls');
    var btns = host.querySelector('.lb-btns');
    var pills = host.querySelector('.lb-pills');

    var AX = { L: 78, R: 706, y: 96 };
    function ax(v) { return AX.L + (v / 10) * (AX.R - AX.L); }
    function axi(px) { return ((px - AX.L) / (AX.R - AX.L)) * 10; }

    var act = 'relu', probe = 7.5, S = {}, win = null, G = null;

    function hid(x) {
      var f = act === 'relu' ? relu : function (z) { return z; };
      return [f(x - S.a.get()), f(S.b.get() - x)];
    }
    function says(x) {          // 1 = cat
      var h = hid(x), t = (S.ang.get() * Math.PI) / 180;
      return Math.cos(t) * h[0] + Math.sin(t) * h[1] > S.off.get() ? 0 : 1;
    }

    /* ---- the number line, drawn once, its live parts cleared each draw ---- */
    TX(svg, AX.L - 8, 34, 'the one measurement you get', { size: 11.5, weight: 680, cls: 'ink' });
    // sits under the axis, clear of the two edge captions above it
    TX(svg, AX.R, AX.y + 44, 'cat in the middle · dog at both ends',
      { size: 10, anchor: 'end', cls: 'mono' });
    var lineBg = E('g', null, svg);
    var lineLive = E('g', null, svg);
    for (var v = 0; v <= 10; v += 1) {
      E('line', { x1: ax(v), y1: AX.y - 6, x2: ax(v), y2: AX.y + 6,
        style: 'stroke:var(--hair)', 'stroke-width': 1 }, lineBg);
      if (v % 2 === 0) TX(lineBg, ax(v), AX.y + 24, String(v), { size: 9.5, anchor: 'middle', cls: 'mono' });
    }
    E('line', { x1: AX.L, y1: AX.y, x2: AX.R, y2: AX.y, style: 'stroke:var(--hair)',
      'stroke-width': 1.5 }, lineBg);
    TX(svg, (AX.L + AX.R) / 2, AX.y + 44, 'size  →', { size: 11, anchor: 'middle', weight: 600, cls: 'ink' });

    // the arrow down into the layer, with its caption beside it so nothing collides
    E('path', { d: 'M330,158 L330,198', fill: 'none', style: 'stroke:var(--accent)',
      'stroke-width': 2, 'stroke-linecap': 'round' }, svg);
    E('path', { d: 'M323,190 L330,199 L337,190', fill: 'none', style: 'stroke:var(--accent)',
      'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    TX(svg, 344, 182, 'the layer folds it', { size: 11, weight: 680, cls: 'ink' });

    var rightG = E('g', null, svg);
    var live = E('g', null, svg);

    function draw() {
      var a = S.a.get(), b = S.b.get(), t = (S.ang.get() * Math.PI) / 180;
      clear(lineLive); clear(live);

      /* --- top: the band the two edges cut out of the number line --- */
      var lo = Math.min(a, b), hi = Math.max(a, b);
      E('rect', { x: ax(lo), y: AX.y - 30, width: Math.max(0, ax(hi) - ax(lo)), height: 60,
        style: 'fill:var(--lb-c1);opacity:.10' }, lineLive);
      [[b, 'var(--lb-c1)', 'B fires below here'], [a, 'var(--lb-c2)', 'A fires above here']]
        .forEach(function (e, i) {
          E('line', { x1: ax(e[0]), y1: AX.y - 34, x2: ax(e[0]), y2: AX.y + 34,
            style: 'stroke:' + e[1], 'stroke-width': 2.2, 'stroke-linecap': 'round' }, lineLive);
          // stagger the two captions vertically, or they collide when the edges close in
          TX(lineLive, ax(e[0]), AX.y - (i ? 58 : 42), e[2],
            { size: 9.5, anchor: 'middle', weight: 640, cls: 'mono halo', style: 'fill:' + e[1] });
        });

      LINE1D.forEach(function (p) {
        var got = says(p[0]);
        if (got !== p[1]) {
          E('circle', { cx: ax(p[0]), cy: AX.y, r: 10.5, fill: 'none', 'stroke-width': 1.6,
            'stroke-dasharray': '3 3', style: 'stroke:var(--ink);opacity:.6' }, lineLive);
        }
        mark(lineLive, ax(p[0]), AX.y, p[1] === 1);
      });
      E('circle', { cx: ax(probe), cy: AX.y, r: 12, fill: 'none',
        style: 'stroke:var(--ink);opacity:.85', 'stroke-width': 2 }, lineLive);
      TX(lineLive, ax(probe), AX.y - 20, 'drag me',
        { size: 9.5, anchor: 'middle', weight: 640, cls: 'mono halo ink' });

      /* --- bottom: the space the fold makes --- */
      var mp = function (x) { return hid(x); };
      var w = fitWindow(function (x) { return mp(x); }, { x0: 0, x1: 10, y0: 0, y1: 0, quant: 0.5 });
      var same = win && win[0][0] === w[0][0] && win[0][1] === w[0][1] &&
        win[1][0] === w[1][0] && win[1][1] === w[1][1];
      if (!same) {
        win = w;
        clear(rightG);
        var sub = E('g', null, rightG);
        G = panel(sub, { left: 250, right: 530, top: 232, bottom: 452,
          x0: w[0][0], x1: w[0][1], y0: w[1][0], y1: w[1][1],
          xstep: (w[0][1] - w[0][0]) / 4, ystep: (w[1][1] - w[1][0]) / 4, xdp: 1, ydp: 1,
          xlabel: 'what neuron A says  →', ylabel: 'what neuron B says', ylx: 210 });
        TX(sub, 250, 221, 'the space after the fold', { size: 11.5, weight: 680, cls: 'ink' });
      }

      var shade = E('g', { 'clip-path': G.clip }, live);
      var dogSide = halfPlane(Math.cos(t), Math.sin(t), -S.off.get(), G, false);
      var catSide = halfPlane(Math.cos(t), Math.sin(t), -S.off.get(), G, true);
      if (dogSide) E('polygon', { points: dogSide, style: 'fill:var(--lb-c3);opacity:.12' }, shade);
      if (catSide) E('polygon', { points: catSide, style: 'fill:var(--lb-c1);opacity:.12' }, shade);

      // the image of the entire number line: an L in ReLU, a straight line without it
      var path = [];
      for (var k = 0; k <= 300; k++) {
        var q = mp((10 * k) / 300);
        path.push(G.sx(q[0]).toFixed(1) + ',' + G.sy(q[1]).toFixed(1));
      }
      E('polyline', { points: path.join(' '), fill: 'none',
        style: 'stroke:var(--ink);opacity:.30', 'stroke-width': 6, 'stroke-linecap': 'round',
        'clip-path': G.clip }, live);

      drawLine(E('g', { 'clip-path': G.clip }, live), Math.cos(t), Math.sin(t), -S.off.get(), G);

      var wrong = 0;
      var ptsL = E('g', { 'clip-path': G.clip }, live);
      LINE1D.forEach(function (p) {
        var q = mp(p[0]), sx = G.sx(q[0]), sy = G.sy(q[1]);
        if (says(p[0]) !== p[1]) {
          wrong++;
          E('circle', { cx: sx, cy: sy, r: 10, fill: 'none', 'stroke-width': 1.6,
            'stroke-dasharray': '3 3', style: 'stroke:var(--ink);opacity:.6' }, ptsL);
        }
        mark(ptsL, sx, sy, p[1] === 1, { op: 0.85 });
      });
      var pq = mp(probe);
      E('circle', { cx: G.sx(pq[0]), cy: G.sy(pq[1]), r: 12, fill: 'none',
        style: 'stroke:var(--ink);opacity:.85', 'stroke-width': 2, 'clip-path': G.clip }, live);

      /* --- readouts --- */
      var acc = Math.round(((LINE1D.length - wrong) / LINE1D.length) * 1000) / 10;
      pAcc.className = 'lb-pill ' + (acc >= 99 ? 'good' : acc >= 80 ? '' : 'warn');
      pAcc.innerHTML = 'correct <b>' + acc.toFixed(1) + '%</b>';
      pProbe.innerHTML = 'size <b>' + fx(probe, 1) + '</b> → A says <b>' + fx(pq[0], 2) +
        '</b>, B says <b>' + fx(pq[1], 2) + '</b> → <b>' + (says(probe) ? 'cat' : 'dog') + '</b>';
      pNote.className = 'lb-pill wide ' + (act === 'relu' ? 'good' : 'warn');
      pNote.innerHTML = act === 'relu'
        ? 'the line has been <b>folded at both edges</b>, so the two ends now meet — and one straight line can split it'
        : 'no bend: every animal still sits on <b>one straight line</b>, in the same order as before. ' +
          'The best any output line can do is <b>72.7%</b>';
    }

    var pAcc = pill(pills), pProbe = pill(pills, 'wide'), pNote = pill(pills, 'wide');

    S.a = slider(ctrls, { label: 'neuron A · top edge', min: 0, max: 10, step: 0.05, value: 8.3,
      cls: 'is-c2', fmt: function (v) { return fx(v, 1); }, on: draw });
    S.b = slider(ctrls, { label: 'neuron B · bottom edge', min: 0, max: 10, step: 0.05, value: 1.3,
      cls: 'is-c1', fmt: function (v) { return fx(v, 1); }, on: draw });
    S.ang = slider(ctrls, { label: 'output line · angle', min: 0, max: 358, step: 2, value: 46,
      fmt: function (v) { return v + '°'; }, on: draw });
    S.off = slider(ctrls, { label: 'output line · position', min: -2, max: 4, step: 0.02, value: 0.2,
      fmt: function (v) { return fx(v); }, on: draw });

    svg.style.cursor = 'crosshair';
    onDrag(svg, function (ev) {
      var p = local(svg, ev);
      if (p[1] > 150) return;                     // the top half of the stage is the number line
      probe = clamp(axi(p[0]), 0, 10);
      draw();
    });

    seg(btns, [{ id: 'relu', label: 'With the bend' }, { id: 'none', label: 'No bend' }], 'relu',
      function (id) { act = id; win = null; draw(); });
    button(btns, 'Put the edges right', false, function () {
      S.a.set(6.4, true); S.b.set(3.5, true); S.ang.set(46, true); S.off.set(0.2, true);
      win = null; draw();
    });
    button(btns, 'Start over', true, function () {
      S.a.set(8.3, true); S.b.set(1.3, true); S.ang.set(46, true); S.off.set(0.2, true);
      win = null; draw();
    });

    draw();
  }

  /* ============================================================
     FIGURE 5: what a loss actually measures
     ============================================================ */
  function figCost() {
    var host = $('w-cost'); if (!host) return;
    var svg = host.querySelector('svg.lb-stage');
    var btns = host.querySelector('.lb-btns');
    var pills = host.querySelector('.lb-pills');
    var note = host.querySelector('.lb-note');

    var g = panel(svg, { left: 66, right: 714, top: 26, bottom: 236,
      x0: 0, x1: 1, y0: 0, y1: 5, xstep: 0.1, ystep: 1, xdp: 1,
      xlabel: 'what the network said: its probability the animal is a cat',
      ylabel: 'penalty' });
    var curves = E('g', { 'clip-path': g.clip }, svg);
    var live = E('g', null, svg);

    var truth = 1, p = 0.72;

    function pen(pp, t) {
      pp = clamp(pp, 1e-4, 1 - 1e-4);
      return t === 1 ? -Math.log(pp) : -Math.log(1 - pp);
    }

    function curve(layer, f, style, width, dash) {
      var d = [], k, x;
      for (k = 0; k <= 300; k++) {
        x = k / 300;
        d.push((k ? 'L' : 'M') + g.sx(x).toFixed(1) + ',' + g.sy(clamp(f(x), -1, 60)).toFixed(1));
      }
      var a = { d: d.join(''), fill: 'none', style: style, 'stroke-width': width };
      if (dash) a['stroke-dasharray'] = dash;
      E('path', a, layer);
    }

    function draw() {
      clear(curves); clear(live);
      // the loss actually used, for both possible truths
      curve(curves, function (x) { return pen(x, 1); },
        'stroke:var(--lb-c1);opacity:' + (truth === 1 ? 1 : 0.22), truth === 1 ? 2.6 : 1.6);
      curve(curves, function (x) { return pen(x, 0); },
        'stroke:var(--lb-c3);opacity:' + (truth === 0 ? 1 : 0.22), truth === 0 ? 2.6 : 1.6);
      // squared error, for comparison
      curve(curves, function (x) { return 4 * (x - truth) * (x - truth); },
        'stroke:var(--muted);opacity:.55', 1.6, '5 4');

      var y = pen(p, truth);
      var px = g.sx(p), py = g.sy(Math.min(y, 5));
      E('line', { x1: px, y1: g.B, x2: px, y2: py, style: 'stroke:var(--ink);opacity:.35',
        'stroke-width': 1.4, 'stroke-dasharray': '4 4' }, live);
      E('circle', { cx: px, cy: py, r: 7, style: 'fill:var(--ink);stroke:var(--surface)',
        'stroke-width': 2 }, live);
      TX(live, clamp(px, g.L + 46, g.R - 46), Math.max(py - 16, g.T + 12),
        'penalty ' + (y > 5 ? '' : '') + fx(y, 2),
        { size: 11, anchor: 'middle', weight: 700, cls: 'mono halo ink' });
      TX(live, g.R - 8, g.T + 16, 'squared error, for comparison',
        { size: 9.5, anchor: 'end', cls: 'mono' });

      var conf = truth === 1 ? p : 1 - p;
      pSaid.innerHTML = 'it said <b>' + Math.round(p * 100) + '%</b> cat · truth: <b>' +
        (truth ? 'cat' : 'dog') + '</b>';
      pPen.className = 'lb-pill ' + (conf > 0.8 ? 'good' : conf < 0.35 ? 'warn' : '');
      pPen.innerHTML = 'penalty <b>' + fx(y, 2) + '</b>';
      note.innerHTML = conf > 0.9
        ? '<b>Right, and confident.</b> The penalty is nearly zero. Nothing to fix here, so this ' +
          'animal will barely nudge the weights at all.'
        : conf > 0.55
          ? '<b>Right, but hedging.</b> A small penalty. It will still push the weights, gently, ' +
            'towards more confidence.'
          : conf > 0.25
            ? '<b>Wrong, but unsure.</b> The penalty is climbing. This animal has an opinion about ' +
              'which way the weights should move.'
            : '<b>Wrong, and sure of itself.</b> Look at the curve: it runs away to infinity. ' +
              'Being confidently wrong is the most expensive thing a network can do, and that is ' +
              'deliberate — it is what makes the loss shout instead of shrug.';
    }

    var pSaid = pill(pills, 'wide'), pPen = pill(pills);

    svg.style.cursor = 'crosshair';
    onDrag(svg, function (ev) {
      var q = local(svg, ev);
      p = clamp(g.ix(q[0]), 0.005, 0.995);
      draw();
    });

    seg(btns, [{ id: 'cat', label: 'It really is a cat' }, { id: 'dog', label: 'It really is a dog' }],
      'cat', function (id) { truth = id === 'cat' ? 1 : 0; draw(); });

    draw();
  }

  /* ============================================================
     FIGURE 6: the loss surface, and rolling downhill on it
     Two knobs only (one weight, one bias, one input), because two is
     the most you can draw. The surface is the real cross-entropy on
     the 18 weighed animals.
     ============================================================ */
  function figDescent() {
    var host = $('w-descent'); if (!host) return;
    var svg = host.querySelector('svg.lb-stage');
    var ctrls = host.querySelector('.lb-ctrls');
    var btns = host.querySelector('.lb-btns');
    var pills = host.querySelector('.lb-pills');

    var W0 = -3, W1 = 11, B0 = -5, B1 = 5;
    var g = panel(svg, { left: 60, right: 408, top: 34, bottom: 342,
      x0: W0, x1: W1, y0: B0, y1: B1, xstep: 2, ystep: 2,
      xlabel: 'the weight  w', ylabel: 'the bias  b', title: 'the loss surface · every setting of the two knobs' });

    var D = panel(svg, { left: 486, right: 742, top: 34, bottom: 168,
      x0: 0, x1: 40, y0: -0.08, y1: 1.08, xstep: 10, ystep: 0.5, ydp: 1,
      xlabel: 'weight (kg)', ylabel: 'P(dog)', ylx: 456, title: 'what those two knobs mean' });

    var T = panel(svg, { left: 486, right: 742, top: 232, bottom: 342,
      x0: 0, x1: 60, y0: 0, y1: 2.4, xstep: 20, ystep: 0.8, ydp: 1,
      xlabel: 'steps taken', ylabel: 'loss', ylx: 456, title: 'the loss, step by step' });

    function x_(kg) { return (kg - KG_MU) / KG_SD; }
    function loss(w, b) {
      var s = 0;
      for (var i = 0; i < KG.length; i++) {
        var y = sigmoid(w * x_(KG[i][0]) + b), t = KG[i][1];
        s -= t * Math.log(Math.max(y, 1e-12)) + (1 - t) * Math.log(Math.max(1 - y, 1e-12));
      }
      return s / KG.length;
    }
    function grad(w, b) {
      var gw = 0, gb = 0;
      for (var i = 0; i < KG.length; i++) {
        var d = sigmoid(w * x_(KG[i][0]) + b) - KG[i][1];
        gw += d * x_(KG[i][0]); gb += d;
      }
      return [gw / KG.length, gb / KG.length];
    }

    /* the surface never changes, so build it once: banded fill + contour rings */
    (function () {
      var NX = 58, NY = 44, i, j;
      var surf = E('g', { 'clip-path': g.clip }, svg);
      var f = [], lo = 1e9, hi = -1e9;
      for (j = 0; j <= NY; j++) for (i = 0; i <= NX; i++) {
        var v = loss(W0 + ((W1 - W0) * i) / NX, B0 + ((B1 - B0) * j) / NY);
        f[j * (NX + 1) + i] = v;
        if (v < lo) lo = v; if (v > hi) hi = v;
      }
      // five bands, most opaque = lowest loss, so the pit reads as the deep end
      var OP = [0.50, 0.34, 0.22, 0.13, 0.06];
      var cw = (g.R - g.L) / NX, ch = (g.B - g.T) / NY;
      for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) {
        var m = (f[j * (NX + 1) + i] + f[j * (NX + 1) + i + 1] +
                 f[(j + 1) * (NX + 1) + i] + f[(j + 1) * (NX + 1) + i + 1]) / 4;
        var t = Math.pow((m - lo) / (hi - lo), 0.45);       // the pit is narrow, so spread it out
        var k = Math.min(4, Math.floor(t * 5));
        E('rect', { x: (g.L + i * cw).toFixed(1), y: (g.T + (NY - 1 - j) * ch).toFixed(1),
          width: (cw + 0.6).toFixed(1), height: (ch + 0.6).toFixed(1),
          style: 'fill:var(--lb-c1);opacity:' + OP[k] }, surf);
      }
      var tox = function (ix) { return g.L + (ix / NX) * (g.R - g.L); };
      var toy = function (iy) { return g.B - (iy / NY) * (g.B - g.T); };
      for (var c = 1; c <= 7; c++) {
        var lev = lo + (hi - lo) * Math.pow(c / 8, 2.2);
        drawSegs(surf, contour(f, NX, NY, lev, tox, toy), 'stroke:var(--ink);opacity:.22', 1);
      }
      // the bottom of the pit, found by search
      var bw = 3.18, bb = -0.02;
      E('path', { d: 'M' + (g.sx(bw) - 6) + ',' + g.sy(bb) + 'h12M' + g.sx(bw) + ',' +
        (g.sy(bb) - 6) + 'v12', fill: 'none', style: 'stroke:var(--ink);opacity:.75',
        'stroke-width': 1.6 }, surf);
      TX(surf, g.sx(bw) + 10, g.sy(bb) - 7, 'the bottom · loss 0.35',
        { size: 9.5, weight: 640, cls: 'mono halo ink' });
    })();

    var pathG = E('g', { 'clip-path': g.clip }, svg);
    var live = E('g', null, svg);
    var dataG = E('g', null, svg);
    var traceG = E('g', null, svg);

    var w = -1.5, b = 3.2, hist = [[-1.5, 3.2]], losses = [loss(-1.5, 3.2)], running = false;

    function drawAll() {
      clear(pathG); clear(live); clear(dataG); clear(traceG);

      /* --- the path so far --- */
      if (hist.length > 1) {
        E('polyline', { points: hist.map(function (h) {
          return g.sx(h[0]).toFixed(1) + ',' + g.sy(h[1]).toFixed(1);
        }).join(' '), fill: 'none', style: 'stroke:var(--ink);opacity:.55',
          'stroke-width': 1.8 }, pathG);
        hist.forEach(function (h, i) {
          if (i % 2 === 0 || i === hist.length - 1) {
            E('circle', { cx: g.sx(h[0]), cy: g.sy(h[1]), r: 2.2,
              style: 'fill:var(--ink);opacity:.5' }, pathG);
          }
        });
      }

      /* --- where we are, and which way is downhill --- */
      var gr = grad(w, b), n = Math.hypot(gr[0], gr[1]);
      var here = [g.sx(w), g.sy(b)];
      var off = !g.inside(here[0], here[1]);
      // at the bottom the slope is noise, and the arrow would sit on top of the label
      if (!off && n > 0.008) {
        var len = 46;
        var ux = -gr[0] / n, uy = -gr[1] / n;
        var ex = here[0] + ux * len * ((g.R - g.L) / (W1 - W0)) / 40;
        var ey = here[1] - uy * len * ((g.B - g.T) / (B1 - B0)) / 40;
        var dx = ex - here[0], dy = ey - here[1], dn = Math.hypot(dx, dy) || 1;
        ex = here[0] + (dx / dn) * len; ey = here[1] + (dy / dn) * len;
        E('line', { x1: here[0], y1: here[1], x2: ex, y2: ey, style: 'stroke:var(--lb-c3)',
          'stroke-width': 2.6, 'stroke-linecap': 'round' }, live);
        var a1 = Math.atan2(ey - here[1], ex - here[0]);
        E('path', { d: 'M' + (ex - 9 * Math.cos(a1 - 0.42)) + ',' + (ey - 9 * Math.sin(a1 - 0.42)) +
          'L' + ex + ',' + ey + 'L' + (ex - 9 * Math.cos(a1 + 0.42)) + ',' +
          (ey - 9 * Math.sin(a1 + 0.42)), fill: 'none', style: 'stroke:var(--lb-c3)',
          'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, live);
        if (n > 0.03) {
          TX(live, ex + (dx > 0 ? 8 : -8), ey + (dy > 0 ? 14 : -8), 'downhill',
            { size: 10, anchor: dx > 0 ? 'start' : 'end', weight: 640,
              cls: 'mono halo', style: 'fill:var(--lb-c3)' });
        }
        E('circle', { cx: here[0], cy: here[1], r: 6.5,
          style: 'fill:var(--ink);stroke:var(--surface)', 'stroke-width': 2 }, live);
      } else if (!off) {
        E('circle', { cx: here[0], cy: here[1], r: 6.5,
          style: 'fill:var(--ink);stroke:var(--surface)', 'stroke-width': 2 }, live);
      } else {
        TX(live, (g.L + g.R) / 2, g.T + 22, 'that step threw it off the chart',
          { size: 11, anchor: 'middle', weight: 700, cls: 'mono halo',
            style: 'fill:var(--lb-c3)' });
      }

      /* --- what the two numbers mean: the curve through the animals --- */
      var d = [];
      for (var k = 0; k <= 120; k++) {
        var kg = (40 * k) / 120;
        d.push((k ? 'L' : 'M') + D.sx(kg).toFixed(1) + ',' + D.sy(sigmoid(w * x_(kg) + b)).toFixed(1));
      }
      E('path', { d: d.join(''), fill: 'none', style: 'stroke:var(--ink)', 'stroke-width': 2.2,
        'clip-path': D.clip }, dataG);
      E('line', { x1: D.L, y1: D.sy(0.5), x2: D.R, y2: D.sy(0.5),
        style: 'stroke:var(--hair)', 'stroke-width': 1, 'stroke-dasharray': '4 4' }, dataG);
      KG.forEach(function (p) {
        mark(dataG, D.sx(p[0]), D.sy(p[1]), p[1] === 0, { r: 4.4, sw: 1.1 });
      });

      /* --- the loss, step by step --- */
      if (losses.length > 1) {
        var mx = Math.max.apply(null, losses.concat([1.2]));
        var pts = losses.map(function (l, i) {
          return T.sx(clamp(i, 0, 60)).toFixed(1) + ',' +
            T.sy(clamp((l / mx) * 2.4, 0, 2.4)).toFixed(1);
        });
        E('polyline', { points: pts.join(' '), fill: 'none', style: 'stroke:var(--lb-c1)',
          'stroke-width': 2.2, 'clip-path': T.clip }, traceG);
        TX(traceG, T.R - 6, T.T + 14, 'scaled to fit', { size: 9, anchor: 'end', cls: 'mono' });
      }

      var L = loss(w, b);
      pLoss.className = 'lb-pill ' + (L < 0.4 ? 'good' : L > 1.2 ? 'warn' : '');
      pLoss.innerHTML = 'loss <b>' + fx(L, 3) + '</b>';
      pWB.innerHTML = 'w <b>' + fx(w, 2) + '</b> · b <b>' + fx(b, 2) + '</b>';
      pStep.innerHTML = 'steps <b>' + (hist.length - 1) + '</b>';
      pSlope.innerHTML = 'slope <b>' + fx(gr[0], 3) + '</b>, <b>' + fx(gr[1], 3) + '</b>';
    }

    var pLoss = pill(pills), pWB = pill(pills), pStep = pill(pills), pSlope = pill(pills, 'wide');

    function step() {
      var gr = grad(w, b), lr = S.lr.get();
      w -= lr * gr[0]; b -= lr * gr[1];
      hist.push([w, b]); losses.push(loss(w, b));
      if (hist.length > 61) { hist.shift(); losses.shift(); }
    }

    var S = {};
    S.lr = slider(ctrls, { label: 'step size (learning rate)', min: 0.2, max: 30, step: 0.2,
      value: 4, fmt: function (v) { return fx(v, 1); }, on: function () {} });

    svg.style.cursor = 'crosshair';
    onDrag(svg, function (ev) {
      var q = local(svg, ev);
      if (!g.inside(q[0], q[1])) return;
      w = clamp(g.ix(q[0]), W0, W1); b = clamp(g.iy(q[1]), B0, B1);
      hist = [[w, b]]; losses = [loss(w, b)];
      drawAll();
    }, function () { return !running; });

    var runBtn = button(btns, 'Roll downhill', false, function () {
      if (running) return;
      running = true; runBtn.disabled = true;
      var n = 0;
      if (REDUCED) {
        while (n++ < 60) step();
        drawAll(); running = false; runBtn.disabled = false;
        return;
      }
      (function frame() {
        if (n++ >= 60) { running = false; runBtn.disabled = false; drawAll(); return; }
        step(); drawAll();
        setTimeout(frame, 55);
      })();
    });
    button(btns, 'One step', true, function () { if (!running) { step(); drawAll(); } });
    button(btns, 'Start over', true, function () {
      if (running) return;
      w = -1.5; b = 3.2; hist = [[w, b]]; losses = [loss(w, b)]; drawAll();
    });

    drawAll();
  }

  /* ============================================================
     FIGURE 7: backpropagation, one step at a time
     A 2 → 2 → 1 network, one animal, and the four stages of a single
     training step. All numbers are computed live from the weights, so
     pressing "do the update" really does change them.
     ============================================================ */
  function figBackprop() {
    var host = $('w-backprop'); if (!host) return;
    var svg = host.querySelector('svg.lb-stage');
    var btns = host.querySelector('.lb-btns');
    var pills = host.querySelector('.lb-pills');
    var calc = host.querySelector('.lb-calc');
    var note = host.querySelector('.lb-note');

    var X = [0.8, -0.6], TGT = 1;         // one animal, already centred. 1 = cat.
    var P0 = { W: [[0.9, -0.4], [-0.7, 0.6]], b: [0.1, -0.2], V: [-0.8, 1.1], c: -0.3 };
    var P, stage = 0, updates = 0, LR = 0.6;
    var STAGES = ['forward', 'score', 'backward', 'update'];

    function reset() {
      P = { W: [P0.W[0].slice(), P0.W[1].slice()], b: P0.b.slice(), V: P0.V.slice(), c: P0.c };
      stage = 0; updates = 0;
    }

    function forward() {
      var z = [], h = [], j;
      for (j = 0; j < 2; j++) {
        z[j] = P.W[j][0] * X[0] + P.W[j][1] * X[1] + P.b[j];
        h[j] = Math.tanh(z[j]);
      }
      var o = P.V[0] * h[0] + P.V[1] * h[1] + P.c;
      var y = sigmoid(o);
      var L = -(TGT * Math.log(Math.max(y, 1e-12)) + (1 - TGT) * Math.log(Math.max(1 - y, 1e-12)));
      return { z: z, h: h, o: o, y: y, L: L };
    }
    function backward(f) {
      var dOut = f.y - TGT;                       // ∂L/∂o, the whole of it
      var dh = [P.V[0] * dOut, P.V[1] * dOut];    // ∂L/∂h
      var dz = [dh[0] * (1 - f.h[0] * f.h[0]), dh[1] * (1 - f.h[1] * f.h[1])];
      return {
        dOut: dOut, dh: dh, dz: dz,
        gV: [dOut * f.h[0], dOut * f.h[1]], gc: dOut,
        gW: [[dz[0] * X[0], dz[0] * X[1]], [dz[1] * X[0], dz[1] * X[1]]],
        gb: [dz[0], dz[1]]
      };
    }

    var IN = [[92, 86], [92, 214]], HID = [[318, 86], [318, 214]], OUT = [552, 150], LOSS = [704, 150];
    var layer = E('g', null, svg);

    function edge(from, to) {
      var cdx = Math.max(40, Math.abs(to[0] - from[0]) * 0.45);
      return 'M' + (from[0] + 26) + ',' + from[1] + 'C' + (from[0] + 26 + cdx) + ',' + from[1] +
        ' ' + (to[0] - 26 - cdx) + ',' + to[1] + ' ' + (to[0] - 26) + ',' + to[1];
    }
    function mid(from, to, t) {
      t = t == null ? 0.5 : t;
      return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
    }

    function draw() {
      clear(layer);
      var f = forward(), g = backward(f);
      var back = stage >= 2;
      var flowCls = stage === 0 ? 'lb-flow' : stage === 2 ? 'lb-flow lb-flow-r' : '';

      /* ---- edges: input → hidden ---- */
      var i, j;
      for (i = 0; i < 2; i++) for (j = 0; j < 2; j++) {
        var wv = P.W[j][i];
        var col = back ? 'var(--lb-c3)' : (wv >= 0 ? 'var(--lb-c1)' : 'var(--lb-c3)');
        var d = edge(IN[i], HID[j]);
        E('path', { d: d, fill: 'none', style: 'stroke:' + col + ';opacity:' + (back ? .5 : .42),
          'stroke-width': Math.min(5, 1 + Math.abs(wv) * 2.4) }, layer);
        if (flowCls) {
          E('path', { d: d, fill: 'none', class: flowCls,
            style: 'stroke:' + (back ? 'var(--lb-c3)' : 'var(--accent)'),
            'stroke-width': 3.4, 'stroke-linecap': 'round' }, layer);
        }
        var m = mid(IN[i], HID[j], i === j ? 0.36 : 0.62);
        TX(layer, m[0], m[1] - 6, back ? fx(g.gW[j][i], 2) : fx(wv, 2),
          { size: 10, anchor: 'middle', weight: 640, cls: 'mono halo',
            style: 'fill:' + (back ? 'var(--lb-c3)' : 'var(--ink)') });
      }

      /* ---- edges: hidden → output ---- */
      for (j = 0; j < 2; j++) {
        var vv = P.V[j];
        var d2 = edge(HID[j], OUT);
        E('path', { d: d2, fill: 'none',
          style: 'stroke:' + (back ? 'var(--lb-c3)' : (vv >= 0 ? 'var(--lb-c1)' : 'var(--lb-c3)')) +
            ';opacity:' + (back ? .5 : .42),
          'stroke-width': Math.min(5, 1 + Math.abs(vv) * 2.4) }, layer);
        if (flowCls) {
          E('path', { d: d2, fill: 'none', class: flowCls,
            style: 'stroke:' + (back ? 'var(--lb-c3)' : 'var(--accent)'),
            'stroke-width': 3.4, 'stroke-linecap': 'round' }, layer);
        }
        var m2 = mid(HID[j], OUT, 0.5);
        TX(layer, m2[0], m2[1] - 7, back ? fx(g.gV[j], 2) : fx(vv, 2),
          { size: 10, anchor: 'middle', weight: 640, cls: 'mono halo',
            style: 'fill:' + (back ? 'var(--lb-c3)' : 'var(--ink)') });
      }

      /* ---- output → loss ---- */
      E('path', { d: 'M' + (OUT[0] + 30) + ',' + OUT[1] + 'H' + (LOSS[0] - 34), fill: 'none',
        style: 'stroke:var(--hair)', 'stroke-width': 2 }, layer);

      /* ---- nodes ---- */
      [['size', X[0]], ['loudness', X[1]]].forEach(function (d, k) {
        E('circle', { cx: IN[k][0], cy: IN[k][1], r: 24,
          style: 'fill:var(--surface);stroke:var(--hair)', 'stroke-width': 1.6 }, layer);
        TX(layer, IN[k][0], IN[k][1] + 4.5, fx(d[1], 2),
          { size: 12, anchor: 'middle', weight: 640, cls: 'mono ink' });
        TX(layer, IN[k][0], IN[k][1] - 34, d[0], { size: 10.5, anchor: 'middle', weight: 600, cls: 'ink' });
      });

      for (j = 0; j < 2; j++) {
        var lit = stage !== 3;
        E('circle', { cx: HID[j][0], cy: HID[j][1], r: 27,
          style: 'fill:var(--surface);stroke:' + (back ? 'var(--lb-c3)' : 'var(--lb-c2)'),
          'stroke-width': 2.2 }, layer);
        TX(layer, HID[j][0], HID[j][1] + 4.5,
          back ? fx(g.dz[j], 2) : fx(f.h[j], 2),
          { size: 12, anchor: 'middle', weight: 700, cls: 'mono',
            style: 'fill:' + (back ? 'var(--lb-c3)' : 'var(--ink)') });
        TX(layer, HID[j][0], HID[j][1] - 37, 'neuron ' + (j ? 'B' : 'A'),
          { size: 10.5, anchor: 'middle', weight: 600, style: 'fill:var(--lb-c2)' });
        TX(layer, HID[j][0], HID[j][1] + 42,
          back ? 'blame on its total' : 'h = tanh(' + fx(f.z[j], 2) + ')',
          { size: 9.5, anchor: 'middle', cls: 'mono' });
        if (lit) { /* keeps the shape of the two branches identical */ }
      }

      var oc = f.y > 0.5 ? 'var(--lb-c1)' : 'var(--lb-c3)';
      E('circle', { cx: OUT[0], cy: OUT[1], r: 30,
        style: 'fill:var(--surface);stroke:' + (back ? 'var(--lb-c3)' : oc), 'stroke-width': 2.4 }, layer);
      TX(layer, OUT[0], OUT[1] + 4.5, back ? fx(g.dOut, 2) : fx(f.y, 2),
        { size: 13, anchor: 'middle', weight: 700, cls: 'mono',
          style: 'fill:' + (back ? 'var(--lb-c3)' : 'var(--ink)') });
      TX(layer, OUT[0], OUT[1] - 40, back ? 'how wrong, and which way' : 'P(cat)',
        { size: 10.5, anchor: 'middle', weight: 600, cls: 'ink' });

      E('rect', { x: LOSS[0] - 34, y: LOSS[1] - 26, width: 68, height: 52, rx: 9,
        style: 'fill:var(--surface);stroke:' + (stage >= 1 ? 'var(--lb-c3)' : 'var(--hair)'),
        'stroke-width': stage >= 1 ? 2.2 : 1.4 }, layer);
      TX(layer, LOSS[0], LOSS[1] + 4.5, fx(f.L, 2),
        { size: 12.5, anchor: 'middle', weight: 700, cls: 'mono ink' });
      TX(layer, LOSS[0], LOSS[1] - 36, 'loss', { size: 10.5, anchor: 'middle', weight: 600, cls: 'ink' });
      TX(layer, LOSS[0], LOSS[1] + 40, 'truth: cat', { size: 9.5, anchor: 'middle', cls: 'mono' });

      /* ---- the calc strip: the same weight, at two different depths ---- */
      var dh1 = 1 - f.h[0] * f.h[0];
      calc.innerHTML =
        '<div><b>v₁</b>  (one step from the loss)</div>' +
        '<div>  ∂L/∂v₁ = <span class="k">(ŷ − target)</span> × <span class="k">h₁</span>' +
        '  =  ' + fx(g.dOut, 3) + ' × ' + fx(f.h[0], 3) + '  =  <b>' + fx(g.gV[0], 3) + '</b></div>' +
        '<div><b>w₁₁</b> (two steps from the loss — the chain gets longer)</div>' +
        '<div>  ∂L/∂w₁₁ = <span class="k">(ŷ − target)</span> × <span class="k">v₁</span> × ' +
        '<span class="k">(1 − h₁²)</span> × <span class="k">size</span></div>' +
        '<div>        = ' + fx(g.dOut, 3) + ' × ' + fx(P.V[0], 3) + ' × ' + fx(dh1, 3) +
        ' × ' + fx(X[0], 3) + '  =  <b>' + fx(g.gW[0][0], 3) + '</b></div>';

      /* ---- readouts ---- */
      pStage.innerHTML = 'stage <b>' + (stage + 1) + '/4 · ' + STAGES[stage] + '</b>';
      pY.className = 'lb-pill ' + (f.y > 0.5 ? 'good' : 'warn');
      pY.innerHTML = 'it says <b>' + Math.round(f.y * 100) + '%</b> cat';
      pL.className = 'lb-pill ' + (f.L < 0.3 ? 'good' : f.L > 1 ? 'warn' : '');
      pL.innerHTML = 'loss <b>' + fx(f.L, 3) + '</b>';
      pU.innerHTML = 'updates <b>' + updates + '</b>';

      note.innerHTML = [
        '<b>1 · Forward.</b> The animal\'s two numbers travel left to right. Each neuron adds up ' +
        'what it receives and squashes the total. Nothing is being learned yet — the network is ' +
        'just answering. It says <b>' + Math.round(f.y * 100) + '% cat</b>.',
        '<b>2 · Score it.</b> The truth is <i>cat</i>, so the ideal answer was 1. The loss turns ' +
        'that gap into one number: <b>' + fx(f.L, 2) + '</b>. This is the only feedback the network ' +
        'ever gets. Nobody tells it what the weights should have been.',
        '<b>3 · Backward.</b> Now the same wires run in reverse, carrying blame instead of data. ' +
        'The output neuron knows exactly how wrong it was (<b>' + fx(g.dOut, 2) + '</b>). It hands ' +
        'each hidden neuron a share of that blame, in proportion to the weight connecting them — ' +
        'a big weight means you had more influence, so you get more of the blame. The number on ' +
        'each wire is now <b>the slope of the loss with respect to that weight</b>.',
        '<b>4 · Update.</b> Every weight steps a little way <i>against</i> its own slope: ' +
        'w ← w − ' + LR + ' × slope. That is the whole of learning. Press <b>do the update</b> and ' +
        'watch the loss fall.'
      ][stage];
    }

    var pStage = pill(pills), pY = pill(pills), pL = pill(pills), pU = pill(pills);

    var stageSeg = seg(btns, [{ id: '0', label: '1 Forward' }, { id: '1', label: '2 Score' },
      { id: '2', label: '3 Backward' }, { id: '3', label: '4 Update' }], '0',
      function (id) { stage = +id; draw(); });

    function applyUpdate() {
      var g = backward(forward());
      for (var j = 0; j < 2; j++) {
        P.V[j] -= LR * g.gV[j];
        P.b[j] -= LR * g.gb[j];
        for (var i = 0; i < 2; i++) P.W[j][i] -= LR * g.gW[j][i];
      }
      P.c -= LR * g.gc;
      updates++;
    }

    button(btns, 'Do the update', false, function () {
      applyUpdate(); stage = 0; stageSeg.pick('0'); draw();
    });
    button(btns, 'Run 25 updates', true, function () {
      for (var k = 0; k < 25; k++) applyUpdate();
      stage = 0; stageSeg.pick('0'); draw();
    });
    button(btns, 'Start over', true, function () {
      reset(); stageSeg.pick('0'); draw();
    });

    reset();
    draw();
  }

  /* ============================================================
     FIGURE 8: the whole thing, learning the ring on its own
     ============================================================ */
  function figNet() {
    var host = $('w-net'); if (!host) return;
    var svg = host.querySelector('svg.lb-stage');
    var btns = host.querySelector('.lb-btns');
    var btns2 = host.querySelector('.lb-btns2');
    var pills = host.querySelector('.lb-pills');

    var g = panel(svg, { left: 58, right: 396, top: 34, bottom: 372,
      x0: 0, x1: 10, y0: 0, y1: 10, xstep: 2, ystep: 2,
      xlabel: 'size', ylabel: 'loudness', title: 'what the network believes' });
    var T = panel(svg, { left: 484, right: 742, top: 34, bottom: 168,
      x0: 0, x1: 1, y0: 0, y1: 1, grid: false, ticks: false,
      xlabel: 'training steps  →', ylabel: 'loss', ylx: 462, title: 'the loss coming down' });
    var BAR = { L: 484, R: 742, T: 232, B: 372 };
    TX(svg, BAR.L, BAR.T - 11, 'what each hidden neuron says', { size: 11.5, weight: 680, cls: 'ink' });

    var act = 'relu', H = 4, seed = 1, showLines = false, running = false, probe = [5.2, 5.1];
    var P, hist, steps;
    var LR = 0.6, MOM = 0.9, MAXS = 700;

    /* ---- the model: 2 → H → 1, trained by full-batch gradient descent ---- */
    function init() {
      var r = rng(seed);
      P = { W: [], b: [], V: [], c: 0, mW: [], mb: [], mV: [], mc: 0 };
      for (var j = 0; j < H; j++) {
        P.W.push([(r() * 2 - 1) * 1.2, (r() * 2 - 1) * 1.2]);
        P.b.push((r() * 2 - 1) * 0.5);
        P.V.push((r() * 2 - 1) * 1.2);
        P.mW.push([0, 0]); P.mb.push(0); P.mV.push(0);
      }
      hist = []; steps = 0;
      hist.push(evaluate().loss);
    }
    function nx(x) { return (x - 5) / 2.5; }
    function fwd(x1, x2) {
      var f = ACTS[act].f, h = [], o = P.c;
      for (var j = 0; j < H; j++) {
        h[j] = f(P.W[j][0] * x1 + P.W[j][1] * x2 + P.b[j]);
        o += P.V[j] * h[j];
      }
      return { h: h, y: sigmoid(o) };
    }
    function prob(x, y) { return fwd(nx(x), nx(y)).y; }
    function evaluate() {
      var loss = 0, right = 0;
      for (var i = 0; i < RING.length; i++) {
        var y = fwd(nx(RING[i][0]), nx(RING[i][1])).y, t = RING[i][2];
        loss -= t * Math.log(Math.max(y, 1e-12)) + (1 - t) * Math.log(Math.max(1 - y, 1e-12));
        if ((y > 0.5 ? 1 : 0) === t) right++;
      }
      return { loss: loss / RING.length, acc: right / RING.length, wrong: RING.length - right };
    }
    function trainStep() {
      var df = ACTS[act].d, j, i;
      var gW = [], gb = [], gV = [], gc = 0;
      for (j = 0; j < H; j++) { gW.push([0, 0]); gb.push(0); gV.push(0); }
      for (i = 0; i < RING.length; i++) {
        var x1 = nx(RING[i][0]), x2 = nx(RING[i][1]);
        var f = fwd(x1, x2), d = f.y - RING[i][2];
        gc += d;
        for (j = 0; j < H; j++) {
          gV[j] += d * f.h[j];
          var dz = d * P.V[j] * df(f.h[j]);
          gW[j][0] += dz * x1; gW[j][1] += dz * x2; gb[j] += dz;
        }
      }
      var m = RING.length;
      P.mc = MOM * P.mc - (LR * gc) / m; P.c += P.mc;
      for (j = 0; j < H; j++) {
        P.mV[j] = MOM * P.mV[j] - (LR * gV[j]) / m; P.V[j] += P.mV[j];
        P.mb[j] = MOM * P.mb[j] - (LR * gb[j]) / m; P.b[j] += P.mb[j];
        P.mW[j][0] = MOM * P.mW[j][0] - (LR * gW[j][0]) / m; P.W[j][0] += P.mW[j][0];
        P.mW[j][1] = MOM * P.mW[j][1] - (LR * gW[j][1]) / m; P.W[j][1] += P.mW[j][1];
      }
      steps++;
    }

    /* ---- the belief surface: rects made once, refilled on every draw ---- */
    var NC = 34;
    var cells = [];
    (function () {
      var surf = E('g', { 'clip-path': g.clip }, svg);
      var cw = (g.R - g.L) / NC, ch = (g.B - g.T) / NC;
      for (var j = 0; j < NC; j++) for (var i = 0; i < NC; i++) {
        cells.push({
          el: E('rect', { x: (g.L + i * cw).toFixed(1), y: (g.T + j * ch).toFixed(1),
            width: (cw + 0.6).toFixed(1), height: (ch + 0.6).toFixed(1),
            style: 'fill:var(--lb-c1);opacity:0' }, surf),
          x: g.ix(g.L + (i + 0.5) * cw), y: g.iy(g.T + (j + 0.5) * ch)
        });
      }
    })();
    var boundG = E('g', { 'clip-path': g.clip }, svg);
    var linesG = E('g', { 'clip-path': g.clip }, svg);
    var ptsG = E('g', null, svg);
    var traceG = E('g', null, svg);
    var barG = E('g', null, svg);

    function draw() {
      /* the shading: how sure the network is, and of what */
      cells.forEach(function (c) {
        var p = prob(c.x, c.y);
        var cat = p >= 0.5;
        c.el.setAttribute('style', 'fill:var(--lb-c' + (cat ? '1' : '3') + ');opacity:' +
          (Math.abs(p - 0.5) * 2 * 0.30 + 0.04).toFixed(3));
      });

      /* the boundary itself, where the network is exactly 50/50 */
      clear(boundG);
      var N = 46, f = [], i, j;
      for (j = 0; j <= N; j++) for (i = 0; i <= N; i++) {
        f[j * (N + 1) + i] = prob((10 * i) / N, (10 * j) / N);
      }
      drawSegs(boundG, contour(f, N, N, 0.5,
        function (ix) { return g.sx((10 * ix) / N); },
        function (iy) { return g.sy((10 * iy) / N); }), 'stroke:var(--ink)', 2.6);

      /* each hidden neuron's own straight line, in the original space */
      clear(linesG);
      if (showLines) {
        for (j = 0; j < H; j++) {
          var a = P.W[j][0] / 2.5, b2 = P.W[j][1] / 2.5;
          var c2 = P.b[j] - 2 * (P.W[j][0] + P.W[j][1]);
          var e = lineEnds(a, b2, c2, g);
          if (e) {
            E('line', { x1: g.sx(e[0][0]), y1: g.sy(e[0][1]), x2: g.sx(e[1][0]), y2: g.sy(e[1][1]),
              style: 'stroke:var(--lb-c2);opacity:.75', 'stroke-width': 1.6,
              'stroke-dasharray': '6 4' }, linesG);
          }
        }
      }

      var st = evaluate();
      drawPoints(ptsG, RING, g, function (x, y) { return prob(x, y) > 0.5 ? 1 : 0; });
      var px = g.sx(probe[0]), py = g.sy(probe[1]);
      E('circle', { cx: px, cy: py, r: 12, fill: 'none', style: 'stroke:var(--ink);opacity:.85',
        'stroke-width': 2 }, ptsG);
      E('line', { x1: px - 17, y1: py, x2: px + 17, y2: py,
        style: 'stroke:var(--ink);opacity:.5', 'stroke-width': 1.1 }, ptsG);
      E('line', { x1: px, y1: py - 17, x2: px, y2: py + 17,
        style: 'stroke:var(--ink);opacity:.5', 'stroke-width': 1.1 }, ptsG);
      TX(ptsG, px, py - 20, 'drag me', { size: 9.5, anchor: 'middle', weight: 640,
        cls: 'mono halo ink' });

      /* the loss trace */
      clear(traceG);
      if (hist.length > 1) {
        var mx = Math.max.apply(null, hist), n = hist.length;
        E('polyline', { points: hist.map(function (l, k) {
          return T.sx(k / Math.max(1, n - 1)).toFixed(1) + ',' +
            T.sy(clamp(l / (mx || 1), 0, 1)).toFixed(1);
        }).join(' '), fill: 'none', style: 'stroke:var(--lb-c1)', 'stroke-width': 2.2,
          'clip-path': T.clip }, traceG);
        TX(traceG, T.L + 6, T.T + 15, fx(mx, 2), { size: 9, cls: 'mono' });
        TX(traceG, T.L + 6, T.B - 5, '0', { size: 9, cls: 'mono' });
      } else {
        TX(traceG, (T.L + T.R) / 2, (T.T + T.B) / 2, 'press train',
          { size: 10.5, anchor: 'middle', cls: 'mono' });
      }

      /* what each hidden neuron says about the probed animal */
      clear(barG);
      var fw = fwd(nx(probe[0]), nx(probe[1]));
      var mxh = 1;
      for (j = 0; j < H; j++) mxh = Math.max(mxh, Math.abs(fw.h[j]));
      var rowh = Math.min(26, (BAR.B - BAR.T - 30) / H);
      for (j = 0; j < H; j++) {
        var y0 = BAR.T + 6 + j * rowh, mid0 = BAR.L + 74;
        TX(barG, BAR.L + 62, y0 + rowh / 2 + 3.5, 'ABCDEF'.charAt(j),
          { size: 10.5, anchor: 'end', weight: 640, cls: 'mono ink' });
        E('line', { x1: mid0, y1: y0 + 2, x2: mid0, y2: y0 + rowh - 4,
          style: 'stroke:var(--hair)', 'stroke-width': 1 }, barG);
        var span = BAR.R - 30 - mid0;
        var wpx = (Math.abs(fw.h[j]) / mxh) * span;
        E('rect', { x: fw.h[j] >= 0 ? mid0 : mid0 - wpx, y: y0 + 3,
          width: Math.max(1, wpx).toFixed(1), height: Math.max(4, rowh - 9).toFixed(1),
          rx: 2, style: 'fill:var(--lb-c2);opacity:.8' }, barG);
        TX(barG, BAR.R - 24, y0 + rowh / 2 + 3.5, fx(fw.h[j], 2),
          { size: 9.5, anchor: 'start', cls: 'mono' });
      }
      TX(barG, BAR.L, BAR.B - 4, 'and together they say: ' +
        Math.round(fw.y * 100) + '% cat', { size: 10, weight: 640, cls: 'mono ink' });

      /* readouts */
      var accp = Math.round(st.acc * 1000) / 10;
      pAcc.className = 'lb-pill ' + (accp >= 99 ? 'good' : accp >= 85 ? '' : 'warn');
      pAcc.innerHTML = 'correct <b>' + accp.toFixed(1) + '%</b>';
      pLoss.innerHTML = 'loss <b>' + fx(st.loss, 3) + '</b>';
      pSteps.innerHTML = 'steps <b>' + steps + '</b>';
      pNote.className = 'lb-pill wide ' + (act === 'none' ? 'warn' : H < 3 ? 'warn' : '');
      pNote.innerHTML = act === 'none'
        ? 'no bend, so the whole stack is <b>one straight line</b> — it gives up and guesses “dog” at 53.3%'
        : H === 2
          ? 'two bends cannot close a loop: <b>2 neurons never get there</b>, however long you train'
          : H === 3
            ? 'three bends make a triangle — <b>just</b> enough, if it starts in a lucky place'
            : 'plenty of bends: the boundary can wrap all the way round';
    }

    var pAcc = pill(pills), pLoss = pill(pills), pSteps = pill(pills), pNote = pill(pills, 'wide');

    function run() {
      if (running) return;
      running = true; trainBtn.disabled = true;
      if (REDUCED) {
        while (steps < MAXS) { trainStep(); if (steps % 6 === 0) hist.push(evaluate().loss); }
        running = false; trainBtn.disabled = false; draw();
        return;
      }
      (function frame() {
        if (steps >= MAXS) { running = false; trainBtn.disabled = false; draw(); return; }
        for (var k = 0; k < 4; k++) { trainStep(); if (steps % 3 === 0) hist.push(evaluate().loss); }
        draw();
        requestAnimationFrame(frame);
      })();
    }

    var trainBtn = button(btns, 'Train it', false, run);
    button(btns, 'One step', true, function () {
      if (running) return;
      trainStep(); hist.push(evaluate().loss); draw();
    });
    button(btns, 'New random start', true, function () {
      if (running) return;
      seed += 13; init(); draw();
    });
    var lineBtn = button(btns, 'Show each neuron’s line', true, function () {
      showLines = !showLines;
      lineBtn.textContent = showLines ? 'Hide the neurons’ lines' : 'Show each neuron’s line';
      draw();
    });

    seg(btns2, [{ id: '2', label: '2 neurons' }, { id: '3', label: '3' }, { id: '4', label: '4' },
      { id: '6', label: '6' }], '4', function (id) {
      if (running) return;
      H = +id; init(); draw();
    });
    seg(btns2, [{ id: 'relu', label: 'ReLU' }, { id: 'tanh', label: 'Tanh' },
      { id: 'none', label: 'No bend' }], 'relu', function (id) {
      if (running) return;
      act = id; init(); draw();
    });

    svg.style.cursor = 'crosshair';
    onDrag(svg, function (ev) {
      var q = local(svg, ev);
      if (!g.inside(q[0], q[1])) return;
      probe = [clamp(g.ix(q[0]), 0, 10), clamp(g.iy(q[1]), 0, 10)];
      draw();
    });

    init();
    draw();
  }

  /* ---------- boot ---------- */
  function boot() {
    figData(); figWarp(); figStack(); figFold();
    figCost(); figDescent(); figBackprop(); figNet();
    [].forEach.call(document.querySelectorAll('.lb-scroll'), function (box) {
      var tip = document.createElement('div');
      tip.className = 'lb-swipe';
      tip.textContent = '↔ swipe the figure to see all of it';
      box.parentNode.insertBefore(tip, box.nextSibling);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
