/* ==========================================================
   BUDDY — the animated character on the "Ask my AI" launcher

   A small cartoon drawn on a 2D canvas from a 3D skeleton. The walk is
   planned as real footprints: each planted foot stays fixed on the ground
   while the body travels over it (heel strike, roll, toe-off, swing), and the
   knees are solved from the hip and ankle. pose(t) depends only on time, so
   the motion is equally smooth at any frame rate.

   Axes: x = screen right, y = up, z = towards the viewer.
   Facing (yaw): 90 = walking right, 0 = looking at the viewer.
   ========================================================== */
(function () {
  'use strict';

  var W = 190, H = 180;            // canvas size in CSS px (see .askai-buddy canvas)
  var CX = 112, GROUND = 168;      // where he ends up standing
  var TILT = 0.16;                 // camera looks down slightly: nearer things sit lower
  var RAD = Math.PI / 180;

  var C = {
    hood: '#23252f', hoodLit: '#3a3d4c', hoodDark: '#171820', seam: '#565a6e',
    pants: '#1d1f28', pantsLit: '#313442', pantsDark: '#14151c',
    shoe: '#2b2d38', shoeLit: '#4a4e5f', sole: '#eef0f5',
    skin: '#cf9268', skinLit: '#e0a77c', skinDark: '#a96f4b',
    hair: '#17141b', hairLit: '#3b3543', cord: '#e0354a', watch: '#0b0c11', white: '#fbfbfd'
  };

  /* ---------- maths ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }
  function add(a, b, k) { k = k === undefined ? 1 : k; return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
  function sub(a, b) { return add(a, b, -1); }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { var l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function fwd(yaw) { return [Math.sin(yaw * RAD), 0, Math.cos(yaw * RAD)]; }
  function right(yaw) { return [-Math.cos(yaw * RAD), 0, Math.sin(yaw * RAD)]; }   // his right hand side

  function shade(a, b, t) {                                // blend two #rrggbb colours
    if (t <= 0) return a; if (t >= 1) return b;
    a = parseInt(a.slice(1), 16); b = parseInt(b.slice(1), 16);
    return 'rgb(' + [16, 8, 0].map(function (n) { return Math.round(lerp(a >> n & 255, b >> n & 255, t)); }) + ')';
  }

  /* ---------- the walk, as footprints ---------- */
  var T = 0.56;                    // seconds per step
  var THIGH = 32, SHIN = 30, ANKLE = 5, HEEL = -5, BALL = 8;
  // side: 1 = right foot (nearer the viewer while walking), -1 = left
  // push: heel lift before the foot leaves the last print; strike: toes-up angle on landing
  var PRINTS = [
    { side:  1, x: -206, z:  3.5, yaw: 90,  t: -T,       push: 50, strike: 18 },
    { side: -1, x: -164, z: -3.5, yaw: 90,  t: 0,        push: 50, strike: 18 },
    { side:  1, x: -122, z:  3.5, yaw: 90,  t: T,        push: 50, strike: 18 },
    { side: -1, x:  -80, z: -3.5, yaw: 90,  t: 2 * T,    push: 50, strike: 18 },
    { side:  1, x:  -38, z:  3.5, yaw: 88,  t: 3 * T,    push: 50, strike: 18 },
    { side: -1, x:  7.5, z: -1.5, yaw: 52,  t: 4 * T,    push: 48, strike: 14 },
    { side:  1, x: -7.5, z:  0.5, yaw: -14, t: 5.15 * T, push: 38, strike: 4 },
    { side: -1, x:  7.5, z:  0.5, yaw: 14,  t: 5.9 * T,  push: 14, strike: 0, swing: 0.5 }
  ];
  var START = 0.75 * T, END = 6.2 * T;

  // the body is midway between the feet every time one lands
  var KNOTS = [];
  for (var i = 1; i < PRINTS.length; i++) KNOTS.push([PRINTS[i].t, (PRINTS[i].x + PRINTS[i - 1].x) / 2]);
  KNOTS[KNOTS.length - 2][1] = -1.2;
  var SLOPES = KNOTS.map(function (k, n) {
    var a = KNOTS[n - 1], b = KNOTS[n + 1];
    if (!b) return 0;
    var s1 = (b[1] - k[1]) / (b[0] - k[0]);
    if (!a) return s1;
    var s0 = (k[1] - a[1]) / (k[0] - a[0]);
    return s0 * s1 <= 0 ? 0 : 2 * s0 * s1 / (s0 + s1);     // no overshoot
  });
  function rootX(t) {
    var n = KNOTS.length - 1;
    if (t >= KNOTS[n][0]) return KNOTS[n][1];
    if (t <= KNOTS[0][0]) return KNOTS[0][1] + SLOPES[0] * (t - KNOTS[0][0]);
    for (n = 0; t > KNOTS[n + 1][0]; n++);
    var h = KNOTS[n + 1][0] - KNOTS[n][0], u = (t - KNOTS[n][0]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * KNOTS[n][1] + (u3 - 2 * u2 + u) * h * SLOPES[n] +
           (3 * u2 - 2 * u3) * KNOTS[n + 1][1] + (u3 - u2) * h * SLOPES[n + 1];
  }

  // ankle of a foot resting on print p, rolled by pitch (+ toes up, on the heel; - heel up, on the ball)
  function rolled(p, pitch) {
    var pivot = pitch > 0 ? HEEL : BALL, a = pitch * RAD;
    var f = pivot - pivot * Math.cos(a) - ANKLE * Math.sin(a);
    var y = -pivot * Math.sin(a) + ANKLE * Math.cos(a);
    return add([p.x, y, p.z], fwd(p.yaw), f);
  }

  function foot(side, t) {
    var mine = PRINTS.filter(function (p) { return p.side === side; });
    var n = 0;
    while (n < mine.length - 1 && t >= mine[n + 1].t) n++;
    var p = mine[n], next = mine[n + 1], pitch;
    var landed = p.strike * (1 - ease((t - p.t) / (0.22 * T)));
    if (!next) return { at: rolled(p, landed), pitch: landed, bend: 0, yaw: p.yaw, planted: p };
    var swing = (next.swing || 0.8) * T, lift = next.t - swing;
    if (t < lift) {
      var rise = clamp((t - (lift - 0.55 * T)) / (0.55 * T), 0, 1);
      pitch = landed - next.push * rise * rise * (1.6 - 0.6 * rise);
      return { at: rolled(p, pitch), pitch: pitch, bend: Math.max(0, -pitch), yaw: p.yaw, planted: p };
    }
    var u = (t - lift) / swing, e = ease(u);
    pitch = lerp(-next.push, next.strike, ease(u / 0.92));
    var bend = Math.max(0, -pitch) * (1 - ease(u / 0.35));
    var from = rolled(p, -next.push), to = rolled(next, next.strike);
    var at = mix(from, to, lerp(u, e, 0.75));
    // lowest point of the shoe clears the ground by a few px
    var pivot = pitch > 0 ? HEEL : BALL;
    at[1] = -pivot * Math.sin(pitch * RAD) + ANKLE * Math.cos(pitch * RAD) +
            5 * Math.sin(Math.max(0, -pitch - bend) * RAD) + (next.swing ? 1 : 2.4) * Math.sin(Math.PI * u);
    return { at: at, pitch: pitch, bend: bend, yaw: lerp(p.yaw, next.yaw, e), planted: null };
  }

  function knee(hip, ankle, pole) {
    var d = sub(ankle, hip), l = Math.min(len(d), THIGH + SHIN - 0.02), dir = norm(d);
    var a = (THIGH * THIGH - SHIN * SHIN + l * l) / (2 * l);
    var h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
    var side = norm(add(pole, dir, -dot(pole, dir)));
    return add(add(hip, dir, a), side, h);
  }

  /* ---------- full skeleton at time t ----------
     wave: 0..1 how far the hand is up, clock: free-running seconds for idle motion */
  function pose(t, clock, wave, look) {
    var going = 1 - ease((t - 3.7 * T) / (1.9 * T));       // 1 walking, 0 standing
    var step = Math.PI * t / T;                            // a foot lands at every multiple of PI
    var idle = 1 - going;
    var breath = Math.sin(clock * 1.9) * idle;
    var yaw = lerp(90, 0, ease((t - 3.55 * T) / (2.0 * T)));
    var headYaw = lerp(84, 0, ease((t - 3.15 * T) / (1.9 * T))) + look[0] * 24 * idle;
    var swing = Math.cos(step - 0.18) * going;             // left foot forward = +1

    var sway = Math.sin(step) * going;                     // weight over the planted foot
    var hipY = lerp(66.4, 65.3 - 1.15 * Math.cos(2 * step - 0.25), going);
    var root = add([rootX(t), hipY, 0], right(yaw), -1.1 * sway + Math.sin(clock * 0.7) * 0.5 * idle);
    // facing right, a larger yaw turns him away from the viewer: left foot forward = left hip forward
    var hipYaw = yaw - 6 * swing, chestYaw = yaw + 7 * swing;

    var up = norm(add(add([0, 1, 0], fwd(yaw), 0.055 * going), right(yaw), 0.018 * sway));
    var P = { root: root, up: up, yaw: yaw, hipYaw: hipYaw, chestYaw: chestYaw, headYaw: headYaw, breath: breath, wave: wave, clock: clock };

    P.legs = [1, -1].map(function (s) {
      var f = foot(s, t);
      var hip = add(root, right(hipYaw), 5.4 * s);
      return { side: s, hip: hip, foot: f, knee: knee(hip, f.at, norm(add(fwd(yaw), fwd(f.yaw)))) };
    });

    P.chest = add(root, up, 39 + breath * 0.45);
    P.arms = [1, -1].map(function (s) {
      var F = fwd(chestYaw), R = right(chestYaw);
      var sh = add(P.chest, R, 12.4 * s);
      // arms swing against the legs; the elbow bends more on the way forward
      var a = (s * swing * 25 + 3) * RAD;
      var bend = (13 + 15 * Math.max(0, s * Math.cos(step - 0.55)) * going) * RAD;
      var out = 0.13 + 0.05 * idle + breath * 0.006;
      var ua = norm(add(add([0, -Math.cos(a), 0], F, Math.sin(a)), R, s * out));
      var fa = norm(add(add([0, -Math.cos(a + bend), 0], F, Math.sin(a + bend)), R, s * out * 0.35));
      if (s === 1 && wave > 0) {
        var w = Math.sin(clock * 9.5) * 0.34;
        ua = norm(mix(ua, norm(add(add([0, -0.38, 0], R, 1), F, 0.28)), wave));
        fa = norm(mix(fa, norm(add(add([0, 1, 0], R, 0.22 + w), F, 0.25)), wave));
      }
      var el = add(sh, ua, 21), wr = add(el, fa, 18.5);
      return { side: s, shoulder: sh, elbow: el, wrist: wr, dir: fa, open: s === 1 ? wave : 0 };
    });

    P.head = add(add(add(P.chest, up, 24.6), fwd(yaw), 1.2), [0, 1, 0], look[1] * 0.6 * idle);
    P.gaze = [look[0] * idle, look[1] * idle];
    P.pitch = look[1] * 9 * idle;
    P.flop = [Math.cos(step - 0.9) * going + Math.sin(clock * 1.3) * 0.25 * idle, Math.cos(2 * step - 1.1) * going];   // hat tip trails the bounce
    P.smile = ease((t - 4.4 * T) / T);
    var b = clock % 3.7;
    P.blink = b < 0.16 ? Math.sin(Math.PI * b / 0.16) : 0;
    return P;
  }

  /* ---------- drawing ---------- */
  function painter(ctx) {
    function pt(p) { return [CX + p[0], GROUND - p[1] + p[2] * TILT]; }

    // limb: a tapered capsule with a soft lit side
    function capsule(a, b, ra, rb, col) {
      var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.sqrt(dx * dx + dy * dy);
      ctx.fillStyle = col;
      ctx.beginPath();
      if (d <= Math.abs(ra - rb) + 0.01) {
        var big = ra > rb ? a : b;
        ctx.arc(big[0], big[1], Math.max(ra, rb), 0, 7);
      } else {
        var an = Math.atan2(dy, dx), k = Math.acos((ra - rb) / d);
        ctx.arc(a[0], a[1], ra, an + k, an - k + 2 * Math.PI);
        ctx.arc(b[0], b[1], rb, an - k, an + k);
      }
      ctx.closePath();
      ctx.fill();
    }
    // two segments drawn together so the lit side runs unbroken over the joint
    function limb(a, b, c, ra, rb, rc, dark, lit) {
      a = pt(a); b = pt(b); c = pt(c);
      capsule(a, b, ra, rb, dark); capsule(b, c, rb, rc, dark);
      function off(p, r) { return [p[0] + r * 0.24, p[1] - r * 0.12]; }
      capsule(off(a, ra), off(b, rb), ra * 0.62, rb * 0.62, lit);
      capsule(off(b, rb), off(c, rc), rb * 0.62, rc * 0.62, lit);
    }

    // filled outline around a cloud of projected points
    function hull(pts, col, grow) {
      var p = pts.map(pt).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      function half(list) {
        var h = [];
        list.forEach(function (q) {
          while (h.length > 1) {
            var a = h[h.length - 2], b = h[h.length - 1];
            if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
            h.pop();
          }
          h.push(q);
        });
        h.pop();
        return h;
      }
      p = half(p).concat(half(p.slice().reverse()));
      ctx.beginPath();
      p.forEach(function (q, n) { ctx[n ? 'lineTo' : 'moveTo'](q[0], q[1]); });
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = col;
      ctx.lineJoin = 'round';
      ctx.lineWidth = grow;
      ctx.fill();
      ctx.stroke();
    }

    function line(pts, col, w) {
      ctx.beginPath();
      pts.forEach(function (q, n) { ctx[n ? 'lineTo' : 'moveTo'](q[0], q[1]); });
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.stroke();
    }

    function shoe(f) {
      var F = fwd(f.yaw), R = right(f.yaw), a = f.pitch * RAD, b = (f.pitch + f.bend) * RAD;
      // (forward, up, sideways) relative to the ankle; the toe box hinges at the ball
      function q(x, y, s) {
        var py = y - ANKLE, px = x, base = f.at;
        if (x > BALL) {
          var hx = BALL * Math.cos(a) + ANKLE * Math.sin(a), hy = BALL * Math.sin(a) - ANKLE * Math.cos(a);
          px = x - BALL; py = y;
          return add(add(add(base, F, hx + px * Math.cos(b) - py * Math.sin(b)), [0, hy + px * Math.sin(b) + py * Math.cos(b), 0]), R, s);
        }
        return add(add(add(base, F, px * Math.cos(a) - py * Math.sin(a)), [0, px * Math.sin(a) + py * Math.cos(a), 0]), R, s);
      }
      function both(list) { var o = []; list.forEach(function (v) { o.push(q(v[0], v[1], v[2]), q(v[0], v[1], -v[2])); }); return o; }
      hull(both([[-5, 0.6, 2], [-5.4, 2, 2], [8, 0.6, 3.3], [8, 2, 3.3]]), C.sole, 0.9);
      hull(both([[8, 0.6, 3.3], [8, 2, 3.3], [8.1, 0.6, 3.3], [13, 0.9, 1.6], [13, 2.1, 1.6]]), C.sole, 0.9);
      hull(both([[-5, 2.8, 1.7], [-4.6, 7.5, 1.7], [2.5, 7.8, 1.7], [8, 5, 2.4], [8, 2.8, 2.9]]), C.shoe, 0.9);
      hull(both([[8, 5, 2.4], [8, 2.8, 2.9], [8.1, 5, 2.4], [12.4, 2.9, 1.3], [11.4, 4.3, 1.4]]), C.shoe, 0.9);
      line([pt(q(3.4, 7.3, 1.2)), pt(q(3.4, 7.3, -1.2))], C.shoeLit, 0.8);
      line([pt(q(5.4, 6.2, 1.4)), pt(q(5.4, 6.2, -1.4))], C.shoeLit, 0.8);
    }

    function leg(L, far) {
      var ank = add(L.foot.at, [0, 2.2, 0]), lit = shade(C.pantsLit, C.pants, far);
      shoe(L.foot);
      limb(L.hip, L.knee, ank, 7.1, 5.3, 4.1, shade(C.pants, C.pantsDark, far), lit);
      var c = pt(add(ank, [0, 0.8, 0]));                       // trouser cuff
      line([[c[0] - 3.4, c[1]], [c[0] + 3.4, c[1]]], lit, 0.8);
    }

    function hand(A, far) {
      var w = pt(A.wrist), e = pt(A.elbow), an = Math.atan2(w[1] - e[1], w[0] - e[0]);
      var skin = shade(C.skin, C.skinDark, far);
      function at(f, s) { return [w[0] + Math.cos(an) * f - Math.sin(an) * s, w[1] + Math.sin(an) * f + Math.cos(an) * s]; }
      var o = A.open;
      capsule(at(1, 0), at(4.2, 0), 2.6, 2.9, skin);
      for (var n = 0; n < 4; n++) {
        var s = n - 1.5;
        line([at(5, s * 1.15), at(lerp(7.4, 9.6 - Math.abs(s) * 0.5, o), s * lerp(1.0, 1.85, o))], skin, 1.75);
      }
      line([at(2, 1.8 * -1), at(lerp(5, 4.8, o), lerp(-2.7, -5.2, o))], skin, 1.8);
    }

    function arm(A, far) {
      var d = shade(C.hood, C.hoodDark, far), l = shade(C.hoodLit, C.hood, far);
      var cuff = mix(A.elbow, A.wrist, 0.6);
      hand(A, far);
      capsule(pt(A.elbow), pt(A.wrist), 3.1, 2.4, shade(C.skin, C.skinDark, far));
      if (A.side === -1) {                                     // watch
        var w0 = pt(mix(A.elbow, A.wrist, 0.86)), w1 = pt(mix(A.elbow, A.wrist, 0.97));
        capsule(w0, w1, 2.9, 2.8, C.watch);
        ctx.fillStyle = '#67e8f9'; ctx.beginPath(); ctx.arc((w0[0] + w1[0]) / 2, (w0[1] + w1[1]) / 2, 0.8, 0, 7); ctx.fill();
      }
      limb(A.shoulder, A.elbow, cuff, 5.8, 4.8, 4.3, d, l);
      var c = pt(cuff), e = pt(A.elbow), k = Math.atan2(c[1] - e[1], c[0] - e[0]) + Math.PI / 2;
      line([[c[0] - Math.cos(k) * 3.4, c[1] - Math.sin(k) * 3.4], [c[0] + Math.cos(k) * 3.4, c[1] + Math.sin(k) * 3.4]], C.seam, 0.8);
    }

    // hoodie: elliptical slices, [height above hips, half width, half depth]
    var SLICES = [[-5, 11.6, 8.6], [0, 12.2, 9.2], [8, 12.3, 9.4], [22, 13.2, 9.6], [33, 13.8, 9], [40, 12.4, 7.8], [44.5, 7.2, 5.8]];
    function slice(P, n) {
      var s = SLICES[n], k = clamp(s[0] / 38, 0, 1), y = lerp(P.hipYaw, P.chestYaw, k);
      var c = add(P.root, P.up, s[0] + (k > 0.4 ? P.breath * 0.45 : 0));
      return { c: c, yaw: y, w: s[1] + (n === 3 ? P.breath * 0.25 : 0), d: s[2] + (n === 3 ? P.breath * 0.3 : 0) };
    }
    // point on the hoodie surface: h = slice index (fractional), az = degrees round from the front
    function onTorso(P, h, az) {
      var n = Math.min(SLICES.length - 2, Math.floor(h)), a = slice(P, n), b = slice(P, n + 1), k = h - n;
      function s(q) { return add(add(q.c, fwd(q.yaw), q.d * Math.cos(az * RAD)), right(q.yaw), q.w * Math.sin(az * RAD)); }
      var yaw = lerp(a.yaw, b.yaw, k);
      return { p: pt(mix(s(a), s(b), k)), front: Math.cos((yaw - az) * RAD) };
    }
    function visible(list) { return list.filter(function (q) { return q.front > 0.02; }).map(function (q) { return q.p; }); }

    function outline(P) {
      var L = [], R = [];
      SLICES.forEach(function (_, n) {
        var s = slice(P, n), c = pt(s.c), a = s.yaw * RAD;
        var hw = Math.sqrt(Math.pow(s.w * Math.cos(a), 2) + Math.pow(s.d * Math.sin(a), 2));
        L.push([c[0] - hw, c[1]]); R.unshift([c[0] + hw, c[1]]);
      });
      var all = L.concat(R), m = all.length;
      ctx.beginPath();
      all.forEach(function (q, n) {
        var r = all[(n + 1) % m], mid = [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2];
        if (!n) { var z = all[m - 1]; ctx.moveTo((z[0] + q[0]) / 2, (z[1] + q[1]) / 2); }
        ctx.quadraticCurveTo(q[0], q[1], mid[0], mid[1]);
      });
      ctx.closePath();
    }

    function torso(P) {
      var c = pt(add(P.root, P.up, 22));
      outline(P);
      var g = ctx.createLinearGradient(c[0] - 14, c[1], c[0] + 14, c[1] - 6);
      g.addColorStop(0, C.hoodDark); g.addColorStop(0.45, C.hood); g.addColorStop(1, C.hoodLit);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.clip();
      function band(h, az0, az1, col, w) {
        var l = []; for (var a = az0; a <= az1; a += 8) l.push(onTorso(P, h, a));
        l = visible(l); if (l.length > 1) line(l, col, w);
      }
      band(0.75, -176, 176, C.seam, 0.7);                      // ribbed hem
      var pocket = visible([[1.05, -48], [1.8, -46], [2.55, -28], [2.6, 0], [2.55, 28], [1.8, 46], [1.05, 48]].map(function (q) { return onTorso(P, q[0], q[1]); }));
      if (pocket.length > 1) line(pocket, C.seam, 0.8);
      ctx.restore();
    }

    function cords(P) {
      [-17, 17].forEach(function (az) {
        var l = visible([[5.2, az * 1.2], [4.6, az], [3.9, az], [3.1, az * 0.95]].map(function (q) { return onTorso(P, q[0], q[1]); }));
        if (l.length < 2) return;
        line(l, C.cord, 1.1);
        var e = l[l.length - 1]; line([e, [e[0], e[1] + 1.8]], C.white, 1.1);
      });
    }

    function hood(P, back) {
      var F = fwd(P.chestYaw), R = right(P.chestYaw), c = add(P.chest, P.up, 6.4), pts = [];
      for (var a = 0; a < 360; a += 24) {
        var f = Math.cos(a * RAD), s = Math.sin(a * RAD), isBack = f < 0.1;
        if (back !== isBack && Math.abs(f) > 0.4) continue;
        pts.push(add(add(add(c, F, f * 7.6 - 1.2), R, s * 9.2), [0, -f * 2.6 - 0.6, 0]));
      }
      hull(pts, back ? C.hoodDark : C.hood, 4.6);
      if (!back) {
        var rim = [];
        for (a = -80; a <= 80; a += 10) {
          if (Math.cos((P.chestYaw - a) * RAD) < -0.1) continue;
          rim.push(pt(add(add(add(c, F, Math.cos(a * RAD) * 8 - 1), R, Math.sin(a * RAD) * 9.6), [0, 1.6 - Math.cos(a * RAD) * 3.4, 0])));
        }
        if (rim.length > 1) line(rim, C.seam, 0.9);
      }
    }

    // hair: overlapping curls placed round the skull [azimuth, elevation, radius]
    var CURLS = [];
    [[74, 60, 4.6], [55, 36, 4.3], [36, 30, 3.6]].forEach(function (r) {
      for (var a = 0; a < 360; a += r[1]) {
        var d = Math.abs(((a + 180) % 360) - 180);
        if (r[0] < 40 && d < 65) continue;                     // keep the forehead clear
        CURLS.push([a, r[0], r[2]]);
      }
    });
    [[92, 14, 2.6], [-92, 14, 2.6], [98, 24, 3.2], [-98, 24, 3.2], [-60, 34, 2.7], [60, 34, 2.7], [-20, 53, 3.6], [22, 56, 3.8],
     [130, 8, 3.8], [160, 6, 4.2], [-160, 6, 4.2], [-130, 8, 3.8], [180, -8, 3.8], [150, -14, 3.2], [-150, -14, 3.2]
    ].forEach(function (c) { CURLS.push(c); });

    function head(P) {
      var y = P.headYaw, F = fwd(y), R = right(y), tilt = P.pitch;
      function on(az, el, k) {                                 // point on the head, k = distance from its centre
        k = k || 1; el += tilt * Math.cos(az * RAD);
        var ce = Math.cos(el * RAD);
        var p = add(add(add(P.head, R, 10 * k * Math.sin(az * RAD) * ce), F, 10.6 * k * Math.cos(az * RAD) * ce), [0, 12 * k * Math.sin(el * RAD), 0]);
        return { w: p, p: pt(p), z: p[2] - P.head[2], front: Math.cos((y - az) * RAD) * ce };
      }
      function curls(front) {
        var list = CURLS.map(function (c) { var q = on(c[0], c[1], 0.98); q.r = c[2]; return q; })
          .filter(function (q) { return (q.z > -1) === front; }).sort(function (a, b) { return a.z - b.z; });
        ctx.fillStyle = C.hair;
        list.forEach(function (q) { ctx.beginPath(); ctx.arc(q.p[0], q.p[1], q.r, 0, 7); ctx.fill(); });
        if (front) list.forEach(function (q) {                 // a glint on each curl
          ctx.beginPath(); ctx.arc(q.p[0], q.p[1], q.r * 0.62, -2.0, -0.7);
          ctx.strokeStyle = C.hairLit; ctx.lineWidth = 0.8; ctx.lineCap = 'round'; ctx.stroke();
        });
      }
      function ear(az) {
        var q = on(az, -4, 1.03);
        ctx.fillStyle = C.skinDark; ctx.beginPath(); ctx.ellipse(q.p[0], q.p[1], 2.2, 3.2, 0, 0, 7); ctx.fill();
        if (q.z > -3) { ctx.fillStyle = C.skin; ctx.beginPath(); ctx.ellipse(q.p[0], q.p[1], 1.5, 2.5, 0, 0, 7); ctx.fill(); }
        return q;
      }
      var ears = [96, -96];

      curls(false);
      ears.forEach(function (a) { if (on(a, 0).z <= 0) ear(a); });
      // skull + jaw: one convex outline round the real 3D shape, so every angle has a clean profile
      var c = pt(P.head), a = y * RAD, face = [], n;
      for (n = 0; n < 360; n += 20) [38, 18, 0, -14].forEach(function (el) { face.push(on(n, el, 0.96).w); });
      [[0, -49, 1.32], [-15, -49, 1.3], [15, -49, 1.3], [-42, -45, 1.1], [42, -45, 1.1], [-72, -32, 1.0], [72, -32, 1.0],
       [0, -36, 1.16], [-20, -34, 1.08], [20, -34, 1.08]].forEach(function (q) { face.push(on(q[0], q[1], q[2]).w); });
      var g = ctx.createLinearGradient(c[0] - 9, c[1] + 4, c[0] + 9, c[1] - 4);
      g.addColorStop(0, C.skinDark); g.addColorStop(0.45, C.skin); g.addColorStop(1, C.skinLit);
      hull(face, g, 0.6);

      // nose
      var nb = on(0, 8, 0.95), nt = on(0, -9, 1.2), nu = on(0, -17, 1.0), side = Math.sin(a);
      ctx.fillStyle = Math.abs(side) > 0.35 ? C.skinLit : C.skinDark;
      if (Math.abs(side) > 0.35) {
        ctx.beginPath(); ctx.moveTo(nb.p[0], nb.p[1]); ctx.quadraticCurveTo(nt.p[0], nt.p[1] - 1.6, nt.p[0], nt.p[1]);
        ctx.quadraticCurveTo(nt.p[0], nt.p[1] + 1.4, nu.p[0], nu.p[1]); ctx.closePath(); ctx.fill();
      }
      if (Math.abs(side) < 0.8) line([[nt.p[0] - 1.5 * Math.cos(a), nt.p[1] + 1], [nt.p[0], nt.p[1] + 1.6], [nt.p[0] + 1.5 * Math.cos(a), nt.p[1] + 1]], C.skinDark, 0.8);

      // eyes and brows
      [-24, 24].forEach(function (az) {
        var e = on(az, 2, 0.99), k = e.front;
        if (k < 0.15) return;
        var sq = clamp(k * 1.12, 0.35, 1), open = 1 - P.blink, w = 2.15 * sq, h = 1.7 * open, x = e.p[0], y0 = e.p[1];
        ctx.save();
        ctx.beginPath(); ctx.ellipse(x, y0, w, Math.max(0.2, h), 0, 0, 7);
        ctx.fillStyle = C.white; ctx.fill(); ctx.clip();
        x += side * 0.6 * sq + P.gaze[0] * 0.5;
        ctx.fillStyle = '#2a1a14'; ctx.beginPath(); ctx.ellipse(x, y0 - 0.1 - P.gaze[1] * 0.3, 1.35 * sq, 1.5, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 0.45, y0 - 0.65, 0.42, 0, 7); ctx.fill();
        ctx.restore();
        ctx.beginPath(); ctx.ellipse(e.p[0], y0, w + 0.2, Math.max(0.3, h), 0, Math.PI * 1.04, Math.PI * 1.96);   // upper lid
        ctx.strokeStyle = C.hair; ctx.lineWidth = 0.9; ctx.lineCap = 'round'; ctx.stroke();
        var s = az < 0 ? -1 : 1;
        line([on(az - 12 * s, 16.5, 1).p, on(az + 1 * s, 20.5, 1).p, on(az + 14 * s, 17, 1).p], C.hair, 1.25);
      });

      // moustache and mouth
      function strip(list) { return visible(list.map(function (q) { return on(q[0], q[1], q[2]); })); }
      var m = strip([[-26, -29, 1.02], [-13, -24, 1.03], [0, -23, 1.03], [13, -24, 1.03], [26, -29, 1.02]]);
      if (m.length > 1) line(m, C.hair, 1.7);
      var s = P.smile, mouth = strip([[-19, -36 + 3 * s, 1], [-9, -38 - 3 * s, 1.01], [0, -38 - 4.5 * s, 1.02], [9, -38 - 3 * s, 1.01], [19, -36 + 3 * s, 1]]);
      if (mouth.length > 1) {
        if (s > 0.5) { ctx.fillStyle = C.white; ctx.beginPath(); mouth.forEach(function (q, n) { ctx[n ? 'lineTo' : 'moveTo'](q[0], q[1]); }); ctx.closePath(); ctx.fill(); }
        line(mouth, '#7c3f33', 0.9);
      }
      curls(true);
      ears.forEach(function (a) { if (on(a, 0).z > 0) ear(a); });
      if (window.VivekBuddy.hat) santaHat(P, on);
    }

    // Christmas: a floppy hat whose tip hangs back over his left shoulder
    function santaHat(P, on) {
      var F = fwd(P.headYaw), R = right(P.headYaw), n, q;
      function at(r, u, f) { return add(add(add(P.head, R, r), [0, u, 0]), F, f); }
      var sw = P.flop[0], bo = P.flop[1];
      var base = []; for (n = 0; n < 360; n += 20) base.push(on(n, 36 - 11 * (1 - Math.cos(n * RAD)), 1.08).w);
      var tip = at(-14.5 - sw * 1.3, 9.5 - bo * 1.2, -9 - bo * 0.6);
      var c = pt(at(0, 14, 0)), g = ctx.createLinearGradient(c[0] - 11, c[1] + 3, c[0] + 11, c[1] - 5);
      g.addColorStop(0, '#8f0c19'); g.addColorStop(0.5, '#cf1c2c'); g.addColorStop(1, '#ec3a48');
      function pom() {
        var p = pt(tip);
        ctx.fillStyle = '#cfd6e6'; ctx.beginPath(); ctx.arc(p[0], p[1] + 0.3, 3.9, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p[0] + 0.5, p[1] - 0.5, 3.1, 0, 7); ctx.fill();
      }
      hull(base.filter(function (w) { return w[2] - P.head[2] > -4; }), g, 1.2);
      // the felt: a tapering tube along a curve that rises, folds over and hangs down to the tip
      var a0 = at(0, 16.5, -0.5), a1 = at(1, 26, -1), a2 = at(-12.5 - sw * 0.6, 28 - bo * 0.5, -7);
      ctx.fillStyle = g;
      for (n = 0; n <= 40; n++) {
        var u = n / 40, v = 1 - u;
        q = pt([0, 1, 2].map(function (k) { return v * v * v * a0[k] + 3 * v * v * u * a1[k] + 3 * v * u * u * a2[k] + u * u * u * tip[k]; }));
        ctx.beginPath(); ctx.arc(q[0], q[1], lerp(9.6, 1.8, Math.pow(u, 0.8)), 0, 7); ctx.fill();
      }
      pom();
      // fluffy brim, only the part that faces us
      var fur = [];
      for (n = 0; n < 360; n += 15) { q = on(n, 36 - 11 * (1 - Math.cos(n * RAD)), 1.1); if (q.z > -1.5) fur.push(q); }
      fur.sort(function (a, b) { return a.z - b.z; });
      ctx.fillStyle = '#cfd6e6'; fur.forEach(function (f) { ctx.beginPath(); ctx.arc(f.p[0], f.p[1] + 0.5, 2.9, 0, 7); ctx.fill(); });
      ctx.fillStyle = '#fff'; fur.forEach(function (f) { ctx.beginPath(); ctx.arc(f.p[0] + 0.2, f.p[1] - 0.4, 2.4, 0, 7); ctx.fill(); });
    }

    function shadow(P) {
      function blob(x, y, rx, ry, al) {
        var g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, 'rgba(0,0,0,' + al + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry); ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore();
      }
      blob(CX + P.root[0], GROUND + 0.5, 30, 5, 0.5);
      P.legs.forEach(function (L) {                            // tighter under a foot that is down
        var q = pt([L.foot.at[0], 0, L.foot.at[2]]), up = clamp((L.foot.at[1] - ANKLE) / 10, 0, 1);
        blob(q[0] + 3 * Math.sin(L.foot.yaw * RAD), q[1] + 0.8, 12, 3, 0.6 * (1 - up));
      });
    }

    return function (P) {
      shadow(P);
      var turned = Math.sin(P.yaw * RAD), far = ease((turned - 0.15) / 0.75);
      var legs = P.legs.slice().sort(function (a, b) { return (a.hip[2] + a.foot.at[2]) - (b.hip[2] + b.foot.at[2]); });
      function dim(o) { return o.side === -1 ? far : 0; }      // his left side falls into shade in profile
      function behind(A) { return A.side === -1 && turned > 0.3; }
      P.arms.forEach(function (A) { if (behind(A)) arm(A, far); });
      hood(P, true);
      leg(legs[0], dim(legs[0]));
      leg(legs[1], dim(legs[1]));
      torso(P);
      var n0 = add(P.chest, P.up, 8.5), n1 = add(P.head, [0, -8, 0]);
      capsule(pt(n0), pt(n1), 4.6, 4.4, C.skinDark);
      hood(P, false);
      cords(P);
      head(P);
      P.arms.forEach(function (A) { if (!behind(A)) arm(A, dim(A)); });
    };
  }

  /* ---------- public API ---------- */
  window.VivekBuddy = {
    pose: pose, start: START, end: END,
    hat: false,                    // js/xmas.js turns this on in season
    create: function (canvas) {
      var dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
      canvas.width = W * dpr; canvas.height = H * dpr;
      var ctx = canvas.getContext('2d'), paint = painter(ctx);
      var raf = 0, begun = 0, waveAt = -9, look = [0, 0], aim = [0, 0], last = 0, arrived = null, mode = 'off';

      function draw(t, clock, wave) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        paint(pose(t, clock, wave, look));
      }
      function frame(now) {
        raf = requestAnimationFrame(frame);
        var s = (now - begun) / 1000, t = START + s;
        if (mode === 'idle' && now - last < 30) return;        // 30fps is plenty while standing
        var dt = Math.min(0.1, (now - last) / 1000); last = now;
        look[0] += (aim[0] - look[0]) * (1 - Math.exp(-6 * dt));
        look[1] += (aim[1] - look[1]) * (1 - Math.exp(-6 * dt));
        var w = s - waveAt, wave = ease(w / 0.4) * (1 - ease((w - 1.9) / 0.5));
        draw(Math.min(t, END), s, wave);
        if (mode === 'walk' && t >= END) mode = 'idle';
        if (arrived && t >= END - 0.35) { var f = arrived; arrived = null; f(); }
        if (mode === 'idle' && w > 2.6) waveAt = -9;
      }
      function go() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); }

      window.addEventListener('pointermove', function (e) {    // he glances at the cursor
        if (mode !== 'idle' || e.pointerType === 'touch') return;
        var r = canvas.getBoundingClientRect();
        aim[0] = clamp((e.clientX - r.left - CX) / 500, -1, 1);
        aim[1] = clamp((r.top + 40 - e.clientY) / 400, -1, 1);
      }, { passive: true });

      return {
        draw: draw,
        stand: function () { draw(END, 1, 0); },               // still pose, for reduced motion
        walkIn: function (done) { mode = 'walk'; arrived = done; begun = performance.now(); go(); },
        wave: function () { var s = (performance.now() - begun) / 1000; if (mode !== 'off' && s - waveAt > 2.6) waveAt = s; },
        pause: function () { cancelAnimationFrame(raf); raf = 0; },
        resume: function () { if (mode !== 'off' && !raf) go(); }
      };
    }
  };
})();
