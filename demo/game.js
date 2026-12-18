"use strict";
const canvas = document.querySelector("canvas"),
  c = canvas.getContext("2d"),
  I = {},
  K = new Set(),
  T = Math.PI * 2,
  cos = Math.cos,
  sin = Math.sin,
  rand = Math.random,
  clamp = (x, a, b) => Math.max(a, Math.min(x, b)),
  dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x),
  red = "#ff503e",
  gold = "#ffcc80",
  ice = "#99f8ff",
  white = "#fff9ef",
  ink = "#071225";
c.scale(1.25, 1.25);
let mode = "load",
  p,
  mobs,
  fx,
  shots,
  clock,
  elapsed = 0,
  freeze,
  shake,
  flood,
  combo,
  kills,
  boss,
  cam,
  spawnAt,
  audio,
  muted = false,
  mouse = null,
  stopAt,
  win,
  flash,
  warning;
function sound(a, b, len = 0.15, vol = 0.055, type = "sine") {
  if (!audio || muted) return;
  const o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime;
  o.type = type;
  o.frequency.value = a;
  o.frequency.exponentialRampToValueAtTime(b, t + len);
  g.gain.value = vol;
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(t + len);
}
function start() {
  mode = "play";
  K.clear();
  mouse = null;
  boss = null;
  win = false;
  p = {
    x: 1200,
    y: 670,
    hp: 100,
    sp: 35,
    inv: 0,
    dash: 0,
    cd: 0,
    atk: 0,
    a: Math.PI,
    face: 1,
    walk: 0,
    idle: 0,
    cast: 0,
    chain: 0,
    cut: 0,
  };
  cam = { x: 560, y: 260 };
  mobs = [];
  fx = [];
  shots = [];
  clock = freeze = shake = combo = kills = flash = 0;
  flood = -1;
  spawnAt = 1.5;
  warning = "";
  for (let j = 0; j < 4; j++) spawn(j % 2, (j * T) / 4 + 0.45, 290);
  sound(240, 700, 0.45);
}
function input(key) {
  if (mode === "load") return;
  audio ??= new AudioContext();
  audio.resume();
  if (key === "KeyM") {
    muted = !muted;
    return;
  }
  if (key === "Escape") {
    if (mode === "play") mode = "pause";
    else if (mode === "pause") mode = "play";
    K.clear();
    mouse = null;
    return;
  }
  if (
    key === "Enter" ||
    key === "Click" ||
    (key === "Space" && mode !== "play")
  ) {
    if (mode === "title" || mode === "end") start();
    else if (mode === "pause") mode = "play";
    return;
  }
  if (key === "KeyR" && mode !== "title") {
    start();
    return;
  }
  if (mode !== "play") return;
  K.add(key);
  if (key === "Space" && !p.cd && !p.cast) {
    let [x, y] = axes();
    p.dir = x || y ? Math.atan2(y, x) : p.a;
    p.cd = 1.25;
    p.dash = 0.17;
    p.inv = 0.32;
    p.parry = true;
    sound(530, 45, 0.25, 0.06, "triangle");
  }
  if (key === "KeyE" && p.sp >= 100 && !p.cast) {
    p.sp = 0;
    p.cast = 0.95;
    p.inv = 1.18;
    p.dash = 0;
    p.pulses = 0;
    p.pending = false;
    p.atk = 0;
    flash = 0.3;
    shake = 8;
    sound(100, 1200, 0.8, 0.1, "triangle");
    sound(160, 34, 1, 0.18);
  }
}
onkeydown = (e) => {
  if (!e.repeat) input(e.code);
};
onkeyup = (e) => K.delete(e.code);
onblur = () => {
  K.clear();
  mouse = null;
  if (mode === "play") mode = "pause";
};
function pointer(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * 1280) / r.width,
    y: ((e.clientY - r.top) * 720) / r.height,
  };
}
canvas.onpointerdown = (e) => {
  if (mode !== "play") input("Click");
  else if (e.button === 2) input("Space");
  else mouse = pointer(e);
};
onpointermove = (e) => {
  if (mouse) mouse = pointer(e);
};
onpointerup = () => (mouse = null);
oncontextmenu = (e) => e.preventDefault();
function axes() {
  return [+K.has("KeyD") - K.has("KeyA"), +K.has("KeyS") - K.has("KeyW")];
}
function move(o, x, y) {
  o.x += x;
  o.y += y;
  let cx = o.x < 1210 ? 621 : 1800,
    cy = 675;
  let dx = o.x - cx,
    dy = o.y - cy;
  let outer = Math.hypot(dx / 576, dy / 488);
  if (outer > 1) {
    let top = 335 + Math.max(0, 1 - Math.abs(o.x - 1210) / 295) * 22;
    if (o.x > 950 && o.x < 1460 && o.y > top - 90 && o.y < 1050)
      o.y = clamp(o.y, top, 962);
    else {
      o.x = cx + dx / outer;
      o.y = cy + dy / outer;
    }
  }
  for (let cx of [621, 1800]) {
    let dx = o.x - cx,
      dy = o.y - cy,
      r = Math.hypot(dx / 439, dy / 367);
    if (r < 1) {
      o.x = cx + dx / (r || 1);
      o.y = cy + dy / (r || 1);
    }
  }
}
const size = [78, 108, 99, 132, 216],
  life = [48, 74, 54, 168, 1540],
  speed = [79, 128, 64, 62, 60];
