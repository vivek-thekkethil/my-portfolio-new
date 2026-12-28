/* ==========================================================
   CHRISTMAS — falling snow, snow piling up on the buttons, Santa hats

   Shows itself from 1 December to 6 January and stays off the rest of the
   year. Add ?xmas=on or ?xmas=off to the address to preview either way.
   Loaded after js/buddy.js and before js/ask-ai.js.
   ========================================================== */
(function () {
  'use strict';

  var now = new Date(), month = now.getMonth(), day = now.getDate();
  var forced = (/[?&]xmas=(on|off)\b/.exec(location.search) || [])[1];
  if (forced ? forced === 'off' : !(month === 11 || (month === 0 && day <= 6))) return;

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  document.documentElement.classList.add('xmas');
  if (window.VivekBuddy) window.VivekBuddy.hat = true;          // he puts it on in js/buddy.js

  /* ---------- hats on the photos ---------- */
  function hat(cls) {
    var h = document.createElement('img');
    h.src = 'images/santa-hat.webp';
    h.alt = '';
    h.className = 'xmas-hat ' + cls;
    return h;
  }
  document.querySelectorAll('img.hero-portrait').forEach(function (img) {
    var h = hat('xmas-hat-hero');
    img.after(h);
    function place() {                                          // follows the photo's size and position
      h.style.width = img.offsetWidth * 0.475 + 'px';
      h.style.left = img.offsetLeft + img.offsetWidth * 0.345 + 'px';
      h.style.top = img.offsetTop - img.offsetHeight * 0.212 + 'px';
    }
    new ResizeObserver(place).observe(img);
    window.addEventListener('resize', place);
    place();
  });

  /* ---------- falling snow ---------- */
  var sky = document.createElement('canvas'), ctx = sky.getContext('2d');
  sky.className = 'xmas-snow';
  sky.setAttribute('aria-hidden', 'true');
  var W = 0, H = 0, flakes = [], puffs = [];

  function sprite(size, paint) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var x = c.getContext('2d');
    x.translate(size / 2, size / 2);
    paint(x, size / 2);
    return c;
  }
  var soft = sprite(32, function (x, r) {
    var g = x.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(245,249,255,0.85)');
    g.addColorStop(1, 'rgba(235,243,255,0)');
    x.fillStyle = g;
    x.fillRect(-r, -r, r * 2, r * 2);
  });
  var crystal = sprite(48, function (x, r) {
    x.strokeStyle = '#fff';
    x.lineWidth = 3;
    x.lineCap = 'round';
    for (var i = 0; i < 6; i++) {
      x.rotate(TAU / 6);
      x.beginPath();
      x.moveTo(0, 0); x.lineTo(0, -r * 0.86);
      x.moveTo(-r * 0.24, -r * 0.76); x.lineTo(0, -r * 0.54); x.lineTo(r * 0.24, -r * 0.76);
      x.stroke();
    }
  });

  function flake() {
    var z = Math.pow(Math.random(), 1.8);                       // 0 far and slow, 1 near and quick
    return {
      x: Math.random(), y: Math.random() * H, z: z,
      r: 1.3 + z * 3.4, fall: 26 + z * 62, sway: 8 + Math.random() * 20,
      phase: Math.random() * TAU, beat: 0.4 + Math.random() * 0.8,
      star: z > 0.45 && Math.random() < 0.4, spin: (Math.random() - 0.5) * 1.4,
      alpha: 0.4 + z * 0.45
    };
  }
  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    sky.width = W * dpr; sky.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var want = Math.round(clamp(W * H / 8500, 40, 150));
    while (flakes.length < want) flakes.push(flake());
    flakes.length = want;
  }

  var last = 0, scrolled = window.scrollY;
  function snow(t) {
    requestAnimationFrame(snow);
    var dt = Math.min(0.05, (t - last) / 1000), s = t / 1000;
    last = t;
    var moved = window.scrollY - scrolled;                      // near flakes slide past as you scroll
    scrolled = window.scrollY;
    if (document.documentElement.classList.contains('askai-open') && W < 576) return;
    var wind = Math.sin(s * 0.17) * 16 + Math.sin(s * 0.43 + 2) * 9;

    ctx.clearRect(0, 0, W, H);
    flakes.forEach(function (f) {
      f.y += f.fall * dt - clamp(moved, -80, 80) * f.z * 0.35;
      f.x += wind * (0.4 + f.z) * dt / W;
      if (f.y > H + 12) { f.y -= H + 24; f.x = Math.random(); }
      if (f.y < -12) f.y += H + 24;
      f.x -= Math.floor(f.x);
      var x = f.x * W + Math.sin(s * f.beat + f.phase) * f.sway;
      ctx.globalAlpha = f.alpha;
      if (f.star) {
        var r = f.r * 2.1;
        ctx.save();
        ctx.translate(x, f.y);
        ctx.rotate(f.phase + s * f.spin);
        ctx.drawImage(crystal, -r, -r, r * 2, r * 2);
        ctx.restore();
      } else ctx.drawImage(soft, x - f.r, f.y - f.r, f.r * 2, f.r * 2);
    });

    // snow knocked off a button
    puffs = puffs.filter(function (p) {
      p.vy += 420 * dt; p.vx *= 1 - 1.5 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt - moved; p.life -= dt;
      ctx.globalAlpha = clamp(p.life * 2.2, 0, 0.95);
      ctx.drawImage(soft, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      return p.life > 0;
    });
    ctx.globalAlpha = 1;
  }

  if (!calm) {
    document.body.appendChild(sky);
    resize();
    window.addEventListener('resize', resize);
    requestAnimationFrame(function (t) { last = t; snow(t); });
  }

  /* ---------- snow piling up on the buttons ----------
     Each button gets a small canvas over its top edge. The pile grows slowly
     while the button is on screen; pointing at the button knocks most of it off. */
  var BUTTONS = '.btn, .nav-hire, .pc-view, .game-toggle, .btn-game, .diff-btn, .cf-again, .whatsapp-float, .to-top, .askai-launcher-text, .askai-send';
  var ABOVE = 16, SIDE = 3, FILL_SECONDS = 16;
  var piles = [];

  function Pile(el) {
    this.el = el;
    this.level = calm ? 1 : 0.22;
    this.seed = Math.random() * 100;
    this.seen = false;
    this.drawn = -1;
    var c = this.canvas = document.createElement('canvas');
    c.className = 'xmas-pile';
    c.setAttribute('aria-hidden', 'true');
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.classList.add('has-snow');
    el.appendChild(c);
  }
  Pile.prototype.size = function () {
    var el = this.el, w = el.offsetWidth, h = el.offsetHeight, cs = getComputedStyle(el), dpr = Math.min(3, window.devicePixelRatio || 1);
    var bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
    this.w = w; this.h = h;
    if (!w) return;
    var radius = parseFloat(cs.borderTopLeftRadius) || 0;
    if (/%/.test(cs.borderTopLeftRadius)) radius = w * radius / 100;
    this.r = Math.min(radius, h / 2, w / 2);
    this.ch = ABOVE + h * 0.55;
    var c = this.canvas;
    c.width = Math.round((w + SIDE * 2) * dpr); c.height = Math.round(this.ch * dpr);
    c.style.cssText = 'width:' + (w + SIDE * 2) + 'px;height:' + this.ch + 'px;left:' + (-SIDE - bl) + 'px;top:' + (-ABOVE - bt) + 'px';
    this.dpr = dpr;
    this.drawn = -1;
  };
  // height of the button's own top edge at x, following its rounded ends
  Pile.prototype.edge = function (x) {
    var r = this.r, d = x < r ? r - x : x > this.w - r ? x - (this.w - r) : 0;
    return r - Math.sqrt(Math.max(0, r * r - Math.min(d, r) * Math.min(d, r)));
  };
  Pile.prototype.draw = function () {
    if (!this.w || Math.abs(this.level - this.drawn) < 0.012) return;
    this.drawn = this.level;
    if (this.canvas.parentNode !== this.el) this.el.appendChild(this.canvas);
    var x = this.canvas.getContext('2d'), w = this.w, L = this.level, s = this.seed, self = this;
    var small = w < 80 ? 0.35 : 1;                              // round buttons get one smooth cap
    var inset = this.r * ((small < 1 ? 0.5 : 0.42) - 0.24 * L);                     // spreads down the rounded ends as it fills
    var a = inset, b = w - inset, deep = clamp(this.h * 0.2, 5, 10), top = [], low = [];
    for (var i = 0; i <= 48; i++) {
      var u = i / 48, px = a + (b - a) * u, e = self.edge(px);
      var round = Math.pow(Math.sin(Math.PI * clamp(u, 0.0001, 0.9999)), 0.42);
      var bump = 0.72 + small * (0.2 * Math.sin(px * 0.085 + s) + 0.13 * Math.sin(px * 0.21 + s * 2.3));
      var lobe = 0.5 + 0.34 * Math.sin(px * 0.19 + s * 1.7) + 0.24 * Math.sin(px * 0.41 + s);
      top.push([px, e - (1.2 + (small < 1 ? 7 : 9.5) * L) * bump * round]);
      low.unshift([px, e + 1 + deep * L * clamp(lobe, 0.08, 1.1) * round]);
    }
    x.setTransform(this.dpr, 0, 0, this.dpr, SIDE * this.dpr, ABOVE * this.dpr);
    x.clearRect(-SIDE, -ABOVE, w + SIDE * 2, this.ch);
    function trace(list, move) {
      list.forEach(function (p, n) {
        if (!n) { x[move ? 'moveTo' : 'lineTo'](p[0], p[1]); return; }
        var q = list[n - 1];
        x.quadraticCurveTo(q[0], q[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      });
    }
    x.beginPath(); trace(top, true); trace(low, false); x.closePath();
    var g = x.createLinearGradient(0, -9, 0, deep + 4);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#f2f7ff'); g.addColorStop(1, '#bfd3ee');
    x.shadowColor = 'rgba(20,30,70,0.35)'; x.shadowBlur = 3 * this.dpr; x.shadowOffsetY = 1.2 * this.dpr;
    x.fillStyle = g;
    x.fill();
    x.shadowColor = 'transparent';
  };
  Pile.prototype.shake = function () {
    if (calm || this.level < 0.35) return;
    var r = this.el.getBoundingClientRect(), n = Math.min(34, Math.round(r.width / 6));
    for (var i = 0; i < n; i++) {
      var x = r.width * (0.08 + 0.84 * Math.random());
      puffs.push({
        x: r.left + x, y: r.top + this.edge(clamp(x, 0, this.w)) - 4 * Math.random(), r: 1.8 + Math.random() * 3.6,
        vx: (x / r.width - 0.5) * 90 + (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 80, life: 0.7 + Math.random() * 0.6
      });
    }
    this.level = 0.18;
    this.draw();
  };

  function start() {
    var seen = new IntersectionObserver(function (list) {
      list.forEach(function (e) { e.target.xmasPile.seen = e.isIntersecting; });
    });
    var sized = new ResizeObserver(function (list) {
      list.forEach(function (e) { e.target.xmasPile.size(); e.target.xmasPile.draw(); });
    });
    document.querySelectorAll(BUTTONS).forEach(function (el) {
      var p = el.xmasPile = new Pile(el);
      piles.push(p);
      seen.observe(el);
      sized.observe(el);
      el.addEventListener('pointerenter', function () { p.shake(); });
    });
    var face = document.querySelector('.askai-avatar');
    if (face) face.appendChild(hat('xmas-hat-chat'));
    if (calm) return;
    setInterval(function () {                                   // slow enough not to need every frame
      if (document.hidden) return;
      piles.forEach(function (p) {
        if (!p.seen || p.level >= 1) return;
        p.level = Math.min(1, p.level + 0.1 / FILL_SECONDS);
        p.draw();
      });
    }, 100);
  }
  // the chat launcher is added by js/ask-ai.js, which runs after this file
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
