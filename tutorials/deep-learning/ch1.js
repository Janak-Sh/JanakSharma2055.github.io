/* ============================================================
   Deep Learning · Chapter 1: interactive figures
   Plain ES5-ish, no dependencies. Every figure is inline SVG, and
   every colour is a CSS custom property applied through a style
   attribute, so light/dark switching needs no redraw.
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
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches;

  /* ---------- maths ---------- */
  function sigmoid(z) { return 1 / (1 + Math.exp(-z)); }
  function relu(z) { return z > 0 ? z : 0; }

  /* On a phone the stage overflows its scroller; a touch there must scroll it, not drag
     the figure. Mouse and pen always drag. */
  function dragAllowed(svg, ev) {
    if (ev.pointerType !== 'touch') return true;
    var box = svg.parentNode;
    return !(box && box.scrollWidth > box.clientWidth + 4);
  }

  /* ---------- slider factory ---------- */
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

  /* ---------- shared plot frame (data units 0..10 on both axes) ---------- */
  function plotFrame(svg, o) {
    var L = o.left, R = o.right, T = o.top, B = o.bottom, D = o.dom || 10;
    var g = {
      sx: function (v) { return L + (v / D) * (R - L); },
      sy: function (v) { return B - (v / D) * (B - T); },
      ix: function (px) { return ((px - L) / (R - L)) * D; },
      iy: function (py) { return ((B - py) / (B - T)) * D; },
      L: L, R: R, T: T, B: B
    };
    // clip so shaded half-planes never spill out of the axes
    var defs = E('defs', null, svg);
    var cp = E('clipPath', { id: o.clipId }, defs);
    E('rect', { x: L, y: T, width: R - L, height: B - T }, cp);

    E('rect', { x: L, y: T, width: R - L, height: B - T, rx: 6,
      style: 'fill:var(--surface)' }, svg);

    var grid = E('g', null, svg);
    for (var v = 0; v <= D; v += 2) {
      E('line', { x1: g.sx(v), y1: T, x2: g.sx(v), y2: B, class: 'grid' }, grid);
      E('line', { x1: L, y1: g.sy(v), x2: R, y2: g.sy(v), class: 'grid' }, grid);
      TX(svg, g.sx(v), B + 17, String(v), { size: 10, anchor: 'middle', cls: 'mono' });
      if (v > 0) TX(svg, L - 9, g.sy(v) + 3.5, String(v), { size: 10, anchor: 'end', cls: 'mono' });
    }
    E('rect', { x: L, y: T, width: R - L, height: B - T, rx: 6, fill: 'none',
      style: 'stroke:var(--hair)', 'stroke-width': 1 }, svg);

    TX(svg, (L + R) / 2, B + 38, o.xlabel, { size: 11.5, anchor: 'middle', weight: 600, cls: 'ink' });
    var yl = TX(svg, 20, (T + B) / 2, o.ylabel, { size: 11.5, anchor: 'middle', weight: 600, cls: 'ink' });
    yl.setAttribute('transform', 'rotate(-90 20 ' + ((T + B) / 2) + ')');

    g.clip = 'url(#' + o.clipId + ')';
    return g;
  }

  /* Half-plane polygon for w1*x + w2*y + b > 0, in data coords, as a big quad. */
  function halfPlane(w1, w2, b, g, flip) {
    var L2 = w1 * w1 + w2 * w2;
    if (L2 < 1e-9) return null;
    var L = Math.sqrt(L2);
    var ux = (flip ? -w1 : w1) / L, uy = (flip ? -w2 : w2) / L;   // unit normal, toward "fires"
    var ax = -w2 / L, ay = w1 / L;                                 // unit vector along the line
    var px = (-b * w1) / L2, py = (-b * w2) / L2;                  // point on the line
    var S = 60;
    var pts = [
      [px + ax * S, py + ay * S],
      [px - ax * S, py - ay * S],
      [px - ax * S + ux * S, py - ay * S + uy * S],
      [px + ax * S + ux * S, py + ay * S + uy * S]
    ];
    return pts.map(function (p) { return g.sx(p[0]) + ',' + g.sy(p[1]); }).join(' ');
  }

  /* Endpoints of the line clipped to the data box, for drawing + labelling. */
  function lineEnds(w1, w2, b, D) {
    var hits = [], i;
    var edges = [
      [0, null], [D, null], [null, 0], [null, D]  // x=0, x=D, y=0, y=D
    ];
    for (i = 0; i < edges.length; i++) {
      var e = edges[i];
      if (e[0] !== null) {
        if (Math.abs(w2) < 1e-9) continue;
        var y = -(w1 * e[0] + b) / w2;
        if (y >= -1e-6 && y <= D + 1e-6) hits.push([e[0], clamp(y, 0, D)]);
      } else {
        if (Math.abs(w1) < 1e-9) continue;
        var x = -(w2 * e[1] + b) / w1;
        if (x >= -1e-6 && x <= D + 1e-6) hits.push([clamp(x, 0, D), e[1]]);
      }
    }
    if (hits.length < 2) return null;
    // pick the two furthest apart (handles corner double-hits)
    var best = null, bd = -1;
    for (i = 0; i < hits.length; i++) for (var j = i + 1; j < hits.length; j++) {
      var d = Math.hypot(hits[i][0] - hits[j][0], hits[i][1] - hits[j][1]);
      if (d > bd) { bd = d; best = [hits[i], hits[j]]; }
    }
    return bd < 1e-6 ? null : best;
  }

  function drawPoints(layer, pts, g, predict) {
    clear(layer);
    var wrong = 0;
    pts.forEach(function (p) {
      var x = g.sx(p[0]), y = g.sy(p[1]), pass = p[2] === 1;
      var col = pass ? 'var(--lb-c1)' : 'var(--lb-c3)';
      if (predict) {
        var got = predict(p[0], p[1]);
        if (got !== p[2]) {
          wrong++;
          E('circle', { cx: x, cy: y, r: 10.5, fill: 'none', 'stroke-width': 1.6,
            'stroke-dasharray': '3 3', style: 'stroke:var(--ink);opacity:.6' }, layer);
        }
      }
      if (pass) {
        E('circle', { cx: x, cy: y, r: 5.4, style: 'fill:' + col + ';stroke:var(--surface)', 'stroke-width': 1.4 }, layer);
      } else {
        E('path', {
          d: 'M' + x + ',' + (y - 6.2) + 'L' + (x + 5.9) + ',' + (y + 4.6) + 'L' + (x - 5.9) + ',' + (y + 4.6) + 'Z',
          style: 'fill:' + col + ';stroke:var(--surface)', 'stroke-width': 1.4
        }, layer);
      }
    });
    return wrong;
  }

  /* ============================================================
     DATA: two small hand-checked sets of 46 / 48 students.
     [hours studied, hours slept, 1 = passed]
     ============================================================ */
  var D_LINE = [[5.7,8,1],[8.9,3.2,1],[7.2,7.4,1],[8.1,7.3,1],[7.5,8.6,1],[2.9,6.7,0],[3.4,5.5,0],[8.6,7.8,1],[5.2,9.3,1],[6.6,7.2,1],[4.8,8.6,1],[3.6,5.6,0],[8,4,1],[8.4,7.8,1],[8.2,5.6,1],[4,4.3,0],[6.3,3.7,0],[0.8,4.7,0],[1.6,5.5,0],[5.8,7.1,1],[3,5.5,0],[6.5,8,1],[6.5,5.8,1],[5.4,3.2,0],[2,5.3,0],[1,3.4,0],[9,6.8,1],[8.2,5.4,1],[2.9,7.3,0],[7.8,5,1],[7.1,7,1],[2.7,3.4,0],[7,8,1],[4.7,6.2,0],[7.1,7.9,1],[7.8,7.9,1],[2.8,6.4,0],[5.6,3.3,0],[6.8,8,1],[4.6,6.7,0],[7.3,7.4,1],[1.5,6.1,0],[2.1,4.3,0],[0.6,5.6,0],[3.4,3.6,0],[7.8,5.1,1]];

  var D_BAND = [[1.7,5,0],[2.1,5.7,0],[0.6,8,0],[5.6,9.4,1],[6.7,3.1,1],[8.6,6,0],[6.9,8.6,1],[5.2,6.7,1],[1.5,5.4,0],[3.5,7.1,1],[4.6,4.3,1],[8.9,4.7,0],[6.7,6.6,1],[6,7.3,1],[8.2,4,0],[5.3,6.1,1],[6,5.2,1],[1.5,8.9,0],[1.4,5.6,0],[2.3,3,0],[4.4,8.4,1],[2.2,7.4,0],[2.1,7.9,0],[3.9,4.9,1],[4.3,3.8,1],[2,4.1,0],[5.1,3.1,1],[7.8,6.2,0],[6.2,7,1],[6.8,5.4,1],[2.3,3.6,0],[9.1,8,0],[7.8,5.8,0],[6.3,9,1],[1.1,8.2,0],[4.9,6.7,1],[7.8,8.9,0],[8.8,9.4,0],[8.6,7.3,0],[0.6,5.9,0],[1.7,6.3,0],[4.7,4.4,1],[1.9,5.4,0],[1.5,9.4,0],[8.7,5,0],[8.3,7.5,0],[1.1,4.9,0],[3.3,6.3,1]];

  /* ============================================================
     FIGURE 1: the neuron itself, with every knob exposed
     ============================================================ */
  function figNeuron() {
    var host = $('w-neuron'); if (!host) return;
    var svg = host.querySelector('svg.lb-stage');
    var ctrls = host.querySelector('.lb-ctrls');
    var btns = host.querySelector('.lb-btns');
    var calc = host.querySelector('.lb-calc');

    // the bias sits low and to the right so its caption clears the x₂ node above it
    var IN1 = { x: 96, y: 84 }, IN2 = { x: 96, y: 216 }, BIAS = { x: 252, y: 318 };
    var SUM = { x: 388, y: 150 }, ACT = { x: 546, y: 150 }, OUT = { x: 690, y: 150 };

    // static scaffolding drawn once; live parts get ids and are updated in place
    var wires = E('g', null, svg);
    var nodes = E('g', null, svg);
    var live = {};

    function wire(from, to, id) {
      // control offset scales with the span, otherwise short wires curl back on themselves
      var cdx = Math.max(38, Math.abs(to.x - from.x) * 0.5);
      var d = 'M' + from.x + ',' + from.y + ' C' + (from.x + cdx) + ',' + from.y +
              ' ' + (to.x - cdx) + ',' + to.y + ' ' + to.x + ',' + to.y;
      var base = E('path', { d: d, fill: 'none', 'stroke-linecap': 'round' }, wires);
      var flow = E('path', { d: d, fill: 'none', class: 'lb-flow', 'stroke-linecap': 'round' }, wires);
      live[id] = { base: base, flow: flow, mid: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - 4 } };
      return live[id];
    }

    var w1w = wire({ x: IN1.x + 38, y: IN1.y }, { x: SUM.x - 42, y: SUM.y - 26 }, 'w1');
    var w2w = wire({ x: IN2.x + 38, y: IN2.y }, { x: SUM.x - 42, y: SUM.y + 26 }, 'w2');
    var bw  = wire({ x: BIAS.x + 34, y: BIAS.y }, { x: SUM.x - 30, y: SUM.y + 40 }, 'b');

    // Σ → f → output arrows
    [[SUM.x + 42, ACT.x - 48], [ACT.x + 48, OUT.x - 40]].forEach(function (p) {
      E('path', { d: 'M' + p[0] + ',' + SUM.y + 'H' + (p[1] - 7), fill: 'none',
        style: 'stroke:var(--hair)', 'stroke-width': 2 }, wires);
      E('path', { d: 'M' + (p[1] - 11) + ',' + (SUM.y - 4.5) + 'l5,4.5l-5,4.5z',
        style: 'fill:var(--muted)' }, wires);
    });

    function node(c, r, label, sub) {
      var g = E('g', null, nodes);
      E('circle', { cx: c.x, cy: c.y, r: r,
        style: 'fill:var(--surface);stroke:var(--hair)', 'stroke-width': 1.6 }, g);
      if (label) TX(g, c.x, c.y - r - 12, label, { size: 11, anchor: 'middle', weight: 600, cls: 'ink' });
      if (sub) TX(g, c.x, c.y - r - 27, sub, { size: 9.5, anchor: 'middle', cls: 'mono' });
      return g;
    }

    node(IN1, 38, 'hours studied', 'INPUT x₁');
    node(IN2, 38, 'hours slept', 'INPUT x₂');
    node(BIAS, 34, null, null);
    TX(svg, BIAS.x, BIAS.y - 48, 'bias', { size: 11, anchor: 'middle', weight: 600, cls: 'ink' });
    TX(svg, BIAS.x, BIAS.y - 63, 'THE BAR TO CLEAR', { size: 9.5, anchor: 'middle', cls: 'mono' });

    live.x1 = TX(svg, IN1.x, IN1.y + 6, '', { size: 19, anchor: 'middle', weight: 600, cls: 'mono ink' });
    live.x2 = TX(svg, IN2.x, IN2.y + 6, '', { size: 19, anchor: 'middle', weight: 600, cls: 'mono ink' });
    live.bv = TX(svg, BIAS.x, BIAS.y + 6, '', { size: 17, anchor: 'middle', weight: 600, cls: 'mono ink' });

    // Σ node
    node(SUM, 42, 'add it all up', 'STEP 1');
    TX(svg, SUM.x, SUM.y + 9, 'Σ', { size: 30, anchor: 'middle', weight: 600, cls: 'ink' });
    live.z = TX(svg, SUM.x, SUM.y + 66, '', { size: 12.5, anchor: 'middle', weight: 600, cls: 'mono' });

    // f node: a box holding a little sigmoid sparkline
    var fg = E('g', null, nodes);
    E('rect', { x: ACT.x - 48, y: ACT.y - 40, width: 96, height: 80, rx: 13,
      style: 'fill:var(--surface);stroke:var(--hair)', 'stroke-width': 1.6 }, fg);
    var spark = 'M';
    for (var i = 0; i <= 28; i++) {
      var zz = -6 + (12 * i) / 28;
      spark += (i ? 'L' : '') + (ACT.x - 33 + (i / 28) * 66) + ',' + (ACT.y + 20 - sigmoid(zz) * 40);
    }
    E('path', { d: spark, fill: 'none', style: 'stroke:var(--accent)', 'stroke-width': 2.2,
      'stroke-linejoin': 'round' }, fg);
    TX(svg, ACT.x, ACT.y - 52, 'squash it to 0–1', { size: 11, anchor: 'middle', weight: 600, cls: 'ink' });
    TX(svg, ACT.x, ACT.y - 67, 'STEP 2 · SIGMOID', { size: 9.5, anchor: 'middle', cls: 'mono' });

    // output
    live.outCircle = E('circle', { cx: OUT.x, cy: OUT.y, r: 40,
      style: 'fill:var(--surface);stroke:var(--hair)', 'stroke-width': 2 }, nodes);
    TX(svg, OUT.x, OUT.y - 52, 'the answer', { size: 11, anchor: 'middle', weight: 600, cls: 'ink' });
    TX(svg, OUT.x, OUT.y - 67, 'OUTPUT y', { size: 9.5, anchor: 'middle', cls: 'mono' });
    live.out = TX(svg, OUT.x, OUT.y + 7, '', { size: 20, anchor: 'middle', weight: 700, cls: 'mono' });
    live.verdict = TX(svg, OUT.x, OUT.y + 62, '', { size: 12, anchor: 'middle', weight: 700, cls: 'mono' });

    // labels that ride on the wires
    // .halo knocks the card background out behind the glyphs, so a label can sit on its wire
    // both labels sit ABOVE the wire; straddling it puts glyphs under the stroke
    live.w1lab = TX(svg, w1w.mid.x, w1w.mid.y - 38, '', { size: 11.5, anchor: 'middle', weight: 600, cls: 'mono halo' });
    live.w1mul = TX(svg, w1w.mid.x, w1w.mid.y - 20, '', { size: 10.5, anchor: 'middle', cls: 'mono halo' });
    live.w2lab = TX(svg, w2w.mid.x, w2w.mid.y - 38, '', { size: 11.5, anchor: 'middle', weight: 600, cls: 'mono halo' });
    live.w2mul = TX(svg, w2w.mid.x, w2w.mid.y - 20, '', { size: 10.5, anchor: 'middle', cls: 'mono halo' });

    var S = {};
    function draw() {
      var x1 = S.x1.get(), x2 = S.x2.get(), w1 = S.w1.get(), w2 = S.w2.get(), b = S.b.get();
      var a = w1 * x1, c = w2 * x2, z = a + c + b, y = sigmoid(z);

      live.x1.textContent = fx(x1, 1);
      live.x2.textContent = fx(x2, 1);
      live.bv.textContent = fx(b, 1);

      function paint(o, w, val) {
        var col = w >= 0 ? 'var(--lb-c1)' : 'var(--lb-c3)';
        var width = 1.4 + Math.min(Math.abs(w), 2.5) * 3.1;
        o.base.setAttribute('stroke-width', width);
        o.base.setAttribute('style', 'stroke:' + col + ';opacity:' + (0.28 + Math.min(Math.abs(w), 2.5) * 0.24));
        o.flow.setAttribute('stroke-width', Math.max(1.5, width * 0.42));
        // signal actually travelling = |w*x|; nothing flowing when it is ~0
        var mag = Math.min(Math.abs(val) / 6, 1);
        o.flow.setAttribute('style', 'stroke:' + col + ';opacity:' + (mag * 0.95) +
          ';animation-duration:' + (2.2 - mag * 1.6).toFixed(2) + 's');
      }
      paint(live.w1, w1, a);
      paint(live.w2, w2, c);
      paint(live.b, b >= 0 ? 1 : -1, b);

      live.w1lab.textContent = 'w₁ = ' + fx(w1);
      live.w1lab.setAttribute('style', 'fill:' + (w1 >= 0 ? 'var(--lb-c1)' : 'var(--lb-c3)'));
      live.w1mul.textContent = fx(w1) + ' × ' + fx(x1, 1) + ' = ' + fx(a);
      live.w2lab.textContent = 'w₂ = ' + fx(w2);
      live.w2lab.setAttribute('style', 'fill:' + (w2 >= 0 ? 'var(--lb-c1)' : 'var(--lb-c3)'));
      live.w2mul.textContent = fx(w2) + ' × ' + fx(x2, 1) + ' = ' + fx(c);

      live.z.textContent = 'z = ' + fx(z);
      live.z.setAttribute('style', 'fill:var(--ink)');

      var col = y >= 0.5 ? 'var(--lb-c1)' : 'var(--lb-c3)';
      live.out.textContent = fx(y);
      live.out.setAttribute('style', 'fill:' + col);
      live.outCircle.setAttribute('style', 'fill:var(--surface);stroke:' + col);
      live.outCircle.setAttribute('stroke-width', 2 + Math.abs(y - 0.5) * 4);
      live.verdict.textContent = y >= 0.5 ? 'PASS' : 'FAIL';
      live.verdict.setAttribute('style', 'fill:' + col);

      // kept under ~31 characters a line so it fits a phone without sideways scrolling
      var pad = function (s, n) { s = String(s); while (s.length < n) s = ' ' + s; return s; };
      calc.innerHTML =
        '<div>studied  ' + pad(fx(x1, 1), 4) + ' × w₁ <b>' + pad(fx(w1), 5) + '</b> = <b>' + pad(fx(a), 7) + '</b></div>' +
        '<div>slept    ' + pad(fx(x2, 1), 4) + ' × w₂ <b>' + pad(fx(w2), 5) + '</b> = <b>' + pad(fx(c), 7) + '</b></div>' +
        '<div>bias                 = <b>' + pad(fx(b), 7) + '</b></div>' +
        '<div style="border-top:1px solid var(--hair);margin:5px 0"></div>' +
        '<div>total <span class="k">z</span>              = <b>' + pad(fx(z), 7) + '</b></div>' +
        '<div>sigmoid(<span class="k">z</span>)           = <b>' + pad(fx(y), 7) + '</b></div>' +
        '<div>→ <b style="color:' + (y >= 0.5 ? 'var(--lb-c1)' : 'var(--lb-c3)') + '">' +
          (y >= 0.5 ? 'pass' : 'fail') + '</b>, ' + Math.round(Math.max(y, 1 - y) * 100) + '% sure</div>';
    }

    S.x1 = slider(ctrls, { label: 'hours studied x₁', min: 0, max: 10, step: 0.1, value: 6,
      fmt: function (v) { return fx(v, 1); }, on: draw });
    S.x2 = slider(ctrls, { label: 'hours slept x₂', min: 0, max: 10, step: 0.1, value: 7,
      fmt: function (v) { return fx(v, 1); }, on: draw });
    S.w1 = slider(ctrls, { label: 'weight w₁', min: -2.5, max: 2.5, step: 0.05, value: 1,
      cls: 'is-c1', fmt: function (v) { return fx(v); }, on: draw });
    S.w2 = slider(ctrls, { label: 'weight w₂', min: -2.5, max: 2.5, step: 0.05, value: 0.6,
      cls: 'is-c1', fmt: function (v) { return fx(v); }, on: draw });
    S.b = slider(ctrls, { label: 'bias b', min: -14, max: 6, step: 0.1, value: -9,
      fmt: function (v) { return fx(v, 1); }, on: draw });

    function preset(x1, x2) { S.x1.set(x1, true); S.x2.set(x2, true); draw(); }
    button(btns, 'Crammed, never slept', true, function () { preset(9.2, 3.1); });
    button(btns, 'Well rested, never studied', true, function () { preset(1.4, 9); });
    button(btns, 'Balanced', true, function () { preset(6, 7); });
    button(btns, 'Ignore sleep entirely', true, function () { S.w2.set(0, true); draw(); });

    draw();
  }

  /* ============================================================
     FIGURE 2: weights + bias ARE a line, and the line can be learnt
     ============================================================ */
  function figLine() {
    // NB: the legend above the plot contains its own <svg>, so select the stage explicitly
    var host = $('w-line'); if (!host) return;
    var svg = host.querySelector('svg.lb-stage');
    var ctrls = host.querySelector('.lb-ctrls');
    var btns = host.querySelector('.lb-btns');
    var pills = host.querySelector('.lb-pills');

    var g = plotFrame(svg, { left: 66, right: 726, top: 22, bottom: 362, clipId: 'clip-line',
      xlabel: 'hours studied', ylabel: 'hours slept' });

    var shade = E('g', { 'clip-path': g.clip }, svg);
    var lineG = E('g', { 'clip-path': g.clip }, svg);
    var ptsG = E('g', null, svg);

    var pAcc = pill(pills), pWrong = pill(pills), pLoss = pill(pills), pEq = pill(pills, 'wide');

    var mode = 'hard', S = {}, training = false;

    function draw() {
      var w1 = S.w1.get(), w2 = S.w2.get(), b = S.b.get();
      clear(shade); clear(lineG);

      if (mode === 'hard') {
        var pos = halfPlane(w1, w2, b, g, false), neg = halfPlane(w1, w2, b, g, true);
        if (pos) E('polygon', { points: pos, style: 'fill:var(--lb-c1);opacity:.13' }, shade);
        if (neg) E('polygon', { points: neg, style: 'fill:var(--lb-c3);opacity:.13' }, shade);
      } else {
        var L = Math.hypot(w1, w2);
        if (L > 1e-6) {
          var ux = w1 / L, uy = w2 / L;
          var cx = (-b * w1) / (L * L), cy = (-b * w2) / (L * L);
          var span = 6 / L;
          var defs = E('defs', null, shade);
          var gid = 'grad-line';
          var lg = E('linearGradient', { id: gid, gradientUnits: 'userSpaceOnUse',
            x1: g.sx(cx - ux * span), y1: g.sy(cy - uy * span),
            x2: g.sx(cx + ux * span), y2: g.sy(cy + uy * span) }, defs);
          for (var i = 0; i <= 12; i++) {
            var t = i / 12, s = sigmoid(-6 + 12 * t);
            E('stop', { offset: (t * 100) + '%',
              style: 'stop-color:' + (s >= 0.5 ? 'var(--lb-c1)' : 'var(--lb-c3)') +
                     ';stop-opacity:' + (Math.abs(2 * s - 1) * 0.34).toFixed(3) }, lg);
          }
          E('rect', { x: g.L, y: g.T, width: g.R - g.L, height: g.B - g.T,
            style: 'fill:url(#' + gid + ')' }, shade);
        }
      }

      var ends = lineEnds(w1, w2, b, 10);
      if (ends) {
        E('line', { x1: g.sx(ends[0][0]), y1: g.sy(ends[0][1]),
          x2: g.sx(ends[1][0]), y2: g.sy(ends[1][1]),
          style: 'stroke:var(--ink)', 'stroke-width': 2.4, 'stroke-linecap': 'round' }, lineG);
      }

      var wrong = drawPoints(ptsG, D_LINE, g, function (x, y) {
        return w1 * x + w2 * y + b > 0 ? 1 : 0;
      });

      var loss = 0;
      D_LINE.forEach(function (p) {
        var yh = clamp(sigmoid(w1 * p[0] + w2 * p[1] + b), 1e-7, 1 - 1e-7);
        loss += -(p[2] * Math.log(yh) + (1 - p[2]) * Math.log(1 - yh));
      });
      loss /= D_LINE.length;

      var acc = Math.round(((D_LINE.length - wrong) / D_LINE.length) * 1000) / 10;
      pAcc.className = 'lb-pill ' + (acc >= 95 ? 'good' : acc >= 80 ? '' : 'warn');
      pAcc.innerHTML = 'correct <b>' + acc.toFixed(1) + '%</b>';
      pWrong.innerHTML = 'got wrong <b>' + wrong + '</b> of ' + D_LINE.length;
      pLoss.innerHTML = 'loss <b>' + fx(loss, 3) + '</b>';
      var sgn = function (v, dp) { return (v < 0 ? ' − ' : ' + ') + fx(Math.abs(v), dp); };
      pEq.innerHTML = 'the line: <b>' + fx(w1) + '·studied' + sgn(w2) + '·slept' + sgn(b, 1) + ' = 0</b>';
    }

    S.w1 = slider(ctrls, { label: 'weight w₁ · studied', min: -2.5, max: 2.5, step: 0.01, value: 0.15,
      cls: 'is-c1', fmt: function (v) { return fx(v); }, on: draw });
    S.w2 = slider(ctrls, { label: 'weight w₂ · slept', min: -2.5, max: 2.5, step: 0.01, value: -0.3,
      cls: 'is-c1', fmt: function (v) { return fx(v); }, on: draw });
    S.b = slider(ctrls, { label: 'bias b', min: -16, max: 16, step: 0.05, value: 0.4,
      fmt: function (v) { return fx(v, 1); }, on: draw });

    /* drag inside the plot to slide the boundary under the pointer */
    svg.style.cursor = 'crosshair';
    var dragging = false;
    function moveTo(ev) {
      var r = svg.getBoundingClientRect();
      var vb = svg.viewBox.baseVal;
      var px = ((ev.clientX - r.left) / r.width) * vb.width;
      var py = ((ev.clientY - r.top) / r.height) * vb.height;
      if (px < g.L || px > g.R || py < g.T || py > g.B) return;
      var dx = g.ix(px), dy = g.iy(py);
      S.b.set(-(S.w1.get() * dx + S.w2.get() * dy), true);
      draw();
    }
    svg.addEventListener('pointerdown', function (ev) {
      if (training || !dragAllowed(svg, ev)) return;
      dragging = true; svg.setPointerCapture(ev.pointerId); moveTo(ev); ev.preventDefault();
    });
    svg.addEventListener('pointermove', function (ev) { if (dragging) moveTo(ev); });
    svg.addEventListener('pointerup', function (ev) {
      dragging = false;
      try { svg.releasePointerCapture(ev.pointerId); } catch (e) {}
    });

    /* gradient descent, animated */
    var trainBtn = button(btns, 'Train it for me', false, function () {
      if (training) return;
      training = true; trainBtn.disabled = true; resetBtn.disabled = true;
      var w1 = S.w1.get(), w2 = S.w2.get(), b = S.b.get();
      var LR = 0.45, TOTAL = 800, done = 0;

      function step(n) {
        for (var k = 0; k < n; k++) {
          var g1 = 0, g2 = 0, gb = 0;
          for (var i = 0; i < D_LINE.length; i++) {
            var p = D_LINE[i];
            var e = sigmoid(w1 * p[0] + w2 * p[1] + b) - p[2];
            g1 += e * p[0]; g2 += e * p[1]; gb += e;
          }
          var m = D_LINE.length;
          w1 -= (LR * g1) / m; w2 -= (LR * g2) / m; b -= (LR * gb) / m;
        }
        done += n;
        S.w1.set(w1, true); S.w2.set(w2, true); S.b.set(b, true);
        draw();
      }

      if (REDUCED) {
        step(TOTAL);
        training = false; trainBtn.disabled = false; resetBtn.disabled = false;
        return;
      }
      (function frame() {
        if (done >= TOTAL) {
          training = false; trainBtn.disabled = false; resetBtn.disabled = false;
          return;
        }
        step(Math.min(7, TOTAL - done));
        requestAnimationFrame(frame);
      })();
    });

    var resetBtn = button(btns, 'Start over', true, function () {
      if (training) return;
      S.w1.set(0.15, true); S.w2.set(-0.3, true); S.b.set(0.4, true); draw();
    });

    seg(btns, [{ id: 'hard', label: 'Yes / no' }, { id: 'soft', label: 'How sure' }], 'hard',
      function (id) { mode = id; draw(); });

    draw();
  }

  /* ============================================================
     FIGURE 3: the activation function, up close
     ============================================================ */
  function figAct() {
    var host = $('w-act'); if (!host) return;
    var svg = host.querySelector('svg.lb-stage');
    var btns = host.querySelector('.lb-btns');
    var pills = host.querySelector('.lb-pills');
    var note = host.querySelector('.lb-note');

    var L = 62, R = 722, T = 26, B = 252;
    var ZMIN = -6, ZMAX = 6;

    var FNS = {
      step: { label: 'Step', f: function (z) { return z > 0 ? 1 : 0; }, lo: -0.35, hi: 1.35,
        note: '<b>Step, the original 1943 neuron.</b> It fires or it doesn’t, with nothing in between. ' +
              'That sounds decisive, but it makes learning nearly impossible. Nudge a weight a little and the ' +
              'output doesn’t move at all, until it suddenly flips. Nothing tells you which way to nudge.' },
      sigmoid: { label: 'Sigmoid', f: sigmoid, lo: -0.35, hi: 1.35,
        note: '<b>Sigmoid, the step function with the corner rounded off.</b> It squashes any number into ' +
              '0 to 1, so the output reads naturally as a probability. Because it slopes, a small nudge to a ' +
              'weight makes a small change in the answer, and that slope is what training follows downhill.' },
      tanh: { label: 'Tanh', f: Math.tanh, lo: -1.35, hi: 1.35,
        note: '<b>Tanh, sigmoid recentred on zero.</b> Same S shape, but the output runs from −1 to 1, so a ' +
              'negative input gives a negative output. That symmetry keeps signals from drifting upward as they ' +
              'pass through many layers, which is why it beat sigmoid inside deep networks for years.' },
      relu: { label: 'ReLU', f: relu, lo: -0.6, hi: 6.4,
        note: '<b>ReLU, about as simple as it gets, and the modern default.</b> Negative in, zero out. ' +
              'Positive in, unchanged out. It’s one comparison, so it’s fast, and unlike the S curves it never ' +
              'flattens out for large positive inputs. That’s what let networks get deep.' }
    };

    var cur = 'sigmoid', probe = 1.3;
    var plot = E('g', null, svg);
    var pVal = pill(pills), pShape = pill(pills, 'wide');

    function sx(z) { return L + ((z - ZMIN) / (ZMAX - ZMIN)) * (R - L); }
    function ix(px) { return ZMIN + ((px - L) / (R - L)) * (ZMAX - ZMIN); }

    function draw() {
      clear(plot);
      var F = FNS[cur];
      var sy = function (v) { return B - ((v - F.lo) / (F.hi - F.lo)) * (B - T); };

      E('rect', { x: L, y: T, width: R - L, height: B - T, rx: 6,
        style: 'fill:var(--surface)' }, plot);

      // gridlines + ticks
      for (var z = ZMIN; z <= ZMAX; z += 2) {
        E('line', { x1: sx(z), y1: T, x2: sx(z), y2: B, class: 'grid' }, plot);
        TX(plot, sx(z), B + 17, String(z), { size: 10, anchor: 'middle', cls: 'mono' });
      }
      var ticks = cur === 'relu' ? [0, 2, 4, 6] : F.lo < -0.5 ? [-1, 0, 1] : [0, 0.5, 1];
      ticks.forEach(function (v) {
        E('line', { x1: L, y1: sy(v), x2: R, y2: sy(v), class: 'grid' }, plot);
        TX(plot, L - 9, sy(v) + 3.5, String(v), { size: 10, anchor: 'end', cls: 'mono' });
      });
      // zero axes
      E('line', { x1: sx(0), y1: T, x2: sx(0), y2: B, class: 'axis' }, plot);
      if (F.lo < 0) E('line', { x1: L, y1: sy(0), x2: R, y2: sy(0), class: 'axis' }, plot);

      // the curve (step drawn as two segments so it does not smear a diagonal)
      if (cur === 'step') {
        E('path', { d: 'M' + L + ',' + sy(0) + 'H' + sx(0), fill: 'none',
          style: 'stroke:var(--accent)', 'stroke-width': 2.8, 'stroke-linecap': 'round' }, plot);
        E('path', { d: 'M' + sx(0) + ',' + sy(1) + 'H' + R, fill: 'none',
          style: 'stroke:var(--accent)', 'stroke-width': 2.8, 'stroke-linecap': 'round' }, plot);
        E('line', { x1: sx(0), y1: sy(0), x2: sx(0), y2: sy(1),
          style: 'stroke:var(--accent);opacity:.32', 'stroke-width': 2,
          'stroke-dasharray': '4 4' }, plot);
      } else {
        var d = '';
        for (var i = 0; i <= 240; i++) {
          var zz = ZMIN + ((ZMAX - ZMIN) * i) / 240;
          d += (i ? 'L' : 'M') + sx(zz) + ',' + sy(F.f(zz));
        }
        E('path', { d: d, fill: 'none', style: 'stroke:var(--accent)', 'stroke-width': 2.8,
          'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, plot);
      }

      // draggable probe
      var out = F.f(probe);
      E('line', { x1: sx(probe), y1: T, x2: sx(probe), y2: B,
        style: 'stroke:var(--ink);opacity:.45', 'stroke-width': 1.4, 'stroke-dasharray': '4 4' }, plot);
      E('line', { x1: L, y1: sy(out), x2: sx(probe), y2: sy(out),
        style: 'stroke:var(--ink);opacity:.28', 'stroke-width': 1.4, 'stroke-dasharray': '4 4' }, plot);
      E('circle', { cx: sx(probe), cy: sy(out), r: 7,
        style: 'fill:var(--accent);stroke:var(--surface)', 'stroke-width': 2.5 }, plot);
      E('circle', { cx: sx(probe), cy: B, r: 8,
        style: 'fill:var(--ink);stroke:var(--surface);cursor:ew-resize', 'stroke-width': 2 }, plot);
      TX(plot, sx(probe), B + 34, 'drag', { size: 9.5, anchor: 'middle', cls: 'mono' });

      E('rect', { x: L, y: T, width: R - L, height: B - T, rx: 6, fill: 'none',
        style: 'stroke:var(--hair)', 'stroke-width': 1 }, plot);
      TX(plot, (L + R) / 2, B + 52, 'z, the weighted sum coming out of Σ',
        { size: 11.5, anchor: 'middle', weight: 600, cls: 'ink' });
      var yl = TX(plot, 18, (T + B) / 2, 'f(z), the neuron’s output',
        { size: 11.5, anchor: 'middle', weight: 600, cls: 'ink' });
      yl.setAttribute('transform', 'rotate(-90 18 ' + ((T + B) / 2) + ')');

      pVal.innerHTML = 'z = <b>' + fx(probe) + '</b> → f(z) = <b>' + fx(out) + '</b>';
      pShape.className = 'lb-pill wide ' + (cur === 'step' ? 'warn' : 'good');
      pShape.innerHTML = cur === 'step'
        ? 'slope here: <b>0</b>, nothing to learn from'
        : 'output range <b>' + (cur === 'relu' ? '0 → ∞' : cur === 'tanh' ? '−1 → 1' : '0 → 1') + '</b>';
      note.innerHTML = F.note;
    }

    var dragging = false;
    function moveTo(ev) {
      var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
      var px = ((ev.clientX - r.left) / r.width) * vb.width;
      probe = clamp(ix(px), ZMIN, ZMAX);
      draw();
    }
    svg.style.cursor = 'ew-resize';
    svg.addEventListener('pointerdown', function (ev) {
      if (!dragAllowed(svg, ev)) return;
      dragging = true; svg.setPointerCapture(ev.pointerId); moveTo(ev); ev.preventDefault();
    });
    svg.addEventListener('pointermove', function (ev) { if (dragging) moveTo(ev); });
    svg.addEventListener('pointerup', function (ev) {
      dragging = false;
      try { svg.releasePointerCapture(ev.pointerId); } catch (e) {}
    });

    seg(btns, [
      { id: 'step', label: 'Step' }, { id: 'sigmoid', label: 'Sigmoid' },
      { id: 'tanh', label: 'Tanh' }, { id: 'relu', label: 'ReLU' }
    ], 'sigmoid', function (id) { cur = id; draw(); });

    draw();
  }

  /* ============================================================
     FIGURE 4: where one neuron runs out of road, and what fixes it
     ============================================================ */
  function figBand() {
    var host = $('w-band'); if (!host) return;
    var svg = host.querySelector('svg.plot');
    var net = host.querySelector('svg.net');
    var ctrlsOne = host.querySelector('.ctrls-one');
    var ctrlsTwo = host.querySelector('.ctrls-two');
    var btns = host.querySelector('.lb-btns');
    var pills = host.querySelector('.lb-pills');

    var g = plotFrame(svg, { left: 66, right: 726, top: 22, bottom: 362, clipId: 'clip-band',
      xlabel: 'hours studied', ylabel: 'hours slept' });

    var shade = E('g', { 'clip-path': g.clip }, svg);
    var lineG = E('g', { 'clip-path': g.clip }, svg);
    var ptsG = E('g', null, svg);
    var probeG = E('g', null, svg);

    var pAcc = pill(pills), pWrong = pill(pills), pNote = pill(pills, 'wide');
    var mode = 'one';
    var probe = [5.0, 6.2];
    var S = {};

    /* geometry helper: a neuron given as direction (deg) + offset */
    function nrn(deg, off) {
      var t = (deg * Math.PI) / 180;
      return { w1: Math.cos(t), w2: Math.sin(t), b: -off };
    }
    function fires(n, x, y) { return n.w1 * x + n.w2 * y + n.b > 0 ? 1 : 0; }

    function current() {
      if (mode === 'one') return [{ w1: S.w1.get(), w2: S.w2.get(), b: S.b.get() }];
      return [nrn(S.dA.get(), S.oA.get()), nrn(S.dB.get(), S.oB.get())];
    }
    function predict(ns, x, y) {
      if (ns.length === 1) return fires(ns[0], x, y);
      return fires(ns[0], x, y) && fires(ns[1], x, y) ? 1 : 0;
    }

    function drawNet(ns) {
      clear(net);
      var IN = [[84, 58], [84, 126]], HID, OUT = [644, 92];
      HID = ns.length === 1 ? [[350, 92]] : [[350, 52], [350, 132]];
      var COL = ['var(--lb-c1)', 'var(--lb-c2)'];

      var fired = ns.map(function (n) { return fires(n, probe[0], probe[1]); });
      var out = predict(ns, probe[0], probe[1]);

      // edges
      IN.forEach(function (p) {
        HID.forEach(function (h, i) {
          E('path', { d: 'M' + (p[0] + 30) + ',' + p[1] + 'C' + (p[0] + 110) + ',' + p[1] +
            ' ' + (h[0] - 110) + ',' + h[1] + ' ' + (h[0] - 26) + ',' + h[1], fill: 'none',
            style: 'stroke:' + (fired[i] ? COL[i] : 'var(--hair)') + ';opacity:' + (fired[i] ? .75 : .55),
            'stroke-width': fired[i] ? 2.2 : 1.4 }, net);
        });
      });
      HID.forEach(function (h, i) {
        E('path', { d: 'M' + (h[0] + 26) + ',' + h[1] + 'C' + (h[0] + 110) + ',' + h[1] +
          ' ' + (OUT[0] - 110) + ',' + OUT[1] + ' ' + (OUT[0] - 30) + ',' + OUT[1], fill: 'none',
          style: 'stroke:' + (fired[i] ? COL[i] : 'var(--hair)') + ';opacity:' + (fired[i] ? .75 : .55),
          'stroke-width': fired[i] ? 2.2 : 1.4 }, net);
      });

      // input nodes
      [['studied', probe[0]], ['slept', probe[1]]].forEach(function (d, i) {
        E('circle', { cx: IN[i][0], cy: IN[i][1], r: 24,
          style: 'fill:var(--surface);stroke:var(--hair)', 'stroke-width': 1.6 }, net);
        TX(net, IN[i][0], IN[i][1] + 5, fx(d[1], 1), { size: 13, anchor: 'middle', weight: 600, cls: 'mono ink' });
        TX(net, IN[i][0] - 32, IN[i][1] + 4, d[0], { size: 10.5, anchor: 'end', weight: 600, cls: 'ink' });
      });

      // hidden neurons
      HID.forEach(function (h, i) {
        E('circle', { cx: h[0], cy: h[1], r: 26,
          style: 'fill:' + (fired[i] ? COL[i] : 'var(--surface)') + ';stroke:' +
            (fired[i] ? COL[i] : 'var(--hair)'), 'stroke-width': 2 }, net);
        TX(net, h[0], h[1] + 4.5, fired[i] ? '1' : '0',
          { size: 14, anchor: 'middle', weight: 700, cls: 'mono',
            style: 'fill:' + (fired[i] ? 'var(--surface)' : 'var(--muted)') });
        // with two neurons stacked, label A above and B below so nothing collides
        var ly = ns.length === 1 || i === 0 ? h[1] - 36 : h[1] + 44;
        TX(net, h[0], ly, ns.length === 1 ? 'the neuron' : 'neuron ' + (i ? 'B' : 'A'),
          { size: 10.5, anchor: 'middle', weight: 600, style: 'fill:' + COL[i] });
      });

      // output
      var oc = out ? 'var(--lb-c1)' : 'var(--lb-c3)';
      E('circle', { cx: OUT[0], cy: OUT[1], r: 28,
        style: 'fill:var(--surface);stroke:' + oc, 'stroke-width': 2.4 }, net);
      TX(net, OUT[0], OUT[1] + 5, out ? 'PASS' : 'FAIL',
        { size: 11.5, anchor: 'middle', weight: 700, cls: 'mono', style: 'fill:' + oc });
      TX(net, OUT[0], OUT[1] - 38, ns.length === 1 ? 'output' : 'output · fires only if both do',
        { size: 10.5, anchor: 'middle', weight: 600, cls: 'ink' });
    }

    function draw() {
      var ns = current();
      clear(shade); clear(lineG); clear(probeG);

      var COL = ['var(--lb-c1)', 'var(--lb-c2)'];
      ns.forEach(function (n, i) {
        var poly = halfPlane(n.w1, n.w2, n.b, g, false);
        if (poly) E('polygon', { points: poly,
          style: 'fill:' + COL[i] + ';opacity:' + (ns.length === 1 ? .13 : .17) }, shade);
        if (ns.length === 1) {
          var negp = halfPlane(n.w1, n.w2, n.b, g, true);
          if (negp) E('polygon', { points: negp, style: 'fill:var(--lb-c3);opacity:.13' }, shade);
        }
        var ends = lineEnds(n.w1, n.w2, n.b, 10);
        if (ends) {
          E('line', { x1: g.sx(ends[0][0]), y1: g.sy(ends[0][1]),
            x2: g.sx(ends[1][0]), y2: g.sy(ends[1][1]),
            style: 'stroke:' + (ns.length === 1 ? 'var(--ink)' : COL[i]), 'stroke-width': 2.4,
            'stroke-linecap': 'round' }, lineG);
        }
      });

      var wrong = drawPoints(ptsG, D_BAND, g, function (x, y) { return predict(ns, x, y); });

      // name the overlap: sample the plot, then label the top of the "both fire" region
      if (ns.length === 2) {
        var hit = [], gx, gy;
        for (gx = 0.25; gx < 10; gx += 0.5) {
          for (gy = 0.25; gy < 10; gy += 0.5) if (predict(ns, gx, gy)) hit.push([gx, gy]);
        }
        if (hit.length > 12) {
          var cx = hit.reduce(function (s, p) { return s + p[0]; }, 0) / hit.length;
          // sit at the FOOT of the region; the top of the plot is where the data crowds
          var bot = hit.reduce(function (m, p) {
            return Math.abs(p[0] - cx) < 0.8 && p[1] < m ? p[1] : m;
          }, 10);
          TX(lineG, g.sx(cx), g.sy(bot) - 13, 'both neurons fire → PASS',
            { size: 11.5, anchor: 'middle', weight: 700, cls: 'mono halo', style: 'fill:var(--ink)' });
        }
      }

      // the draggable probe
      var px = g.sx(probe[0]), py = g.sy(probe[1]);
      E('circle', { cx: px, cy: py, r: 13, fill: 'none',
        style: 'stroke:var(--ink);opacity:.85', 'stroke-width': 2 }, probeG);
      E('line', { x1: px - 19, y1: py, x2: px + 19, y2: py,
        style: 'stroke:var(--ink);opacity:.55', 'stroke-width': 1.2 }, probeG);
      E('line', { x1: px, y1: py - 19, x2: px, y2: py + 19,
        style: 'stroke:var(--ink);opacity:.55', 'stroke-width': 1.2 }, probeG);
      TX(probeG, px, py - 25, 'drag me', { size: 10, anchor: 'middle', weight: 600, cls: 'mono ink' });

      var acc = Math.round(((D_BAND.length - wrong) / D_BAND.length) * 1000) / 10;
      pAcc.className = 'lb-pill ' + (acc >= 95 ? 'good' : acc >= 85 ? '' : 'warn');
      pAcc.innerHTML = 'correct <b>' + acc.toFixed(1) + '%</b>';
      pWrong.innerHTML = 'got wrong <b>' + wrong + '</b> of ' + D_BAND.length;
      pNote.className = 'lb-pill wide' + (mode === 'one' ? ' warn' : '');
      pNote.innerHTML = mode === 'one'
        ? 'no straight line beats <b>77.1%</b> on this data'
        : 'two lines carve out a <b>band</b>, which one line cannot do';

      drawNet(ns);
    }

    /* one-neuron controls */
    S.w1 = slider(ctrlsOne, { label: 'weight w₁', min: -2.5, max: 2.5, step: 0.01, value: 1,
      cls: 'is-c1', fmt: function (v) { return fx(v); }, on: draw });
    S.w2 = slider(ctrlsOne, { label: 'weight w₂', min: -2.5, max: 2.5, step: 0.01, value: 0,
      cls: 'is-c1', fmt: function (v) { return fx(v); }, on: draw });
    S.b = slider(ctrlsOne, { label: 'bias b', min: -16, max: 16, step: 0.05, value: -3.3,
      fmt: function (v) { return fx(v, 1); }, on: draw });

    /* two-neuron controls */
    S.dA = slider(ctrlsTwo, { label: 'A · direction', min: 0, max: 358, step: 2, value: 0,
      cls: 'is-c1', fmt: function (v) { return v + '°'; }, on: draw });
    S.oA = slider(ctrlsTwo, { label: 'A · position', min: -12, max: 12, step: 0.1, value: 2.6,
      cls: 'is-c1', fmt: function (v) { return fx(v, 1); }, on: draw });
    S.dB = slider(ctrlsTwo, { label: 'B · direction', min: 0, max: 358, step: 2, value: 180,
      cls: 'is-c2', fmt: function (v) { return v + '°'; }, on: draw });
    S.oB = slider(ctrlsTwo, { label: 'B · position', min: -12, max: 12, step: 0.1, value: -7.4,
      cls: 'is-c2', fmt: function (v) { return fx(v, 1); }, on: draw });

    var dragging = false;
    function moveTo(ev) {
      var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
      var px = ((ev.clientX - r.left) / r.width) * vb.width;
      var py = ((ev.clientY - r.top) / r.height) * vb.height;
      probe = [clamp(g.ix(px), 0, 10), clamp(g.iy(py), 0, 10)];
      draw();
    }
    svg.style.cursor = 'crosshair';
    svg.addEventListener('pointerdown', function (ev) {
      if (!dragAllowed(svg, ev)) return;
      dragging = true; svg.setPointerCapture(ev.pointerId); moveTo(ev); ev.preventDefault();
    });
    svg.addEventListener('pointermove', function (ev) { if (dragging) moveTo(ev); });
    svg.addEventListener('pointerup', function (ev) {
      dragging = false;
      try { svg.releasePointerCapture(ev.pointerId); } catch (e) {}
    });

    seg(btns, [
      { id: 'one', label: 'One neuron' },
      { id: 'two', label: 'Two neurons' }
    ], 'one', function (id) {
      mode = id;
      ctrlsOne.hidden = id !== 'one';
      ctrlsTwo.hidden = id !== 'two';
      draw();
    });

    ctrlsTwo.hidden = true;
    draw();
  }

  /* ---------- boot ---------- */
  function boot() {
    figNeuron(); figLine(); figAct(); figBand();
    // the stages overflow their scroller on narrow screens, so say so (CSS hides it above 660px)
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