function spawn(k, a = rand() * T, r = 530) {
  let e = {
    x: p.x,
    y: p.y,
    k,
    hp: life[k],
    cd: 1,
    wind: 0,
    hit: 0,
    seed: rand() * 7,
    enter: 0.48,
  };
  move(e, cos(a) * r, sin(a) * r);
  if (dist(e, p) < 210) {
    e.x = p.x;
    e.y = p.y;
    move(e, 0, p.y > 670 ? -370 : 370);
  }
  if (k === 4) boss = e;
  mobs.push(e);
}
function effect(kind, o, life, opts = {}) {
  fx.push({ kind, x: o.x, y: o.y, life, max: life, ...opts });
}
function sparks(o, col, n) {
  for (let i = 0; i < n; i++) {
    let a = rand() * T,
      v = 70 + rand() * 390;
    effect("spark", o, 0.18 + rand() * 0.32, {
      y: o.y - 34,
      vx: cos(a) * v,
      vy: sin(a) * v - 65,
      col,
    });
  }
}
function label(o, str, col = white) {
  effect("label", o, 0.62, {
    str,
    col,
    x: o.x + rand() * 24 - 12,
    y: o.y - 70,
  });
}
function hit(e, n, a, push = 12, water = false) {
  if (e.hp <= 0 || e.enter > 0) return;
  e.hp -= n;
  e.hit = 0.115;
  move(e, (cos(a) * push) / (e.k + 1), (sin(a) * push) / (e.k + 1));
  sparks(e, water ? ice : gold, 7);
  label(e, n, water ? ice : n >= 70 ? gold : white);
  if (!water && !p.cast) p.sp = Math.min(100, p.sp + 7);
  if (e.hp <= 0) {
    kills++;
    sparks(e, water ? ice : red, 17);
    if (kills % 6 === 0) {
      p.hp = Math.min(100, p.hp + 12);
      label(p, "+12", ice);
    }
    if (e === boss) {
      win = true;
      stopAt = clock + 1;
      shake = 14;
      flash = 0.4;
      sound(530, 38, 1, 0.15);
    }
  }
}
function hurt(n) {
  if (win) return;
  if (p.inv > 0) {
    if (p.parry && p.dash > 0) {
      p.parry = false;
      p.sp = Math.min(100, p.sp + 35);
      freeze = 0.095;
      p.cd = 0.25;
      label(p, "完美闪避", ice);
      sound(780, 1450, 0.35);
    }
    return;
  }
  p.hp -= n;
  p.inv = 0.78;
  shake = 7;
  label(p, "−" + n, red);
  sound(130, 36, 0.23, 0.12, "sawtooth");
  if (p.hp <= 0) {
    p.hp = 0;
    mode = "end";
  }
}
function slash(a, r, power, span, col) {
  effect("slash", p, 0.28, {
    a,
    r,
    span,
    col,
    y: p.y - 38,
    reverse: combo % 2,
  });
  sound(440 + (combo % 3) * 80, 46, 0.18, 0.065, "triangle");
  let landed = false;
  for (let e of mobs)
    if (
      e.enter <= 0 &&
      e.hp > 0 &&
      dist(p, e) < r + size[e.k] * 0.24 &&
      cos(angle(p, e) - a) > Math.cos(span)
    ) {
      hit(e, power, a, combo % 3 === 0 ? 44 : 17);
      landed = true;
    }
  if (landed) {
    freeze = 0.039;
    shake = power > 60 ? 6 : 3;
    sound(180, 32, 0.17, 0.1);
    sound(1930, 580, 0.08, 0.024, "square");
  }
}
function attack(dt) {
  p.atk = Math.max(0, p.atk - dt);
  if (p.cast > 0) {
    p.cast = Math.max(0, p.cast - dt);
    if (p.pulses < 6 && 0.95 - p.cast >= p.pulses * 0.15) {
      let i = p.pulses++,
        a = i * 2.4;
      sparks({ x: p.x + cos(a) * 185, y: p.y + sin(a) * 130 }, gold, 13);
      effect("slash", p, 0.34, {
        a,
        r: 339,
        span: 2.9,
        col: i % 2 ? gold : red,
        y: p.y - 38,
        reverse: i % 2,
      });
      effect("beam", p, 0.32, { a, col: i % 2 ? gold : red });
      for (let e of mobs)
        if (dist(p, e) < 368)
          hit(e, i === 5 ? 108 : 36, angle(p, e), i === 5 ? 68 : 0);
      shake = i === 5 ? 11 : 4;
      sound(620 + i * 110, 68, 0.22, 0.08, "triangle");
    }
    return;
  }
  if (p.dash > 0) return;
  if (p.atk === 0) {
    let target = mobs
      .filter((e) => e.enter <= 0 && e.hp > 0)
      .sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (mouse || (target && dist(target, p) < 174 + size[target.k] * 0.24)) {
      p.a = mouse
        ? angle({ x: p.x - cam.x, y: p.y - cam.y - 45 }, mouse)
        : angle(p, target);
      p.face = cos(p.a) > 0 ? -1 : 1;
      p.atk = 0.65;
      p.pending = true;
      p.cut = combo++ % 3;
    }
  }
  if (p.pending && p.atk <= 0.49) {
    p.pending = false;
    slash(
      p.a,
      p.cut === 2 ? 224 : 192,
      p.cut === 2 ? 79 : 43,
      p.cut === 2 ? 1.95 : 1.37,
      p.cut === 2 ? gold : red,
    );
  }
}
function update(dt) {
  if (freeze > 0) {
    freeze -= dt;
    return;
  }
  clock += dt;
  shake = Math.max(0, shake - dt * 38);
  flash = Math.max(0, flash - dt);
  if (win && clock > stopAt) {
    mode = "end";
    return;
  }
  let [x, y] = axes(),
    a = Math.atan2(y, x);
  for (let key of ["inv", "dash", "cd"]) p[key] = Math.max(0, p[key] - dt);
  if (p.dash) {
    move(p, cos(p.dir) * dt * 1160, sin(p.dir) * dt * 1160);
    effect("ghost", p, 0.2, { face: p.face });
  } else if (x || y) {
    p.walk += dt;
    p.idle = 0;
    if (x && !p.atk) {
      p.face = -Math.sign(x);
      p.a = a;
    }
    move(p, cos(a) * dt * 251, sin(a) * dt * 251);
  } else {
    p.walk = 0;
    p.idle += dt;
  }
  p.sp = Math.min(100, p.sp + dt * 2.7);
  if (clock > spawnAt && !win) {
    if (mobs.length < 14) {
      let k = rand();
      spawn(k < 0.19 && clock > 12 ? 3 : k < 0.39 ? 2 : k < 0.66 ? 1 : 0);
    }
    spawnAt = clock + (boss ? 2.6 : Math.max(0.67, 1.35 - clock * 0.017));
  }
  if (!boss && clock >= 42) {
    spawn(4, 0, 395);
    sound(280, 46, 1, 0.14, "triangle");
  }
  attack(dt);
  flood = (clock + 10) % 18;
  warning =
    flood < 2
      ? "闸门预警   /   " + (2 - flood).toFixed(1) + " s"
      : flood < 7
        ? "泄洪中   ←   向上下移动避让"
        : "";
  if (flood < dt) sound(420, 680, 1, 0.1);
  if (flood >= 2 && flood < 7) {
    for (let o of [p, ...mobs])
      if (o.x >= 1050 && o.x < 1370 && Math.abs(o.y - 673) < 99) {
        if (o === p) {
          if (!p.inv) move(p, -dt * 146, 0);
        } else {
          move(o, -dt * (o.k === 4 ? 40 : 365), 0);
          if (o.x < 1073 && o.k !== 4) {
            hit(o, o.k === 3 ? 90 : Math.max(1, o.hp), Math.PI, 0, true);
            move(o, 0, -140);
          }
        }
      }
  }
  for (let e of mobs) {
    if (e.hp <= 0) continue;
    e.hit -= dt;
    e.enter -= dt;
    if (e.enter > 0) continue;
    let d = dist(e, p),
      a = angle(e, p),
      k = e.k;
    if (e.wind > 0) {
      e.wind -= dt;
      if (e.wind <= 0) {
        if (e.zone) {
          effect("ring", e.zone, 0.38, { r: e.radius, col: red });
          if (dist(e.zone, p) < e.radius) hurt(k === 4 ? 16 : 10);
          e.zone = null;
        } else {
          let count = k === 4 ? 12 : k === 2 ? 3 : 1;
          for (let j = 0; j < count; j++)
            shots.push({
              x: e.x,
              y: e.y,
              a:
                e.aim +
                (k === 4 ? (j * T) / count : (j - (count - 1) / 2) * 0.24),
              life: 3,
              v: k === 4 ? 181 : 205,
            });
        }
        e.cd = k === 4 ? 1.15 : k === 2 ? 2.7 : 1.35;
      }
      continue;
    }
    e.cd -= dt;
    let ranged = k === 2 || (k === 4 && !e.next);
    if (e.cd <= 0 && d < (ranged ? 475 : k === 4 ? 235 : k === 3 ? 143 : 88)) {
      e.aim = a;
      e.next = !e.next;
      e.wind = e.full = ranged ? 0.7 : k >= 3 ? 0.93 : 0.55;
      if (!ranged) {
        e.zone = { x: p.x, y: p.y };
        e.radius = k === 4 ? 151 : k === 3 ? 109 : 68;
      }
    } else if (d > (ranged ? 245 : 49)) {
      let v = speed[k] * dt * (e.hit > 0 ? 0.2 : 1);
      for (let cx of [621, 1800]) {
        let bx = (e.x - cx) / 439,
          by = (e.y - 675) / 367;
        if (Math.hypot(bx, by) < 1.1 && bx * cos(a) + by * sin(a) < -0.1) {
          let direction = Math.sign(bx * sin(a) - by * cos(a)) || 1;
          a = Math.atan2(by, bx) + direction * 1.55;
        }
      }
      move(e, v * cos(a), v * sin(a));
    }
    for (let b of mobs)
      if (e !== b && dist(e, b) < (size[k] + size[b.k]) * 0.24) {
        let q = angle(b, e);
        move(e, cos(q) * dt * 57, sin(q) * dt * 57);
      }
  }
  for (let s of shots) {
    s.x += cos(s.a) * dt * s.v;
    s.y += sin(s.a) * dt * s.v;
    s.life -= dt;
    if (dist(s, p) < 30) {
      hurt(7);
      s.life = 0;
    }
  }
  shots = shots.filter((s) => s.life > 0);
  mobs = mobs.filter((e) => e.hp > 0);
  for (let f of fx) {
    f.life -= dt;
    if (f.kind === "spark") {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 800 * dt;
    }
  }
  fx = fx.filter((f) => f.life > 0);
  cam.x += (clamp(p.x - 640, 0, 1099) - cam.x) * dt * 7;
  cam.y += (clamp(p.y - 420, 0, 745) - cam.y) * dt * 7;
}
function box(x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}
function text(s, x, y, n = 18, col = white, align = "left", weight = 600) {
  c.textAlign = align;
  c.font =
    weight +
    " " +
    n +
    'px "Segoe UI","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  c.fillStyle = col;
  c.fillText(s, x, y);
}
function ellipse(x, y, w, h, col, line = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, T);
  if (line) {
    c.strokeStyle = col;
    c.lineWidth = line;
    c.stroke();
  } else {
    c.fillStyle = col;
    c.fill();
  }
}
function line(x, y, X, Y, col, w = 1) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(X, Y);
  c.stroke();
}
function gradient(x, y, X, Y, ...cols) {
  let g = c.createLinearGradient(x, y, X, Y);
  cols.forEach((v, i) => g.addColorStop(i / (cols.length - 1), v));
  return g;
}
function motes(t) {
  for (let j = 0; j < 88; j++) {
    let x = ((j * 213.8 + t * 13) % 1320) - 20,
      y = ((j * 179.26 + 800 - ((t * 14) % 800)) % 800) - 30;
    c.globalAlpha = 0.52 + 0.42 * sin(t * 1.3 + j);
    ellipse(x, y, (j % 3) + 1, 1.3, j % 3 ? ice : "#e3bbff");
  }
  c.globalAlpha = 1;
}
function frame(key, index, face, x, y, s = 183) {
  c.save();
  c.translate(x, y);
  c.scale(face, 1);
  c.drawImage(
    I[key],
    (index % 6) * 256,
    Math.floor(index / 6) * 256,
    256,
    256,
    -s / 2,
    (-s * 194) / 256,
    s,
    s,
  );
  c.restore();
}
function hero() {
  let { x, y, walk, face, atk, cast, dash } = p;
  c.save();
  c.shadowColor = cast ? "#ffb556" : "#c4ffff";
  c.shadowBlur = cast ? 19 : 6;
  if (p.inv > 0 && !dash && !cast)
    c.globalAlpha = 0.74 + 0.24 * cos(clock * 49);
  if (cast) frame("cut2", Math.floor((0.95 - cast) * 46) % 18, face, x, y);
  else if (dash)
    frame("run1", Math.floor(clock * 38) % 12, cos(p.dir) > 0 ? -1 : 1, x, y);
  else if (atk)
    frame("cut" + p.cut, Math.floor((0.65 - atk) * 27.6), face, x, y);
  else if (walk) frame("pace0", Math.floor(walk * 25) % 15, face, x, y);
  else frame("ready", Math.round(17 - 17 * cos(p.idle * 1.55)), face, x, y);
  c.restore();
}
const crops = [
  [0, 29, 367, 358],
  [391, 20, 443, 354],
  [860, 0, 383, 384],
  [4, 401, 408, 438],
  [421, 388, 450, 452],
];
function enemy(e) {
  const k = e.k,
    w = size[k],
    s = sin(clock * (k === 4 ? 3 : 10) + e.seed),
    h = w * (1 + s * 0.034);
  c.save();
  c.translate(e.x, e.y);
  c.scale(e.x < p.x ? 1 : -1, 1);
  c.rotate(e.hit > 0 ? 0.13 : e.wind > 0 ? 0.075 : s * 0.035);
  if (e.enter > 0) c.globalAlpha = 1 - e.enter / 0.48;
  if (e.hit > 0) c.filter = "brightness(245%) saturate(50%)";
  c.drawImage(
    I.enemies,
    ...crops[k],
    -w / 2,
    -h * 0.88 - (k === 2 ? 14 : 0),
    w,
    h,
  );
  c.restore();
  if (e.hp < life[k] && k !== 4) {
    box(e.x - 21, e.y - w * 0.86 - 12, 42, 4, ink);
    box(e.x - 21, e.y - w * 0.86 - 12, (42 * e.hp) / life[k], 3, red);
  }
}
function telegraph(e) {
  if (e.wind <= 0) return;
  let r = 1 - e.wind / e.full;
  if (e.zone) {
    let { x, y } = e.zone,
      R = e.radius;
    ellipse(x, y, R, R, "#7f142452");
    ellipse(x, y, R * r, R * r, "#ff482b5a");
    ellipse(x, y, R, R, "#ffac72", 2);
  } else {
    let n = e.k === 4 ? 12 : 3;
    for (let j = 0; j < n; j++) {
      let a = e.aim + (e.k === 4 ? (j * T) / n : (j - 1) * 0.24);
      line(
        e.x,
        e.y - 25,
        e.x + cos(a) * 420,
        e.y - 25 + sin(a) * 420,
        "#ff613888",
        2,
      );
    }
  }
}
function flow() {
  if (flood > 8) return;
  c.save();
  c.beginPath();
  c.rect(1050, 574, 320, 198);
  c.clip();
  if (flood < 2) {
    box(1050, 574, 320, 198, "#ff9e2933");
    c.setLineDash([12, 7]);
    c.strokeStyle = gold;
    c.lineWidth = 6;
    c.stroke();
    c.setLineDash([]);
  } else {
    c.globalAlpha = clamp(8 - flood, 0, 1);
    box(
      1050,
      574,
      320,
      198,
      gradient(1050, 0, 1370, 0, "#b0ffffbd", "#0a72ad99", "#93f9ffbd"),
    );
    for (let j = 0; j < 120; j++) {
      let x = 1390 - ((clock * (375 + (j % 11) * 37) + j * 137) % 440),
        y = 574 + ((j * 27.6) % 198);
      line(
        x,
        y,
        x + 42 + (j % 46),
        y + sin(clock * 8 + j) * 5,
        "#ccffff88",
        1 + (j % 3),
      );
    }
  }
  for (let i = 0; i < 6; i++) {
    let x = 1050 + i * 70 - ((clock * 110) % 70);
    line(x, 673, x + 22, 651, "#ffffff99", 3);
    line(x, 673, x + 22, 695, "#ffffff99", 3);
  }
  c.restore();
}
function effectDraw(f) {
  let r = f.life / f.max,
    u = 1 - r;
  c.save();
  c.translate(f.x, f.y);
  c.globalAlpha = Math.min(1, 2 * r);
  switch (f.kind) {
    case "ghost":
      c.globalAlpha = r * 0.48;
      frame("run1", 4, f.face, 0, 0);
      break;
    case "spark":
      line(0, 0, f.vx * 0.04, f.vy * 0.04, f.col, 2 * r + 1);
      break;
    case "label":
      c.shadowBlur = 5;
      c.shadowColor = "#020315";
      text(f.str, 0, -u * 54, 20 + 5 * r, f.col, "center", 800);
      break;
    case "ring":
      ellipse(0, 0, f.r * (1 - 0.4 * r), f.r * (1 - 0.4 * r), "#ff452850");
      ellipse(0, 0, f.r, f.r, f.col, 8 * r);
      break;
    case "beam":
      c.rotate(f.a);
      c.globalCompositeOperation = "lighter";
      box(
        -370,
        -11 * r,
        740,
        22 * r,
        gradient(-370, 0, 370, 0, "#ff211100", f.col, "#ff421100"),
      );
      box(-303, -2 * r, 606, 4 * r, white);
      break;
    case "slash": {
      c.scale(1, 0.85);
      c.rotate(f.a);
      if (f.reverse) c.scale(1, -1);
      const R = f.r * (0.8 + 0.25 * u),
        end = f.span * (Math.min(2, u * 8) - 1),
        begin = -f.span + u * u * f.span * 1.94;
      c.shadowColor = f.col;
      c.shadowBlur = 9;
      for (let j = 0; j < 12; j++) {
        let a = begin + ((end - begin) * j) / 12,
          d = R * (0.85 + (0.24 * j) / 12) + sin(j * 75) * 9;
        line(
          cos(a) * d,
          sin(a) * d,
          cos(a + 0.06) * d,
          sin(a + 0.06) * d,
          j % 2 ? gold : red,
          2 * r,
        );
      }
      for (let [w, col] of [
        [56, "#b5062760"],
        [24, f.col],
        [6, "#fff5c7"],
      ]) {
        c.beginPath();
        for (let j = 0; j <= 42; j++) {
          let v = j / 42,
            a = begin + (end - begin) * v,
            rad = R * (0.77 + 0.23 * v);
          c.lineTo(cos(a) * rad, sin(a) * rad);
        }
        for (let j = 42; j >= 0; j--) {
          let v = j / 42,
            a = begin + (end - begin) * v,
            rad =
              R * (0.77 + 0.23 * v) - w * Math.pow(sin(v * 3.14159), 0.6) * r;
          c.lineTo(cos(a) * rad, sin(a) * rad);
        }
        c.fillStyle = col;
        c.fill();
      }
      break;
    }
  }
  c.restore();
}
function world() {
  c.save();
  c.translate(-cam.x + (rand() - 0.5) * shake, -cam.y + (rand() - 0.5) * shake);
  c.drawImage(I.map, 0, 0, 2379, 1488);
  box(0, 0, 2379, 1488, "#0d173326");
  flow();
  for (let e of mobs) telegraph(e);
  for (let o of [...mobs, p]) {
    let s = o === p ? 42 : size[o.k] * 0.41;
    ellipse(o.x, o.y, s, 11, "#07102660");
  }
  for (let f of fx) if (f.kind === "ghost") effectDraw(f);
  for (let e of [...mobs, p].sort((a, b) => a.y - b.y))
    e === p ? hero() : enemy(e);
  for (let s of shots) {
    ellipse(s.x, s.y - 23, 15, 15, "#ff301c5a");
    ellipse(s.x, s.y - 23, 9, 9, "#ae1d0b");
    ellipse(s.x, s.y - 23, 6, 6, gold);
  }
  if (p.cast) box(cam.x, cam.y, 1280, 720, "#2b00192a");
  for (let f of fx) if (f.kind !== "ghost") effectDraw(f);
  c.restore();
  if (flash > 0) box(0, 0, 1280, 720, "rgba(255,236,195," + flash + ")");
  motes(clock);
}
function hud() {
  box(0, 0, 1280, 137, gradient(0, 0, 0, 137, "#040d21e8", "#09142900"));
  box(0, 588, 1280, 132, gradient(0, 588, 0, 720, "#00061100", "#020b1cf0"));
  c.save();
  c.beginPath();
  c.rect(29, 25, 69, 69);
  c.clip();
  c.drawImage(I.face, 18, 10, 106, 159);
  c.restore();
  box(25, 25, 4, 69, red);
  text("赤刃明霄陈", 112, 46, 21);
  text(p.hp + " / 100", 357, 46, 15, white, "right");
  box(112, 56, 245, 10, ink);
  box(112, 56, (245 * p.hp) / 100, 10, p.hp < 31 ? red : ice);
  box(112, 72, 245, 5, ink);
  box(112, 72, (245 * p.sp) / 100, 5, gold);
  text("双环泵站   /   01", 1248, 43, 19, white, "right");
  text(
    "歼灭   " + kills + "      " + (muted ? "静音" : "M  音效"),
    1248,
    72,
    16,
    ice,
    "right",
  );
  if (boss) {
    text("黑流之主   ·   枯冠", 640, 41, 21, white, "center");
    box(433, 54, 414, 8, ink);
    box(433, 54, (414 * Math.max(0, boss.hp)) / life[4], 8, red);
    if (
      Math.abs(boss.x - cam.x - 640) > 615 ||
      Math.abs(boss.y - cam.y - 360) > 325
    ) {
      let a = angle({ x: cam.x + 640, y: cam.y + 360 }, boss);
      text(
        "◆ 首领",
        640 + cos(a) * 525,
        360 + sin(a) * 236,
        17,
        gold,
        "center",
      );
    }
  } else
    text(
      "首领降临    " + Math.ceil(42 - clock) + " s",
      640,
      49,
      20,
      white,
      "center",
    );
  if (warning) {
    box(480, 91, 320, 36, "#091322de");
    text(warning, 640, 116, 17, flood < 2 ? gold : ice, "center");
  }
  text(
    "WASD   移动      按住左键   定向斩击      ESC   暂停",
    30,
    0.85,
    16,
    white,
  );
  for (let [x, key, name, status, done] of [
    [827, "空格", "闪避", p.cd ? p.cd.toFixed(1) + "s" : "就绪", !p.cd],
    [
      1040,
      "E",
      "赤霄 · 破流",
      p.sp >= 100 ? "释放" : Math.floor(p.sp) + "%",
      p.sp >= 100,
    ],
  ]) {
    box(x, 644, 205, 53, done ? "#0c172de8" : "#061023ac");
    box(x, 695, 205, 2, done ? gold : "#687b98");
    text(key, x + 13, 677, 16, gold);
    text(name, x + 56 - (key === "E" ? 16 : 0), 677, 18);
    text(status, x + 193, 677, 15, done ? gold : ice, "right");
  }
  if (clock < 5)
    text(
      "靠近敌人自动挥剑   ·   完美闪避可快速回能",
      640,
      594,
      18,
      white,
      "center",
    );
}
function title() {
  c.drawImage(I.map, 0, -65, 1280, 800);
  box(0, 0, 1280, 720, "#040b21a0");
  c.drawImage(I.chen, 236 + sin(elapsed * 0.55) * 5, -26, 1110, 777);
  box(
    0,
    0,
    1280,
    720,
    gradient(0, 0, 780, 0, "#050c1bff", "#091227db", "#0a132000"),
  );
  box(0, 550, 1280, 170, gradient(0, 550, 0, 720, "#00000000", "#030818ec"));
  motes(elapsed);
  box(75, 105, 36, 4, red);
  text("BLACKFLOW     /     FIELD TEST     01", 127, 112, 15, ice);
  text("沉沦者的黑流树海", 72, 200, 31, white);
  text("赤霄试锋", 67, 301, 88, white, "left", 900);
  text("双环泵站     /     赤刃明霄陈", 77, 352, 22, gold);
  line(76, 395, 450, 395, "#aac8e877");
  text("撑过前哨围攻，击败黑流之主。", 76, 443, 20);
  text("闸门开启时，借水流将追兵冲入深潭。", 76, 477, 18, "#c1cfde");
  box(76, 539, 324, 66, "#ed4835");
  text("开始作战", 99, 581, 24);
  text("ENTER   →", 376, 580, 16, white, "right");
  text("WASD  移动      空格  闪避      E  赤霄·破流", 77, 656, 17);
  text("F11   全屏     /     v0.3", 1220, 656, 15, white, "right");
}
function draw() {
  if (mode === "load") {
    box(0, 0, 1280, 720, ink);
    text("正在进入双环泵站…", 640, 360, 22, ice, "center");
    return;
  }
  if (mode === "title") {
    title();
    return;
  }
  world();
  hud();
  if (mode === "pause" || mode === "end") {
    box(0, 0, 1280, 720, "#020918cd");
    text("B L A C K F L O W    /    0 1", 640, 225, 16, ice, "center");
    text(
      mode === "pause" ? "作战暂停" : win ? "作战完成" : "作战失败",
      640,
      317,
      58,
      white,
      "center",
    );
    text(
      "双环泵站    /    " + clock.toFixed(1) + " 秒    /    歼灭 " + kills,
      640,
      369,
      20,
      gold,
      "center",
    );
    text(
      mode === "pause"
        ? "ESC  继续      R  重新开始      M  音效"
        : "按 ENTER 重新挑战",
      640,
      475,
      20,
      white,
      "center",
    );
  }
}
let last = performance.now();
function tick(t) {
  let dt = clamp((t - last) * 0.001, 0, 0.05);
  last = t;
  elapsed += dt;
  if (mode === "play") update(dt);
  draw();
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
Promise.all(
  [
    "map",
    "face",
    "chen",
    "enemies",
    "ready",
    "pace0",
    "run1",
    "cut0",
    "cut1",
    "cut2",
  ].map(async (k) => {
    let im = (I[k] = new Image());
    im.src =
      "assets/" +
      ({ map: "map.png", chen: "chen.png", face: "face0.webp" }[k] ||
        k + ".webp");
    await im.decode();
  }),
).then(() => (mode = "title"));
