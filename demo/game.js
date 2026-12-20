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
// Contact is the zero point of each rig curve, shared by damage, audio and the blade trail.
const cuts = [
  {
    duration: 0.56,
    contact: 0.19,
    reach: 164,
    damage: 41,
    stop: 0.038,
  },
  {
    duration: 0.49,
    contact: 0.145,
    reach: 172,
    damage: 44,
    stop: 0.023,
  },
  {
    duration: 0.77,
    contact: 0.26,
    reach: 198,
    damage: 82,
    stop: 0.074,
  },
];
function nearest(o, range) {
  let best = null;
  for (let e of mobs)
    if (e.hp > 0 && e.enter <= 0 && dist(o, e) < range) {
      range = dist(o, e);
      best = e;
    }
  return best;
}
function steel(heavy = false) {
  if (!audio?.createBuffer || muted) return;
  let len = heavy ? 0.22 : 0.103,
    b = audio.createBuffer(
      1,
      Math.floor(audio.sampleRate * len),
      audio.sampleRate,
    ),
    data = b.getChannelData(0);
  for (let i = 0; i < data.length; i++)
    data[i] = (rand() * 2 - 1) * Math.pow(1 - i / data.length, 4);
  const src = audio.createBufferSource(),
    filter = audio.createBiquadFilter(),
    g = audio.createGain();
  src.buffer = b;
  filter.type = "bandpass";
  filter.frequency.value = heavy ? 2400 : 4600;
  filter.frequency.exponentialRampToValueAtTime(420, audio.currentTime + len);
  g.gain.value = 0.36;
  src.connect(filter).connect(g).connect(audio.destination);
  src.start();
  sound(heavy ? 756 : 1298, heavy ? 660 : 1150, 0.31, 0.035);
}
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
let loadout = 0;
const names = ["全技能试用", "赤霄·奔夜", "赤霄·绝影-驰", "赤霄·天喟"];
const equipped = (n) => !loadout || loadout === n;
const chaseStep = 0.098,
  chaseTime = 1.15;
const releaseTime = 0.46,
  boostTime = 6;
const empowered = cuts.map((cut, i) => ({
  ...cut,
  reach: [224, 236, 278][i],
  damage: [66, 73, 132][i],
  stop: [0.05, 0.035, 0.095][i],
}));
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
    qcd: 0,
    night: 0,
    follow: [],
    rush: 0,
    recoil: 0,
    streak: 0,
    until: 0,
    counter: false,
    sp: 35,
    boost: 0,
    hot: false,
    inv: 0,
    dash: 0,
    cd: 0,
    atk: 0,
    a: Math.PI,
    face: 1,
    walk: 0,
    guard: 0,
    brake: 0,
    fast: 0,
    nextFoot: 0,
    idle: 0,
    cast: 0,
    chain: 0,
    cut: 0,
  };
  cam = { x: 560, y: 260 };
  mobs = [];
  fx = [];
  dragons = [];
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
  if (mode === "title" && /^Digit[0-3]$/.test(key)) {
    loadout = Number(key.at(-1));
    return;
  }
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
    if (p) p.buffer = null;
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
  if ((key === "KeyQ" && !equipped(2)) || (key === "KeyE" && !equipped(3)))
    return;
  if (["KeyQ", "KeyE", "Space"].includes(key)) {
    const remain = Math.max(
      p.rush,
      p.cast,
      key === "Space" ? p.cd : key === "KeyQ" ? Math.max(p.dash, p.qcd) : 0,
    );
    if (remain > 0) {
      if (remain <= 0.16) p.buffer = { key, until: clock + 0.22 };
      return;
    }
    p.buffer = null;
  }
  if (key === "KeyQ" && !p.qcd && !p.cast && !p.dash) {
    const target = nearest(p, 398);
    if (!target) {
      label(p, "范围内无目标", ice);
      return;
    }
    p.counter = false;
    p.skill = clock;
    Object.assign(p, {
      rush: chaseTime,
      limit: 10,
      span: chaseTime,
      qcd: 7,
      inv: chaseTime + 0.12,
      atk: 0,
      pending: false,
      focus: target,
      anchor: { x: target.x, y: target.y },
      strikes: 0,
    });
    const dest = { x: target.x, y: target.y - size[target.k] * 0.42 },
      origin = { x: p.x, y: p.y - 38 };
    effect("thread", origin, 0.19, {
      a: angle(origin, dest),
      d: dist(origin, dest),
      col: red,
    });
    sound(240, 1320, 0.25);
  }
  if (key === "Space" && !p.cd && !p.cast && !p.rush) {
    p.pending = false;
    p.atk = 0;
    let [x, y] = axes();
    p.dir = x || y ? Math.atan2(y, x) : p.a;
    p.cd = 1.25;
    p.dash = 0.17;
    p.fast = 0.58;
    if (equipped(1)) {
      p.night = 1.12;
      effect("ribbon", p, 0.34, { a: p.dir, reach: 192, col: ice });
    }
    p.brake = 0;
    p.inv = 0.32;
    p.parry = true;
    p.trail = 0;
    p.face = cos(p.dir) > 0 ? -1 : 1;
    effect("wake", p, 0.32, { a: p.dir, col: ice });
    sound(530, 45, 0.25, 0.06, "triangle");
  }
  if (key === "KeyE" && p.sp >= 100 && !p.boost && !p.cast && !p.rush) {
    p.sp = 0;
    p.skill = clock;
    p.cast = 0.95;
    p.inv = 1.18;
    p.dash = 0;
    p.counter = false;
    p.pulses = 0;
    p.hot = false;
    combo = 0;
    p.chain = 0;
    p.pending = false;
    p.atk = 0;
    p.aim = mouse
      ? angle({ x: p.x - cam.x, y: p.y - cam.y - 36 }, mouse)
      : angle(p, nearest(p, 600) || { x: p.x + cos(p.a), y: p.y + sin(p.a) });
    effect("seal", p, 0.9, { col: red });
    flash = 0.075;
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
  if (p) p.buffer = null;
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
const size = [63, 86, 80, 108, 182],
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
  const item = { kind, x: o.x, y: o.y, life, max: life, ...opts };
  fx.push(item);
  if (
    kind === "blade" ||
    kind === "slash" ||
    kind === "wave" ||
    kind === "trace"
  ) {
    const duration = life + 0.33;
    fx.push({
      ...item,
      kind: "embers",
      source: kind,
      life: duration,
      max: duration,
    });
  }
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
  const numeric = typeof str === "number";
  if (numeric && (p.rush || p.cast)) {
    const prev = fx.find(
      (f) => f.kind === "label" && f.owner === o && f.skill === p.skill,
    );
    if (prev) {
      prev.str += str;
      prev.life = prev.max;
      prev.col = gold;
      prev.x = o.x;
      prev.y = o.y - size[o.k] * 0.9 - 13;
      return;
    }
  }
  effect("label", o, 0.62, {
    owner: o,
    skill: numeric && (p.rush || p.cast) ? p.skill : null,
    str,
    col,
    x: o.x + rand() * 24 - 12,
    y: o.y - (numeric ? size[o.k] * 0.9 + 13 : 92),
  });
}
function hit(e, n, a, push = 12, water = false) {
  if (e.hp <= 0 || e.enter > 0) return;
  e.previousHp = Math.max(e.hp, e.previousHp || 0);
  e.hp -= n;
  const heavy = n >= 70;
  const weight = [1, 0.84, 0.92, 0.48, 0.29][e.k];
  const force = weight * (heavy ? 1.36 : n < 38 ? 0.72 : 1);
  e.impact = a;
  e.hitSpan = heavy ? 0.32 : 0.235;
  e.hit = e.hitSpan;
  e.force = force;
  e.lift = !water && !p.cast && !p.rush && p.cut === 1 && e.k < 3;
  e.knockX = (e.knockX || 0) + (cos(a) * push) / (e.k + 1);
  e.knockY = (e.knockY || 0) + (sin(a) * push) / (e.k + 1);
  e.hitFace = e.x < p.x ? 1 : -1;
  e.hitTone = water ? ice : heavy ? gold : "#ffe2c1";
  e.hitStyle = p.rush ? p.strikes % 2 : p.cut;
  if (!water) {
    p.streak = clock < p.until ? p.streak + 1 : 1;
    p.until = clock + 1.72;
    effect("contact", e, n >= 70 ? 0.27 : 0.18, {
      a: a + (p.cut === 1 ? -0.75 : 0.65),
      weight: p.rush ? 0.52 : n >= 70 ? 1.55 : 1,
      col: n >= 70 ? gold : "#ff7441",
      y: e.y - size[e.k] * 0.43,
    });
  }

  sparks(e, water ? ice : gold, 7);
  label(e, n, water ? ice : n >= 70 ? gold : white);
  if (!water && !p.cast) p.sp = Math.min(100, p.sp + 7);
  if (e.hp <= 0) {
    kills++;
    effect("defeat", e, water ? 0.3 : heavy ? 0.46 : 0.36, {
      force,
      lift: e.lift,
      water,
      k: e.k,
      face: e.x < p.x ? 1 : -1,
      a,
      col: water ? ice : gold,
    });
    sparks(e, water ? ice : red, 17);
    if (kills % 6 === 0) {
      p.hp = Math.min(100, p.hp + 12);
      label(p, "+12", ice);
    }
    if (e === boss) {
      win = true;
      stopAt = clock + 1;
      shake = 14;
      flash = 0.19;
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
      freeze = 0.075;
      p.counter = true;
      effect("seal", p, 0.45, { col: ice });
      p.cd = 0.25;
      label(p, "完美闪避", ice);
      sound(780, 1450, 0.35);
    }
    return;
  }
  p.hp -= n;
  p.recoil = 0.24;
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
  const hot = p.hot && col !== ice;
  effect(
    col === ice ? "slash" : "blade",
    p,
    hot ? 0.46 : power > 60 ? 0.36 : 0.29,
    {
      hot,
      a,
      r,
      span,
      col,
      y: p.y - 43,
      reverse: (p.cut === 1) !== (p.face === 1),
      tilt: [0.06, 0.54, -0.18][p.cut],
      basic: col === ice ? undefined : p.cut,
    },
  );
  if (hot && p.cut === 2) effect("seal", p, 0.4, { col: gold });
  if (p.cut === 2 && col !== ice && !hot)
    effect("ribbon", p, 0.23, {
      a,
      reach: r,
      col: gold,
      y: p.y - 43,
      beam: true,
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
      const delta = angle(p, e) - a;
      const direction = a + 0.78 * Math.atan2(sin(delta), cos(delta));
      hit(e, power, direction, p.cut === 2 ? 47 : 17);
      if (p.night && e.hp > 0)
        p.follow.push({
          e,
          direction,
          delay: 0.096,
          damage: Math.ceil(power * 0.55),
        });
      landed = true;
    }
  if (landed) {
    freeze = (hot ? empowered : cuts)[p.cut].stop;
    steel(power > 60);
    if (power > 60) sound(89, 26, 0.28, 0.16, "triangle");
    shake = power > 60 ? 6 : 2.2;
    sound(180, 32, 0.17, 0.1);
    sound(1930, 580, 0.08, 0.024, "square");
  }
}
function attack(dt) {
  advanceDragons(dt);
  if (p.boost > 0) {
    p.boost = Math.max(0, p.boost - dt);
    if (!p.boost) combo = 0;
  }
  p.atk = Math.max(0, p.atk - dt);
  for (let j = p.follow.length - 1; j >= 0; j--) {
    const strike = p.follow[j];
    if ((strike.delay -= dt) > 0) continue;
    p.follow.splice(j, 1);
    const { e, direction, damage } = strike;
    if (e.hp <= 0) continue;
    effect("trace", e, 0.23, {
      a: direction - 0.88,
      col: ice,
      length: 105,
      y: e.y - size[e.k] * 0.43,
    });
    hit(e, damage, direction, 5);
    sound(970, 220, 0.12, 0.03);
  }
  if (p.rush > 0) {
    p.rush = Math.max(0, p.rush - dt);
    if (
      p.strikes < p.limit &&
      p.span - p.rush >= 0.068 + p.strikes * chaseStep
    ) {
      let t = p.focus;
      if (t.hp <= 0 || dist(t, p) > 480)
        t = p.focus = nearest(t, 250) || nearest(p, 398);
      if (!t || dist(t, p) > 480) {
        p.rush = 0;
        p.inv = Math.min(p.inv, 0.14);
        return;
      }
      const j = p.strikes++,
        a = angle(p, t),
        dir = a + (j % 2 ? -0.84 : 0.84) + 0.24 * sin(j * 2),
        final = j === p.limit - 1;
      p.a = a;
      p.face = cos(a) > 0 ? -1 : 1;
      if (j && t !== p.lastTarget) {
        const from = p.lastTarget;
        const origin = { x: from.x, y: from.y - size[from.k] * 0.42 };
        const dest = { x: t.x, y: t.y - size[t.k] * 0.42 };
        effect("thread", origin, 0.21, {
          a: angle(origin, dest),
          d: dist(origin, dest),
          col: red,
        });
      }
      p.lastTarget = t;
      p.anchor = { x: t.x, y: t.y, k: t.k };
      hit(t, final ? 36 : 12, dir, 3);
      if (t.hp <= 0 && p.limit < 15 && (nearest(t, 250) || nearest(p, 398))) {
        p.limit++;
        p.span += chaseStep;
        p.rush += chaseStep;
        p.inv += chaseStep;
      }
      const finish = final && p.strikes === p.limit;
      effect("hunt", t, finish ? 0.39 : 0.174, {
        j,
        last: finish,
        y: t.y - size[t.k] * 0.42,
      });
      steel(final);
      shake = final ? 5 : 1;
      if (final) freeze = 0.046;
    }
    return;
  }
  if (p.cast > 0) {
    p.cast = Math.max(0, p.cast - dt);
    let [x, y] = axes();
    const desired = mouse
      ? angle({ x: p.x - cam.x, y: p.y - cam.y - 36 }, mouse)
      : x || y
        ? Math.atan2(y, x)
        : p.aim;
    p.aim += clamp(
      Math.atan2(sin(desired - p.aim), cos(desired - p.aim)),
      -dt * 6,
      dt * 6,
    );
    if (!p.pulses) {
      const first = seekDragon(p, 57 + flight * dragonSpeed);
      if (first) p.aim = angle(p, first);
    }
    p.face = cos(p.aim) > 0 ? -1 : 1;
    if (!p.pulses && 0.95 - p.cast >= releaseTime) {
      p.pulses = 1;
      const shot = launchDragon(p, p.aim);
      dragons.push(shot);
      advanceDragon(shot, 0.95 - p.cast - releaseTime);
      effect("slash", p, 0.48, {
        skill: true,
        a: p.aim,
        r: 216,
        span: 2.35,
        col: gold,
        y: p.y - 37,
        tilt: -0.12,
      });
      for (const e of mobs) if (dist(e, p) < 216) hit(e, 65, angle(p, e), 46);
      freeze = 0.082;
      shake = 9;
      flash = 0.052;
      steel(true);
      sound(97, 24, 0.56, 0.2, "triangle");
    }
    if (!p.cast) {
      p.boost = boostTime;
      combo = 0;
      label(p, "赤霄 · 强化", gold);
    }
    return;
  }
  if (p.dash > 0) return;
  if (p.counter) {
    p.counter = false;
    p.hot = false;
    let target = nearest(p, 300);
    if (target) {
      p.a = angle(p, target);
      p.face = cos(p.a) > 0 ? -1 : 1;
      p.cut = 2;
      p.atk = 0.51;
      p.pending = false;
      slash(p.a, 300, 72, 1.72, ice);
    }
    return;
  }
  if (!p.atk) {
    if (clock > p.chain) combo = 0;
    const range = p.boost ? empowered[combo % 3].reach - 10 : 154;
    let target = nearest(p, range + 65);
    if (mouse || (target && dist(target, p) < range + size[target.k] * 0.24)) {
      p.track = mouse ? null : target;
      p.a = mouse
        ? angle({ x: p.x - cam.x, y: p.y - cam.y - 36 }, mouse)
        : angle(p, target);
      p.face = cos(p.a) > 0 ? -1 : 1;
      if (clock > p.chain) combo = 0;
      p.hot = p.boost > 0;
      p.cut = combo++ % 3;
      p.atk = cuts[p.cut].duration;
      p.pending = true;
      p.chain = clock + p.atk + 0.55;
    }
  }
  const cut = (p.hot ? empowered : cuts)[p.cut];
  if (p.pending) {
    if (mouse) {
      p.a = angle({ x: p.x - cam.x, y: p.y - cam.y - 36 }, mouse);
      p.track = null;
    } else if (p.track?.hp > 0) {
      const delta = angle(p, p.track) - p.a;
      p.a += clamp(Math.atan2(sin(delta), cos(delta)), -dt * 4, dt * 4);
    }
    p.face = cos(p.a) > 0 ? -1 : 1;
  }
  if (p.pending && p.atk <= cut.duration - cut.contact) {
    p.pending = false;
    p.guard = 0.8;
    slash(
      p.a,
      cut.reach,
      cut.damage,
      p.hot ? [1.68, 1.72, 2.18][p.cut] : p.cut === 2 ? 1.87 : 1.36,
      p.cut === 2 ? gold : red,
    );
  }
}
function update(dt) {
  if (freeze > 0) {
    const held = Math.min(freeze, dt);
    freeze -= held;
    dt -= held;
    if (dt <= 0) return;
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
  const travel = Math.min(dt, p.dash);
  for (let key of [
    "inv",
    "dash",
    "cd",
    "qcd",
    "night",
    "recoil",
    "brake",
    "guard",
    "fast",
  ])
    p[key] = Math.max(0, p[key] - dt);
  if (p.buffer) {
    if (clock > p.buffer.until) p.buffer = null;
    else if (
      !p.rush &&
      !p.cast &&
      !p.dash &&
      (p.buffer.key !== "Space" || !p.cd) &&
      (p.buffer.key !== "KeyQ" || !p.qcd)
    )
      input(p.buffer.key);
  }
  if (travel > 0) {
    move(p, cos(p.dir) * travel * 1160, sin(p.dir) * travel * 1160);
    if (clock >= p.trail) {
      effect("ghost", p, 0.18, { face: p.face });
      p.trail = clock + 0.028;
    }
  } else if (x || y) {
    p.walk += dt;
    p.idle = 0;
    const nearby = nearest(p, 230);
    if (!p.atk && !p.rush && !p.cast) {
      if (nearby && !p.fast) {
        p.a = angle(p, nearby);
        p.guard = 0.32;
        p.face = cos(p.a) > 0 ? -1 : 1;
      } else {
        if (x) p.face = -Math.sign(x);
        p.a = a;
      }
    }
    p.brake = 0;
    p.back = cos(p.a - a) < -0.25;
    if (clock >= p.nextFoot) {
      p.nextFoot = clock + (p.fast ? 0.2 : 0.3);
      effect("foot", p, 0.34, {
        dx: sin(a) * 7 * (Math.floor(p.walk * 3.33) % 2 ? 1 : -1),
      });
    }
    move(p, cos(a) * dt * 251, sin(a) * dt * 251);
  } else {
    if (p.walk > 0.16) p.brake = 0.14;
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
    resolveImpulse(e, dt);
    if (e.previousHp && e.hit < 0.12)
      e.previousHp = Math.max(e.hp, e.previousHp - dt * life[e.k] * 2.2);
    e.hit -= dt;
    e.enter -= dt;
    if (e.enter > 0) continue;
    let d = dist(e, p),
      a = angle(e, p),
      k = e.k;
    if (k === 4) bossPattern(e, dt);
    // Separate bodies without displacing the player or moving a locked warning.
    const gap = size[k] * 0.42 + 19;
    if (d < gap) {
      const push = Math.min(gap - d, dt * 214);
      move(e, -cos(a) * push, -sin(a) * push);
    }
    if (e.k < 3 && e.hit > e.hitSpan * 0.65 && e.force > 1 && e.wind <= 0)
      continue;
    if (e.wind > 0) {
      e.wind -= dt;
      if (e.wind <= 0) {
        e.lunge = clock;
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
    } else if (
      d > (ranged ? 245 : gap) &&
      !(e.hit > 0 && e.k < 3 && e.hit > e.hitSpan * 0.56)
    ) {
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
    if (dist(s, p) < 25) {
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
function frame(key, index, face, x, y, s = 146) {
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
// Frame 9 contains an extended pose with clear silhouettes. Coordinates
// in this rig are twice the original 256-pixel cell for subpixel pivots.
let actorRig;
function makeActorRig() {
  const shapes = {
    hair: [
      283, 137, 312, 91, 433, 98, 442, 239, 373, 232, 360, 214, 323, 190, 305,
      168, 299, 148,
    ],
    head: [
      203, 102, 285, 91, 280, 137, 304, 152, 315, 180, 292, 211, 281, 218, 259,
      217, 216, 222,
    ],
    coat: [
      285, 269, 320, 263, 351, 273, 420, 268, 416, 374, 359, 365, 325, 326, 285,
      292,
    ],
    chest: [
      262, 214, 278, 207, 307, 231, 302, 246, 313, 273, 279, 284, 266, 269, 272,
      249, 262, 235,
    ],
    rearArm: [294, 213, 348, 209, 377, 260, 357, 271, 326, 245, 298, 234],
    upper: [262, 217, 270, 225, 253, 249, 237, 246, 249, 229],
    sleeve: [199, 237, 224, 232, 252, 243, 248, 264, 207, 266, 201, 254],
    fist: [190, 238, 203, 238, 209, 249, 202, 260, 190, 255],
    frontThigh: [272, 273, 286, 278, 269, 310, 251, 336, 239, 331, 244, 306],
    frontBoot: [239, 324, 258, 327, 245, 394, 209, 394, 223, 373],
    backThigh: [285, 279, 303, 278, 329, 329, 312, 340, 290, 313],
    backBoot: [311, 332, 326, 324, 374, 383, 356, 394, 333, 369],
  };
  const rig = {};
  for (const [key, v] of Object.entries(shapes)) {
    const X = v.filter((_, i) => i % 2 === 0),
      Y = v.filter((_, i) => i % 2);
    const x = Math.min(...X),
      y = Math.min(...Y),
      o = document.createElement("canvas");
    o.width = Math.max(...X) - x;
    o.height = Math.max(...Y) - y;
    const g = o.getContext("2d");
    g.translate(-x, -y);
    g.beginPath();
    for (let i = 0; i < v.length; i += 2) g.lineTo(v[i], v[i + 1]);
    g.closePath();
    g.clip();
    g.drawImage(I.cut0, 768, 256, 256, 256, 0, 0, 512, 512);
    rig[key] = { o, x, y };
  }
  return rig;
}
const rad = Math.PI / 180;
// Time relative to contact, hips, compression, torso tilt, wrist reach,
// wrist height, blade, lead foot, trailing foot, lift and fabric follow-through.
const guardPose = [0, 0, 0, -4, 52, -22, 46, -53, 56, 0, 0];
// A final channel controls the blade's projected length during a waist turn.
// Shared endpoints keep the wrist, lead foot and blade continuous across cuts.
const drawn = [-16, 19, -10, 49, -32, -17, -85, 39, 0, 9, 0.78];
const shoulderGuard = [-4, 5, 4, 48, 15, 73, -65, 52, 0, -4, 1];
const readyCut = [...guardPose.slice(1), 1];
const forms = [
  [
    // 掠水: coil the sword across the waist, plant the foot before the edge passes.
    [-0.19, ...readyCut],
    [-0.13, 6, 10, 5, 48, -16, 34, -51, 59, 8, 9, 0.72],
    [-0.075, 6, 19, 12, 41, -29, 19, -70, 61, 16, 14, 0.39],
    [-0.039, -8, 16, -3, 62, -18, 15, -106, 60, 3, 1, 0.72],
    [0, -36, 19, -19, 78, -10, 1, -111, 49, 0, -21, 1],
    [0.046, -37, 22, -18, 63, -27, -19, -111, 37, 0, -32, 0.88],
    [0.112, -30, 24, -13, 55, -29, -15, -108, 26, 0, -18, 0.49],
    [0.222, -18, 17, -6, 39, -34, -4, -87, 28, 6, 3, 0.61],
    [0.37, ...drawn],
  ],
  [
    // 挑月: load the rear leg, then lift in a single arc as the hips rise.
    [-0.145, ...drawn],
    [-0.086, -15, 24, -17, 52, -39, -29, -85, 59, 0, 4, 0.87],
    [-0.041, -12, 23, -16, 65, -36, -27, -92, 60, 5, -12, 1],
    [0, -28, 9, -11, 78, -9, 3, -99, 46, 0, -4, 1],
    [0.052, -16, -2, 4, 61, 24, 51, -99, 30, 0, 23, 1],
    [0.115, 0, 0, 8, 48, 38, 89, -80, 32, 14, 26, 1],
    [0.218, 6, 6, 6, 43, 25, 91, -65, 52, 0, 5, 0.92],
    [0.345, ...shoulderGuard],
  ],
  [
    // 贯虹: chamber at the ribs, drive off the trailing foot, finish low.
    [-0.26, ...shoulderGuard],
    [-0.179, 14, 11, 12, 43, -9, 43, -58, 64, 0, 11, 0.83],
    [-0.102, 19, 18, 9, 47, -22, 12, -62, 69, 10, 16, 0.65],
    [-0.061, 13, 21, 6, 50, -20, 9, -87, 69, 17, 10, 0.78],
    [-0.027, -23, 26, -15, 60, -17, 2, -128, 58, 1, -11, 0.94],
    [0, -57, 28, -31, 78, -7, 0, -141, 38, 0, -32, 1],
    [0.066, -54, 25, -27, 74, -6, 3, -141, 27, 0, -42, 1],
    [0.147, -48, 29, -23, 69, -19, -12, -141, 25, 0, -26, 1],
    [0.266, -32, 19, -11, 46, -31, -17, -108, 28, 15, 8, 0.74],
    [0.387, -6, 9, 1, 45, -14, 26, -61, 42, 7, 12, 0.92],
    [0.51, ...readyCut],
  ],
];
// Jueying: compact draw, passing cuts, rising finish and return.
function pursuit(count) {
  const keys = [
    [0, ...guardPose.slice(1)],
    [0.035, -15, 28, -22, 56, -28, -20, -81, 45, 12, -12],
  ];
  for (let j = 0; j < count; j++) {
    const t = 0.068 + j * chaseStep,
      up = j % 2 === 0;
    keys.push([t, -32, 19, -23, 76, -9, up ? 7 : -7, -107, 42, 0, -22]);
    if (j < count - 1)
      keys.push([
        t + chaseStep * 0.49,
        ...(up
          ? [-19, 12, -15, 71, 3, 49, -86, 37, 19, 14]
          : [-24, 23, -21, 72, -21, -27, -96, 40, 9, -18]),
      ]);
    else
      keys.push(
        [t + 0.059, -28, -4, -5, 51, 38, 94, -98, 26, 0, 24],
        [t + 0.126, -12, 16, -9, 49, -24, 3, -72, 36, 3, -9],
      );
  }
  keys.push([chaseTime + (count - 10) * chaseStep, ...guardPose.slice(1)]);
  return keys;
}
const chaseKeys = Array.from({ length: 6 }, (_, i) => pursuit(i + 10));
const skyKeys = [
  [0, ...guardPose.slice(1)],
  [0.17, 9, 15, 8, 43, 18, 76, -66, 64, 5, 7],
  [0.32, 19, 18, 15, 44, 43, 108, -78, 65, 22, 19],
  [0.397, 8, 16, 6, 55, 47, 93, -106, 63, 15, 14],
  [releaseTime, -54, 32, -31, 78, -8, 0, -139, 46, 0, -36],
  [0.58, -57, 39, -33, 68, -31, -34, -139, 25, 0, -44],
  [0.76, -31, 24, -14, 43, -31, -13, -105, 31, 9, 8],
  [0.95, ...guardPose.slice(1)],
];
// Each follow-up starts at the previous wrist and foot positions.
const deep = [-27, 27, -15, 56, -37, -31, -101, 28, 0, -8, 1];
const raised = [-4, 2, 7, 46, 34, 92, -73, 48, 0, 12, 1];
const blazing = [
  [
    [-0.19, ...readyCut],
    [-0.12, 16, 11, 13, 47, 19, 79, -60, 60, 12, 11, 0.91],
    [-0.048, -11, 13, -8, 67, 22, 54, -110, 58, 9, -6, 1],
    [0, -45, 25, -28, 78, -9, 0, -125, 45, 0, -27, 1],
    [0.076, -51, 34, -32, 63, -40, -36, -125, 30, 0, -40, 1],
    [0.22, -32, 27, -21, 44, -38, -28, -106, 22, 9, 4, 0.8],
    [0.37, ...deep],
  ],
  [
    [-0.145, ...deep],
    [-0.074, -7, 40, -22, 54, -42, -34, -101, 54, 0, -13, 0.72],
    [0, -41, 15, -19, 78, -9, 1, -117, 43, 0, 3, 1],
    [0.068, -24, -6, 5, 58, 42, 74, -105, 29, 0, 26, 1],
    [0.164, 3, -8, 15, 41, 48, 109, -76, 41, 14, 18, 1],
    [0.345, ...raised],
  ],
  [
    [-0.26, ...raised],
    [-0.18, 13, 13, 12, 44, 45, 96, -71, 56, 19, 15, 1],
    [-0.09, 4, -13, 4, 48, 53, 107, -83, 58, 42, 21, 1],
    [-0.033, -32, 5, -21, 68, 33, 63, -127, 50, 12, -9, 1],
    [0, -57, 34, -33, 78, -9, 0, -142, 37, 0, -38, 1],
    [0.071, -61, 43, -37, 65, -38, -38, -142, 27, 0, -47, 1],
    [0.21, -46, 36, -26, 51, -43, -30, -138, 17, 0, -15, 0.89],
    [0.38, -12, 16, -7, 41, -24, 9, -79, 28, 15, 15, 0.7],
    [0.51, ...readyCut],
  ],
];
function bladeWake(f, u) {
  const r = 1 - u,
    k = f.basic,
    hot = f.hot;
  c.rotate(f.a);
  c.scale(
    1,
    (f.reverse ? -1 : 1) *
      (hot ? [0.72, 0.86, 0.79][k] : [0.44, 0.76, 0.57][k]),
  );
  const limit = f.span,
    start = -limit * (1 - u * u),
    end = limit * (1 - 1.15 * r ** 9);
  const sweep = (offset, w, tint) => {
    c.beginPath();
    for (const side of [-1, 1])
      for (let j = 0; j <= 44; j++) {
        const v = side < 0 ? j / 44 : 1 - j / 44,
          theta = start + (end - start) * v;
        const edge = f.r * (0.76 + 0.24 * v + 0.04 * u) + offset;
        const radius = edge + side * w * Math.sin(Math.PI * v) * r;
        c.lineTo(cos(theta) * radius, sin(theta) * radius);
      }
    c.closePath();
    c.fillStyle = tint;
    c.fill();
  };
  c.globalAlpha = r * r;
  sweep(-8, hot ? 26 : 11, hot ? "#2c112dd9" : "#721734af");
  sweep(
    0,
    hot ? 15 : 6,
    gradient(0, -f.r, 0, f.r, "#a4173900", "#ec2e31", "#ff9146"),
  );
  sweep(4, hot ? 5 : 2.6, hot ? "#ffeab3" : "#ffd593");
  if (hot) {
    sweep(-29, 2.4, "#f76d43");
    sweep(19, 1.5, "#ffc077");
    for (let j = 1; j < 20; j++) {
      const v = j / 20,
        theta = start + (end - start) * v;
      c.save();
      c.rotate(theta);
      c.translate(f.r * (0.76 + 0.24 * v + 0.04 * u), 0);
      c.beginPath();
      c.moveTo(-9, 0);
      c.lineTo(-36, -26 * r);
      c.lineTo(-22, -3);
      c.lineTo(-31, 4);
      c.closePath();
      c.fillStyle = j % 3 ? "#e93728" : "#ffcb83";
      c.fill();
      c.restore();
    }
  }
  c.globalCompositeOperation = "lighter";
  glow(f.r * cos(end), f.r * sin(end), hot ? 55 : 26, 16, "#ff5831", 0.85, end);
  for (let i = 0; i < (hot ? 24 : 9); i++) {
    const a = start + (end - start) * sparkSeed(i),
      d = f.r * (0.8 + 0.22 * sparkSeed(i + 2)) + (hot ? 80 : 36) * u;
    line(
      cos(a) * d,
      sin(a) * d,
      cos(a) * (d + 12 * r),
      sin(a) * (d + 12 * r),
      gold,
      1.5,
    );
  }
}
function pursuitPoint(age, count, home, target) {
  const end = 0.068 + (count - 1) * chaseStep;
  const beat = clamp((age - 0.068) / chaseStep, -0.5, count - 1 + 0.5);
  const smooth = (v) => {
    v = clamp(v, 0, 1);
    return v * v * (3 - 2 * v);
  };
  const travel = smooth(age / 0.062) * (1 - smooth((age - end - 0.04) / 0.16));
  const arc = Math.PI * beat - 0.69;
  const dx = sin(arc) * 83,
    dy = sin(arc * 2) * 24 - 18 - 12 * cos(arc);
  return {
    x: home.x + (target.x + dx - home.x) * travel,
    y: home.y + (target.y + dy - home.y) * travel,
    face: cos(arc) >= 0 ? -1 : 1,
  };
}
let dragons = [];
const flight = 2.1,
  dragonSpeed = 285;
// Acquire from the dragon's position. Preserve a live lock until contact.
function seekDragon(origin, remaining, touched) {
  let best = null,
    nearestDistance = Infinity;
  for (const e of mobs) {
    if (e.hp <= 0 || e.enter > 0 || touched?.has(e)) continue;
    const range = dist(origin, e);
    if (range < nearestDistance && range <= remaining + 32 + size[e.k] * 0.23) {
      best = e;
      nearestDistance = range;
    }
  }
  return best;
}
function launchDragon(origin, a) {
  const target = seekDragon(origin, 57 + flight * dragonSpeed);
  if (target) a = angle(origin, target);
  const offset = target ? Math.min(57, dist(origin, target)) : 57;
  return {
    x: origin.x + cos(a) * offset,
    y: origin.y + sin(a) * offset,
    a,
    target,
    age: 0,
    touched: new Set(),
  };
}
function advanceDragon(d, dt) {
  // Split large frames so the next lock can be acquired mid-frame.
  let left = Math.min(dt, Math.max(0, flight - d.age));
  do {
    const tick = Math.min(left, 1 / 120);
    steerDragon(d, tick);
    left -= tick;
  } while (left > 1e-9);
  if (d.age > flight - 1e-8) d.age = flight;
}
function steerDragon(d, dt) {
  const step = dt * dragonSpeed;
  if (
    !d.target ||
    d.target.hp <= 0 ||
    d.target.enter > 0 ||
    d.touched.has(d.target) ||
    !mobs.includes(d.target)
  )
    d.target = seekDragon(d, (flight - d.age) * dragonSpeed, d.touched);
  if (d.target) {
    const delta = angle(d, d.target) - d.a;
    const limit = dt * clamp(790 / Math.max(1, dist(d, d.target)), 5.9, 14);
    d.a += clamp(Math.atan2(sin(delta), cos(delta)), -limit, limit);
  }
  const vx = cos(d.a),
    vy = sin(d.a);
  // Sweep the head's path even when a frame spans the entire target.
  for (const e of mobs) {
    if (e.hp <= 0 || e.enter > 0 || d.touched.has(e)) continue;
    const dx = e.x - d.x,
      dy = e.y - d.y;
    const t = clamp(dx * vx + dy * vy, 0, step);
    if (Math.hypot(dx - t * vx, dy - t * vy) > 32 + size[e.k] * 0.23) continue;
    d.touched.add(e);
    if (e === d.target) d.target = null;
    hit(e, 108, d.a, 40);
    shake = Math.max(shake, 5);
    sound(103, 32, 0.25, 0.11, "triangle");
    effect("trace", e, 0.19, {
      a: d.a + 0.45,
      col: gold,
      length: 94,
      y: e.y - size[e.k] * 0.42,
    });
  }
  d.x += vx * step;
  d.y += vy * step;
  d.age += dt;
}
function advanceDragons(dt) {
  for (let j = dragons.length - 1; j >= 0; j--) {
    const d = dragons[j];
    advanceDragon(d, dt);
    if (d.age >= flight) dragons.splice(j, 1);
  }
}
// The head stays on the collision line. The wake undulates behind it.
const dragonInk = new Map();
function drawDragon(d) {
  if (d.target?.hp > 0) {
    c.save();
    c.translate(d.target.x, d.target.y - size[d.target.k] * 0.42);
    c.rotate(d.age * 3);
    c.globalAlpha = 0.82;
    for (let i = 0; i < 3; i++) {
      c.rotate(T / 3);
      const r = 18 + size[d.target.k] * 0.16;
      line(r + 7, -5, r, 0, gold, 2);
      line(r, 0, r + 7, 5, red, 2);
    }
    c.restore();
  }
  const t = clamp(d.age / flight, 0, 1),
    phase = t * T * 1.65;
  const fade = clamp((1 - t) * 6, 0, 1),
    bloom = clamp(t * 3.81, 0, 1);
  const span = 42 + 168 * bloom * (0.42 + 0.58 * fade),
    pulse = sin(phase);
  c.save();
  c.globalAlpha *= fade;
  glow(d.x - 36 * cos(d.a), d.y - 36 * sin(d.a), 91, 14, "#ec4838", 0.24);
  c.translate(d.x, d.y - 37);
  c.rotate(d.a);
  if (d.touched) {
    const mass = 1 + 0.37 * Math.sqrt(bloom);
    c.scale(mass, mass);
    glow(-46, 0, 137, 46, red, 0.44);
  }
  c.scale(
    0.38 + 0.62 * Math.sqrt(bloom),
    (cos(d.a) < 0 ? -1 : 1) * (0.62 + 0.38 * Math.sqrt(bloom)),
  );
  const ink = (path, fill) => {
    if (!dragonInk.has(path)) dragonInk.set(path, new Path2D(path));
    c.fillStyle = fill;
    c.fill(dragonInk.get(path));
  };
  glow(-21, 0, 88, 48, "#e52838", 0.44);
  const spine = (u) =>
    u * (24 * sin(phase - 8 * u) + 9 * sin(phase * 1.3 - 12 * u));
  // Tapered ink washes, torn edges and thin highlights along one shared spine.
  function stream(offset, width, color, lag = 0) {
    c.beginPath();
    for (const side of [-1, 1])
      for (let j = 0; j <= 36; j++) {
        const u = side < 0 ? j / 36 : 1 - j / 36;
        const y =
          spine(u) +
          offset * (1 - u * 0.55) +
          u * (lag * sin(phase * 2 - u * 9));
        c.lineTo(
          -16 - span * u,
          y + side * width * (1 - u) ** 0.76 * (1 + 0.13 * sin(19 * u - phase)),
        );
      }
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  const wash = (a, b) => gradient(-span - 16, 0, -15, 0, a + "00", a, b);
  stream(0, 23, wash("#69213f", "#af1932"), 6);
  stream(0, 18, wash("#292039", "#100f29"));
  stream(-12, 4, wash("#ed2943", "#ff6035"), -7);
  stream(8, 5, wash("#591535", "#cf1e36"), 8);
  stream(13, 1.1, wash("#ff4528", "#ffd1a0"), 8);
  stream(-18, 1.25, wash("#ff6751", "#ffd99c"), -14);
  for (let j = 0; j < 10; j++) {
    const u = j / 11,
      x = -16 - span * u,
      y = spine(u),
      w = 1 - u;
    c.save();
    c.translate(x, y);
    c.scale(w, w);
    c.rotate(0.27 * sin(phase - u * 8));
    ink("M0 -9 Q-8 4 -25 3 L-14 7 Q-5 4 0 -9", "#59405a");
    ink("M0 -9 Q-8 1 -18 1 Q-5 5 0 -9", "#d84740");
    ink("M0 -12 Q-14 -14 -32 -32 L-22 -15 L-33 -16 Q-16 -6 0 -12", "#ba1c35");
    ink("M-4 -13 L-31 -31 Q-22 -18 -4 -13", "#ff7949");
    c.restore();
  }
  // Backward swept antlers, split mane, brow, open jaws and whiskers.
  c.rotate(0.055 * pulse);
  const vermilion = gradient(-65, -22, 27, 8, "#641638", "#db1931", "#ff7240");
  const horn = gradient(-64, -45, -7, -10, "#fff1be", "#ed8654", "#a12a38");
  ink("M-9 -12 Q-24 -39 -55 -46 L-39 -34 L-68 -38 L-31 -24 L-23 -10Z", horn);
  ink(
    "M-8 -13 L-43 -25 L-34 -26 Q-62 -27 -83 -43 Q-69 -21 -54 -16 L-82 -21 L-49 -4 L-72 6 L-32 9 L-55 31 L-12 16Z",
    vermilion,
  );
  ink(
    "M-2 -14 Q-23 -10 -52 -29 L-39 -15 L-66 -20 L-34 -4 L-53 7 L-29 5 L-41 20 L-12 10 L7 4Z",
    "#22162e",
  );
  ink(
    "M-17 -11 L-29 -31 L-25 -28 L-32 -46 L-20 -32 L-4 -22 L-11 -19 L4 -12Z",
    horn,
  );
  ink(
    "M-6 -16 L6 -14 L13 -6 L28 -5 L35 -10 L35 -1 L30 5 L13 4 L1 9 L19 13 L29 9 L23 18 L2 19 L-11 12 L-26 17 L-17 4 L-39 -7Z",
    vermilion,
  );
  ink(
    "M-7 -13 L7 -10 L12 -4 L29 -2 L34 -6 L30 2 L15 1 L-2 7 L-12 0 L-28 -6Z",
    "#29142a",
  );
  ink("M-11 6 Q9 1 29 5 L11 5 L-1 9 L19 14 L25 12 L17 17Z", "#140f24");
  ink("M-31 -17 L-11 -15 L9 -5 L-9 -8Z", "#ff9960");
  ink("M-20 1 L-6 2 L-30 13 L-17 5 L-39 5Z", "#fa492d");
  ink(
    "M10 -5 L27 -5 L34 -9 L30 -4Z M24 3 L28 3 L24 10Z M9 5 L14 4 L10 9Z M12 15 L15 11 L16 15Z",
    "#ffe3ab",
  );
  glow(0, -4, 21, 8, "#ff3921", 0.95);
  ink("M-9 -8 L5 -4 L0 -2 L-5 -3Z", "#fffbd4");
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(26, 0);
    c.bezierCurveTo(47, side * 23, -1, side * (37 + 8 * pulse), -30, side * 25);
    c.bezierCurveTo(
      -57,
      side * 14,
      -76,
      side * (49 - 12 * pulse),
      -123,
      side * 26,
    );
    c.strokeStyle = gradient(-120, 0, 30, 0, "#ed253500", "#fc4936", "#ffdd9f");
    c.lineWidth = 1.2;
    c.stroke();
  }
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 23; i++) {
    const u = (t * 1.9 + i * 0.618) % 1,
      x = -span * u - 12;
    const y = spine(u) + sin(i * 41 + phase) * u * 49;
    line(
      x,
      y,
      x - 11 * (1 - u),
      y + sin(i) * 3,
      i % 4 ? "#ff412799" : "#ffbb76",
      1.6 * (1 - u) + 0.3,
    );
  }
  c.restore();
}
function poseAt(k, t) {
  const keys = Array.isArray(k) ? k : k >= 3 ? blazing[k - 3] : forms[k];
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < t) i++;
  const a = keys[i - 1],
    b = keys[i],
    prev = keys[Math.max(0, i - 2)],
    next = keys[Math.min(keys.length - 1, i + 1)];
  const u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
  return a.map((start, j) => {
    const delta = b[j] - start;
    // Monotonic curves stop at the extremes, retaining speed through impact.
    const m = (a, b) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b));
    return (
      start +
      delta * u * u * (3 - 2 * u) +
      u *
        (1 - u) *
        ((1 - u) * m(start - prev[j], delta) - u * m(delta, next[j] - b[j]))
    );
  });
}
function armPose(k, t, aim) {
  const [
    ,
    x,
    d,
    lean,
    reach,
    height,
    blade,
    front,
    rear,
    lift,
    sway,
    projection = 1,
  ] = poseAt(k, t);
  const weight = Array.isArray(k)
    ? clamp(Math.min(t, k.at(-1)[0] - t) / 0.065, 0, 1)
    : Math.max(0, 1 - Math.abs(t / 0.144) ** 2) ** 2;
  const tilt = Math.atan2(-sin(aim), Math.abs(cos(aim))) * weight;
  const waist = -122 + d * 0.82,
    angle = lean * rad;
  // The authored path is the wrist relative to the socket, in rig pixels.
  // Rotate the path for aim, then solve the two fixed-length links elbow-down.
  const u = 38,
    v = 43;
  const distance = clamp(Math.hypot(reach, height), 51, 78.8);
  const direction = Math.atan2(height, reach) + tilt * 0.53;
  const shoulderRoll = clamp((reach - 52) / 26, 0, 1);
  const liftArm = clamp(height / 48, 0, 1);
  const shoulderX = x + sin(angle) * 45 - 19 * cos(angle) - 8 * shoulderRoll,
    shoulderY = waist - 45 * cos(angle) - 19 * sin(angle) - 6 * liftArm;
  const a =
    direction -
    Math.acos((u * u + distance * distance - v * v) / (2 * u * distance));
  const elbowX = shoulderX - u * cos(a),
    elbowY = shoulderY - u * sin(a);
  const wristX = shoulderX - distance * cos(direction),
    wristY = shoulderY - distance * sin(direction);
  const b = Math.atan2(elbowY - wristY, elbowX - wristX);
  const bend = clamp(blade * rad + tilt - b, -29.8 * rad, 29.8 * rad);
  const freeArm = (35 - 24 * shoulderRoll + 8 * liftArm) * rad - angle * 0.48;
  const palm = b + 0.4 * bend;
  const handX = wristX - 12 * cos(palm),
    handY = wristY - 12 * sin(palm);
  // Level the edge near the ground before applying camera foreshortening.
  const floorPitch = -Math.asin(
    clamp((-handY - 7 + Math.max(0, sin(aim)) * weight * 125) / 165, 0, 1),
  );
  const swordAngle = Math.min(b + 29.9 * rad, Math.max(b + bend, floorPitch));
  // A downward cut is foreshortened in the field camera. Keep its point above the floor except when striking towards the viewer.
  const length = clamp(
    (-handY - 4 + Math.max(0, sin(aim)) * weight * 125) /
      Math.max(0.05, -sin(swordAngle)),
    42,
    192 * projection,
  );
  return {
    x,
    waist,
    angle,
    front,
    rear,
    lift,
    sway,
    shoulderX,
    shoulderY,
    elbowX,
    elbowY,
    handX,
    handY,
    wristX,
    wristY,
    freeArm,
    forearm: b,
    palm,
    blade: swordAngle,
    length,
    tipX: handX - length * cos(swordAngle),
    tipY: handY - length * sin(swordAngle),
  };
}
function articulatedStrike(k, t, face, aim, x, y, walking) {
  actorRig ??= makeActorRig();
  const q = armPose(k, t, aim);
  c.save();
  c.translate(x, y);
  c.scale(face * 0.3, 0.3);
  c.shadowBlur = 0;
  const part = (name, ox, oy, x, y, a = 0, sx = 1, sy = 1) => {
    const piece = actorRig[name];
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(sx, sy);
    c.drawImage(piece.o, piece.x - ox, piece.y - oy);
    c.restore();
  };
  function segment(name, x0, y0, x1, y1, a, b, d, e, base, width) {
    const theta = Math.atan2(y1 - y0, x1 - x0) - Math.atan2(e - b, d - a);
    const stretch = Math.hypot(x1 - x0, y1 - y0) / Math.hypot(d - a, e - b);
    c.save();
    c.lineCap = "round";
    line(x0, y0, x1, y1, base, width);
    c.restore();
    // The sleeve texture runs horizontally, unlike the boots.
    if (name === "sleeve") part(name, a, b, x0, y0, theta, stretch, 1.08);
    else part(name, a, b, x0, y0, theta, 1.08, clamp(stretch, 0.86, 1.38));
  }
  const moving = walking && !Array.isArray(k);
  const [mx, my] = moving ? axes() : [0, 0];
  const along = mx || my ? cos(Math.atan2(my, mx) - aim) : 1;
  const plant = Math.exp(-((t / 0.066) ** 2));
  function leg(front) {
    const cycle = walking ? sin(p.walk * 15) * (front ? 1 : -1) : 0;
    const hx = q.x + (front ? -10 : 10),
      hy = q.waist + 9;
    let fx = (front ? q.front : q.rear) + cycle * 22,
      fy = (front ? -8 - q.lift : -12) - Math.max(0, cycle) * 20;
    if (moving) {
      const stride = cycle * along * (1 - 0.87 * plant);
      fx =
        (front ? q.front : q.rear) +
        stride * 29 +
        plant * (1 - along) * (front ? 10 : 13);
      fy = (front ? -8 - q.lift : -12) - Math.max(0, cycle) * 19 * (1 - plant);
    }
    const len = Math.hypot(fx - hx, fy - hy);
    const bend = Math.sqrt(Math.max(22, 60 ** 2 - (len * len) / 4));
    const kx = (hx + fx) * 0.5 - (bend * (fy - hy)) / len,
      ky = (hy + fy) * 0.5 + (bend * (fx - hx)) / len;
    if (front) {
      segment("frontThigh", hx, hy, kx, ky, 277, 280, 248, 329, "#eac1af", 15);
      segment("frontBoot", kx, ky, fx, fy, 248, 329, 232, 382, "#30283e", 14);
    } else {
      segment("backThigh", hx, hy, kx, ky, 295, 287, 319, 332, "#b88f90", 15);
      segment("backBoot", kx, ky, fx, fy, 319, 332, 354, 376, "#292339", 14);
    }
  }
  const { handX, handY, blade } = q;
  function sword() {
    c.save();
    c.translate(handX, handY);
    c.rotate(blade);
    // Only project the blade. Neither guard nor pommel changes size.
    c.translate(-18, 0);
    c.scale((q.length - 18) / 177, 1);
    c.translate(18, 0);

    c.beginPath();
    c.moveTo(-13, -10);
    c.lineTo(-161, -6);
    c.lineTo(-195, 1);
    c.lineTo(-155, 8);
    c.lineTo(-13, 11);
    c.closePath();
    c.fillStyle = gradient(
      0,
      -10,
      0,
      10,
      "#471326",
      "#ac1431",
      "#ff4530",
      "#ffe2a3",
    );
    c.fill();
    c.strokeStyle = "#381a2e";
    c.lineWidth = 2;
    c.stroke();
    line(-16, 7, -172, 3, "#fff1c6", 2.9);

    c.restore();
  }
  const behind = q.blade > 1.08 || q.blade < -1.8;
  if (Array.isArray(k) || (t > -0.085 && t < 0.145)) {
    c.save();
    c.globalCompositeOperation = "lighter";
    let next = q;
    for (let i = 1; i <= 10; i++) {
      const v = armPose(k, t - i * 0.005, aim);
      const strength = clamp(
        Math.hypot(next.tipX - v.tipX, next.tipY - v.tipY) / 23,
        0,
        1,
      );
      c.globalAlpha = (1 - i / 11) * strength * 0.72;
      c.beginPath();
      for (let j of [next, v]) c.lineTo(j.tipX, j.tipY);
      for (let j of [v, next])
        c.lineTo(
          j.handX * 0.75 + j.tipX * 0.25,
          j.handY * 0.75 + j.tipY * 0.25,
        );
      c.fillStyle = gradient(
        next.handX,
        next.handY,
        next.tipX,
        next.tipY,
        "#ff2c0a00",
        "#ff36240f",
        "#ff553d48",
        "#ffb463a0",
      );
      c.fill();
      line(next.tipX, next.tipY, v.tipX, v.tipY, "#ffce83", 3);
      glow(v.tipX, v.tipY, 36, 23, "#ff6126", 0.51);
      next = v;
    }
    c.restore();
  }
  if (behind) sword();
  leg(false);
  part("coat", 294, 278, q.x + 4, q.waist + 6, q.sway * rad * 0.73, 1.04, 1.04);
  leg(true);
  c.save();
  c.translate(q.x, q.waist);
  c.rotate(q.angle);
  part("rearArm", 298, 226, 13, -42, q.freeArm);
  ellipse(0, 0, 23, 18, "#292137");
  part("chest", 287, 268, 0, 0, 0, 1.12, 1.12);
  line(-9, -49, -11, -62, "#edc1ad", 13);
  c.translate(-12, -57);
  c.rotate(-q.angle * 0.52);
  part("hair", 296, 149, 20, -65, rad * q.sway, 1.03, 1.03);
  part("head", 271, 212, 0, 1, 0, 1.04, 1.04);
  c.restore();
  segment(
    "upper",
    q.shoulderX,
    q.shoulderY,
    q.elbowX,
    q.elbowY,
    261,
    224,
    243,
    247,
    "#f1cdb3",
    16,
  );
  segment(
    "sleeve",
    q.elbowX,
    q.elbowY,
    q.wristX,
    q.wristY,
    245,
    251,
    203,
    250,
    "#30253b",
    20,
  );
  if (!behind) sword();
  // Cuff follows the radius, the palm bridges to the handle, fingers wrap over it.
  c.save();
  c.translate(q.wristX, q.wristY);
  c.rotate(q.forearm);
  line(0, -10, 0, 10, "#21182d", 9);
  line(-2, -9, -2, 9, "#dd9961", 2);
  c.restore();
  c.save();
  c.translate(handX, handY);
  c.rotate(q.palm);
  ellipse(2, 0, 15, 11, "#201932");
  ellipse(1, -2, 12, 9, "#55435c");
  c.rotate(blade - q.palm);
  line(-18, 0, 30, 0, "#160f24", 10);
  line(-17, -2, 30, -2, "#99523a", 3);
  for (let i = 14; i < 27; i += 5) line(i, -4, i + 3, 4, "#d5985a", 2);
  ellipse(30, 0, 4, 6, gold);
  line(-17, -17, -17, 17, "#211832", 9);
  line(-19, -15, -19, 15, gold, 3);
  ellipse(-17, 0, 5, 5, "#c13227");
  for (let j = 0; j < 4; j++) {
    const x = -10 + j * 5,
      y = 9 - j;
    line(x, 0, x + 1, y, "#1b1428", 7);
    line(x, 0, x + 1, y - 1, "#785767", 4);
    line(x, 0, x + 1, 3, "#efb496", 3);
  }
  line(4, -7, -9, -3, "#20192c", 9);
  line(3, -8, -9, -4, "#ffc7a2", 5);
  c.restore();
  c.restore();
}

// Two hooked horns frame the target. Keep the centre clear for the actor.
function huntMark(x, y, age, span, n) {
  const end = span - age;
  c.save();
  c.translate(x, y);
  c.globalAlpha = clamp(Math.min(age * 34, end * 7), 0, 1);
  const radius =
    58 + 24 * Math.exp(-age * 38) + 15 * clamp(1 - end / 0.2, 0, 1);
  c.rotate(age * 2.4);
  for (let side = 0; side < 2; side++) {
    c.rotate(Math.PI);
    c.beginPath();
    c.arc(0, 0, radius, -1.22, 0.74);
    c.strokeStyle = "#1c112fe0";
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = "#ef4035";
    c.lineWidth = 1.6;
    c.stroke();
    c.save();
    c.translate(radius, 0);
    c.beginPath();
    c.moveTo(0, 22);
    c.lineTo(-6, -6);
    c.lineTo(0, 0);
    c.lineTo(10, -21);
    c.lineTo(7, -5);
    c.lineTo(15, -9);
    c.closePath();
    c.fillStyle = gradient(0, -19, 0, 20, "#ffde9a", "#ef4627", "#76132b");
    c.fill();
    line(1, 12, 6, -4, "#fff0c3", 1.4);
    c.restore();
    for (let j = 0; j < 5; j++) {
      const a = -1.11 + j * 0.21;
      c.save();
      c.rotate(a);
      c.translate(radius - 6, 0);
      c.beginPath();
      c.moveTo(0, 4);
      c.lineTo(-6, -5);
      c.lineTo(0, -2);
      c.closePath();
      c.fillStyle = 2 * j + side < n ? gold : "#a03246";
      c.fill();
      c.restore();
    }
  }
  c.restore();
}
function huntCut(x, y, j, last, u) {
  if (u < 0 || u >= 1) return;
  const angle = last ? -0.92 : (j % 2 ? 0.61 : -0.61) + 0.15 * sin(j * 2);
  const r = 1 - u,
    L = last ? 149 : 104;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  if (j % 2 && !last) c.rotate(Math.PI);
  c.globalAlpha = r ** 0.72;
  const head = L * (1 - 1.18 * r ** 7),
    tail = -L * (0.7 + 0.3 * r);
  // A calligraphic edge with scale barbs on its trailing side.
  c.save();
  c.scale(1, (last ? 1.6 : 1) * (0.32 + 0.68 * r));
  c.beginPath();
  c.moveTo(tail, 13);
  c.quadraticCurveTo(-33, -18, head, -4);
  c.quadraticCurveTo(20, -1, tail, 13);
  c.fillStyle = gradient(
    tail,
    0,
    head,
    0,
    "#25163700",
    "#160e28",
    "#bb1935",
    "#ff7b3c",
  );
  c.fill();
  c.beginPath();
  c.moveTo(tail, 10);
  c.quadraticCurveTo(-12, -17, head, -4);
  c.strokeStyle = gradient(tail, 0, head, 0, "#b0182900", "#ff3524", "#ffe5ad");
  c.lineWidth = 3;
  c.stroke();
  for (let i = 0; i < 6; i++) {
    const a = tail + (head - tail) * (0.19 + i * 0.096),
      h = (6 - i) * 2 + 5;
    c.beginPath();
    c.moveTo(a, 0);
    c.lineTo(a - 22, h);
    c.lineTo(a - 11, h * 0.17);
    c.lineTo(a - 23, h * 0.36);
    c.closePath();
    c.fillStyle = i % 2 ? "#ad193b" : "#fb482c";
    c.fill();
  }
  line(tail, 6, head, -4, last ? "#fff8d4" : "#ffd49a", last ? 2.6 : 1.2);
  c.restore();
  glow(head, -4, 46, 10, red, 0.69);
  for (let i = 0; i < (last ? 27 : 9); i++) {
    const seed = sparkSeed(i + j * 32),
      d = (seed - 0.43) * L * (1.1 + u);
    const h = sin(i * 37 + j) * u * (last ? 75 : 35);
    line(d, h, d + 10 * r, h - 3 * r, i % 3 ? red : gold, 1.5 * r);
  }
  if (last) {
    c.save();
    c.scale(0.74, 0.74);
    drawDragon({
      x: head / 0.74,
      y: 37,
      a: 0,
      age: (0.24 + 0.76 * u) * flight,
    });
    c.restore();
  }
  c.restore();
}

function hero() {
  let { x, y, walk, face, atk, cast, dash } = p;
  c.save();
  c.shadowColor = cast ? "#ffb556" : "#c4ffff";
  c.shadowBlur = cast ? 19 : 6;
  if (p.inv > 0 && !dash && !cast && !p.rush)
    c.globalAlpha = 0.74 + 0.24 * cos(clock * 49);
  if (p.recoil)
    c.translate(face * 7 * sin(p.recoil * 13), -3 * sin(p.recoil * 13));
  if (cast && !p.pulses) {
    const v = clamp((0.95 - cast) / releaseTime, 0, 1);
    for (let j = 0; j < 16; j++) {
      const a = (j * T) / 16 + v * 1.3,
        r = 115 - 88 * v;
      line(
        x + r * cos(a),
        y - 39 + r * 0.55 * sin(a),
        x + (r + 17) * cos(a - 0.13),
        y - 39 + (r + 17) * 0.55 * sin(a - 0.13),
        j % 2 ? gold : red,
        1 + v,
      );
    }
  }
  if (p.boost || cast) {
    const charge = cast ? clamp((0.95 - cast) / releaseTime, 0, 1) : 1;
    c.save();
    c.shadowBlur = 0;
    glow(x, y - 30, 65, 82, red, 0.38 * charge);
    ellipse(x, y, 35 + charge * 10, 11, "#ff944d99", 1.4);
    for (let i = 0; i < 12; i++) {
      const v = (i * 0.618 + clock * 0.95) % 1,
        ax = x + cos(i * 4 + clock * 2) * 39;
      line(ax, y - v * 79, ax + 4, y - v * 79 - 9, gold, (1 - v) * 2 * charge);
    }
    c.restore();
  }
  if (p.rush || cast) {
    // The rig and damage sample the same contact times.
    const rush = p.rush > 0,
      age = rush ? p.span - p.rush : 0.95 - cast;
    const track = rush ? chaseKeys[p.limit - 10] : skyKeys;
    if (rush) {
      const target = p.focus?.hp > 0 ? p.focus : p.anchor;
      const point = pursuitPoint(age, p.limit, p, target);
      c.shadowBlur = 0;
      huntMark(
        target.x,
        target.y - size[target.k ?? 0] * 0.42,
        age,
        p.span,
        p.strikes,
      );
      ellipse(x, y, 28, 9, "#2b1531", 4);
      ellipse(x, y, 28, 9, gold, 1.3);
      for (const lag of [0.047, 0.024]) {
        if (age < lag) continue;
        const prev = pursuitPoint(age - lag, p.limit, p, target);
        c.save();
        c.globalAlpha = lag > 0.03 ? 0.13 : 0.29;
        articulatedStrike(
          track,
          age - lag,
          prev.face,
          0,
          prev.x,
          prev.y,
          false,
        );
        c.restore();
      }
      articulatedStrike(track, age, point.face, 0, point.x, point.y, false);
    } else {
      articulatedStrike(track, age, face, p.aim, x, y, false);
    }
  } else if (dash)
    frame(
      "step1",
      Math.floor((0.17 - p.dash) * 65),
      cos(p.dir) > 0 ? -1 : 1,
      x,
      y,
    );
  else if (atk) {
    const style = p.cut + (p.hot ? 3 : 0);
    const time = cuts[p.cut].duration - atk - cuts[p.cut].contact;
    if (p.cut === 2 && time > -0.052 && time < 0.12) {
      c.save();
      c.globalAlpha = 0.19 * Math.sin((Math.PI * (time + 0.052)) / 0.172);
      articulatedStrike(style, time - 0.045, face, p.a, x, y, walk);
      c.restore();
    }
    articulatedStrike(
      p.cut + (p.hot ? 3 : 0),
      cuts[p.cut].duration - atk - cuts[p.cut].contact,
      face,
      p.a,
      x,
      y,
      walk,
    );
  } else if (p.guard && clock <= p.chain && p.cut !== 2) {
    articulatedStrike(
      p.cut + (p.hot ? 3 : 0),
      cuts[p.cut].duration - cuts[p.cut].contact,
      face,
      p.a,
      x,
      y,
      walk,
    );
  } else if (walk) {
    const phase = Math.floor(walk * 25);
    if (p.fast) frame("step1", phase % 12, face, x, y);
    else if (p.guard)
      frame("step2", p.back ? 19 - (phase % 20) : phase % 20, face, x, y);
    else frame(walk > 0.42 ? "step0" : "pace0", phase % 15, face, x, y);
  } else if (p.brake)
    frame("step2", Math.floor((0.14 - p.brake) * 65), face, x, y);
  else if (p.guard) frame("step2", 0, face, x, y);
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
// Joint positions are normalized to each individual enemy crop.
// Parts are cut once, then rotated around their shoulders, hips or neck.
const joints = [
  [
    [
      0.51,
      0.48,
      0.3,
      [
        0.46, 0.49, 0.58, 0.46, 0.64, 0.57, 0.77, 0.69, 0.89, 0.78, 0.87, 1,
        0.6, 1, 0.61, 0.85, 0.5, 0.73, 0.42, 0.69,
      ],
    ],
    [
      0.37,
      0.69,
      -0.26,
      [0.36, 0.6, 0.49, 0.7, 0.39, 0.82, 0.27, 1, 0.1, 1, 0.18, 0.76],
    ],
  ],
  [
    [
      0.59,
      0.63,
      0.37,
      [
        0.52, 0.56, 0.65, 0.5, 0.73, 0.61, 0.85, 0.84, 0.95, 1, 0.68, 1, 0.6,
        0.83, 0.46, 0.76,
      ],
    ],
    [
      0.33,
      0.58,
      -0.34,
      [
        0.26, 0.47, 0.47, 0.56, 0.42, 0.7, 0.27, 0.77, 0.33, 1, 0.09, 1, 0.14,
        0.75,
      ],
    ],
  ],
  [
    [
      0.75,
      0.52,
      0.38,
      [0.71, 0.48, 0.92, 0.39, 1, 0.39, 1, 0.71, 0.75, 0.7, 0.69, 0.63],
    ],
    [
      0.54,
      0.39,
      -0.16,
      [
        0.24, 0.23, 0.41, 0.31, 0.56, 0.32, 0.62, 0.5, 0.4, 0.59, 0.17, 0.79, 0,
        0.84, 0, 0.36,
      ],
    ],
  ],
  [
    [
      0.58,
      0.66,
      0.24,
      [
        0.06, 0.743, 0.16, 0.718, 0.16, 0.65, 0.28, 0.608, 0.37, 0.66, 0.52,
        0.615, 0.58, 0.56, 0.68, 0.58, 0.7, 0.52, 0.67, 0.48, 0.78, 0.38, 1,
        0.39, 1, 0.84, 0.67, 0.84, 0.66, 0.72, 0.75, 0.66, 0.7, 0.64, 0.66,
        0.71, 0.54, 0.701, 0.49, 0.688, 0.37, 0.717, 0.32, 0.77, 0.19, 0.792,
        0.07, 0.81,
      ],
    ],
  ],
  [
    [
      0.75,
      0.47,
      0.26,
      [0.7, 0.44, 0.99, 0.25, 1, 0.62, 0.82, 0.58, 0.76, 0.72, 0.68, 0.7],
    ],
    [
      0.54,
      0.32,
      -0.07,
      [
        0, 0, 1, 0, 1, 0.26, 0.68, 0.28, 0.61, 0.4, 0.48, 0.35, 0.13, 0.39, 0,
        0.3,
      ],
    ],
  ],
];
const parts = [];
function prepareParts(k) {
  const layer = () => {
    let o = document.createElement("canvas");
    o.width = o.height = 300;
    return o.getContext("2d");
  };
  const trunk = layer();
  trunk.drawImage(I.enemies, ...crops[k], 0, 0, 300, 300);
  if (k === 3) trunk.clearRect(288, 211, 12, 89);
  const limbs = joints[k].map(([x, y, angle, poly]) => {
    const limb = layer(),
      path = new Path2D();
    for (let i = 0; i < poly.length; i += 2)
      path.lineTo(poly[i] * 300, poly[i + 1] * 300);
    path.closePath();
    limb.clip(path);
    limb.drawImage(trunk.canvas, 0, 0);
    trunk.save();
    trunk.globalCompositeOperation = "destination-out";
    trunk.fill(path);
    trunk.restore();
    return { x, y, angle, img: limb.canvas };
  });
  if (k === 3) {
    // Continue the dark armour beneath the rotating axe and gauntlets.
    trunk.globalCompositeOperation = "destination-over";
    trunk.fillStyle = "#322636";
    trunk.fill(
      new Path2D(
        "M60 152 L135 144 L158 174 L134 198 L149 212 L130 226 L112 234 L87 228 L67 246 Z",
      ),
    );
  }
  return { base: trunk.canvas, limbs };
}
function drawRig(e, w, h, charge, lunge, recoil) {
  const k = e.k,
    rig = (parts[k] ??= prepareParts(k));
  const y = -h * 0.88 - (k === 2 ? 14 : 0);
  const cycle = sin(e.seed + clock * [12, 15, 4, 5, 3][k]);
  c.save();
  c.translate(-w / 2, y);
  c.scale(w, h);
  c.drawImage(rig.base, 0, 0, 1, 1);
  for (const { x, y, angle, img } of rig.limbs) {
    c.save();
    c.translate(x, y);
    c.rotate(
      angle *
        ((e.wind > 0 ? 0 : cycle * (k <= 1 ? 0.58 : 0.31)) -
          charge * 1.1 +
          sin(lunge * Math.PI) * 1.3 +
          recoil * 1.05),
    );
    c.scale(1.025, 1.025);
    c.drawImage(img, -x, -y, 1, 1);
    c.restore();
  }
  c.restore();
  if (charge > 0 || e.fury) {
    const [x, z] = [
      [0.79, 0.47],
      [0.9, 0.61],
      [0.71, 0.28],
      [0.63, 0.46],
      [0.61, 0.52],
    ][k];
    const core = charge * 9 + (e.fury ? 7 + cycle : 1.5);
    c.save();
    c.globalCompositeOperation = "lighter";
    c.shadowColor = red;
    c.shadowBlur = 12;
    ellipse((x - 0.5) * w, y + z * h, core, core * 0.72, "#ff462caa");
    ellipse((x - 0.5) * w, y + z * h, core * 0.45, core * 0.45, gold);
    c.restore();
  }
}
function actionBanner() {
  const t = clock - p.skill;
  if (!p.cast && !p.rush) return;
  const power = p.cast > 0,
    span = power ? 0.95 : p.span;
  const fade = clamp(Math.min(t * 13, (span - t) * 7), 0, 1);
  c.save();
  c.globalAlpha = fade;
  c.translate(-70 * (1 - fade), 167);
  const left = p.x - cam.x > 414;
  if (!left) c.translate(919, 0);
  c.beginPath();
  c.moveTo(0, 21);
  c.lineTo(363, 0);
  c.lineTo(291, 107);
  c.lineTo(0, 120);
  c.closePath();
  c.clip();
  box(0, 0, 365, 121, gradient(0, 0, 365, 0, "#080f22", "#64152a", "#ff502d"));
  c.drawImage(I.face, 89 - 18 * t, -51 + 6 * t, 249, 373);
  box(
    0,
    0,
    365,
    120,
    gradient(0, 0, 330, 0, "#050a1cff", "#100e20dd", "#13081700", "#fa351f44"),
  );
  for (let j = 0; j < 12; j++) {
    let x = ((j * 61 + t * 450) % 470) - 70;
    line(x, 7 + j * 10, x + 75, 2 + j * 10, "#ffcf9e55", 1);
  }
  line(0, 23, 363, 2, gold, 3);
  line(0, 118, 291, 105, red, 5);
  text(power ? names[3] : names[2], 22, 70, 23, white, "left", 900);
  text(
    power ? "龙气追敌  /  强化六秒" : "追斩  " + p.strikes + " / " + p.limit,
    30,
    96,
    13,
    gold,
  );
  c.restore();
}
function bossPattern(e, dt) {
  if (!e.fury && e.hp <= life[4] * 0.5) {
    e.fury = true;
    e.nextRoot = clock + 0.45;
    e.cd = 1.2;
    sound(140, 36, 0.8, 0.15, "triangle");
    effect("seal", e, 0.86, { col: gold });
  }
  if (!e.fury) return;
  if (clock >= e.nextRoot && !e.roots) {
    const a = angle(e, p) + Math.PI / 2;
    e.roots = [-1, 0, 1].map((i) => ({
      x: p.x + i * 149 * cos(a),
      y: p.y + i * 149 * sin(a),
      r: 57,
    }));
    e.rootTime = 1.1;
    e.nextRoot = clock + 5.8;
    sound(187, 414, 0.76, 0.07);
  }
  if (!e.roots) return;
  e.rootTime -= dt;
  if (e.rootTime <= 0) {
    for (let root of e.roots) {
      if (dist(root, p) < root.r) hurt(15);
      effect("thorns", root, 0.62, { r: root.r });
      sparks(root, gold, 6);
    }
    e.roots = null;
    shake = 5;
    sound(120, 29, 0.42, 0.16, "triangle");
  }
}
function rootWarnings() {
  if (!boss?.roots || boss.hp <= 0) return;
  for (const { x, y, r } of boss.roots) {
    c.save();
    c.translate(x, y);
    ellipse(0, 0, r, r, "#2d0b30bd");
    ellipse(0, 0, r, r, gold, 2);
    ellipse(
      0,
      0,
      r * clamp(1 - boss.rootTime / 1.1, 0, 1),
      r * clamp(1 - boss.rootTime / 1.1, 0, 1),
      "#ff412a93",
    );
    c.rotate(clock * 1.2);
    for (let j = 0; j < 6; j++) {
      c.rotate(T / 6);
      line(r - 15, 0, r + 5, 0, gold, 3);
      line(8, 0, r - 20, 0, "#ffb461a3", 1);
    }
    c.restore();
  }
}
function thorns(u) {
  const h = clamp(Math.min(u * 8, (1 - u) * 1.6), 0, 1);
  ellipse(0, 0, 59, 21, "#250c2688");
  for (let j = -3; j <= 3; j++) {
    const x = j * 14,
      Y = -(128 - Math.abs(j) * 23) * h;
    c.beginPath();
    c.moveTo(x - 13, 0);
    c.lineTo(x + 4, Y * 0.58);
    c.lineTo(x + j * 10, Y);
    c.lineTo(x + 16, Y * 0.43);
    c.lineTo(x + 12, 0);
    c.fillStyle = gradient(0, Y, 0, 0, "#ffd784", "#8b302d", "#180d26");
    c.fill();
    line(x + j * 10, Y, x + 4, Y * 0.58, gold, 1.2);
    c.save();
    c.globalCompositeOperation = "lighter";
    glow(x + j * 10, Y, 23, 29, "#ff7324", 0.66 * h);
    glow(x, -30, 29, 63, "#fe481e", 0.54 * h, 0.2 * j, true);
    c.restore();
  }
}

// Unspent knockback is retained across quick successive hits.
function resolveImpulse(e, dt) {
  if (!e.knockX && !e.knockY) return;
  const part = e.hit <= dt ? 1 : 1 - Math.exp(-dt * 23);
  move(e, e.knockX * part, e.knockY * part);
  e.knockX *= 1 - part;
  e.knockY *= 1 - part;
}
function reaction(e) {
  if (!(e.hit > 0))
    return { compression: 0, lean: 0, lift: 0, recoil: 0, fade: 0 };
  const t = 1 - e.hit / e.hitSpan;
  const squeeze = Math.max(0, 1 - t / 0.22) ** 2;
  const spring = sin(1.65 * Math.PI * t) * Math.pow(1 - t, 1.3) * 1.52;
  return {
    compression: e.force * (squeeze - 0.23 * spring),
    lean: cos(e.impact) * e.force * (0.09 * squeeze + 0.34 * spring),
    lift: e.lift ? Math.sin(t * Math.PI) * 19 * e.force : 0,
    recoil: spring * e.force,
    fade: Math.max(0, 1 - t / 0.34),
  };
}
function enemy(e) {
  const k = e.k,
    w = size[k],
    s = sin(clock * (k === 4 ? 3 : 10) + e.seed),
    h = w * (1 + s * 0.034);
  c.save();
  const { compression, lean, lift, recoil, fade } = reaction(e);
  const lunge = clamp(1 - (clock - (e.lunge ?? -1)) / 0.22, 0, 1);
  const charge = e.wind > 0 ? 1 - e.wind / e.full : 0;
  const shift = (sin(lunge * Math.PI) * 16 - charge * 8) * (1 - fade);
  const facing = e.hit > 0 ? e.hitFace : e.x < p.x ? 1 : -1;
  c.translate(
    e.x + cos(e.aim || 0) * shift,
    e.y +
      sin(e.aim || 0) * shift -
      lift -
      (k === 2 ? 6 * s : k <= 1 && e.hit <= 0 ? Math.abs(s) * 4 : 0),
  );
  c.rotate(lean);
  c.scale(
    facing * (1 + 0.08 * charge - 0.14 * compression),
    1 - 0.11 * charge + 0.09 * compression - 0.12 * recoil * sin(e.impact),
  );
  c.rotate(e.hit > 0 ? 0 : e.wind > 0 ? 0.075 : s * 0.035);
  if (e.enter > 0) c.globalAlpha = 1 - e.enter / 0.48;
  if (e.y > p.y && Math.abs(e.x - p.x) < w * 0.39 + 15 && e.y - p.y < w * 0.81)
    c.globalAlpha *=
      0.35 +
      0.65 * clamp((Math.abs(e.x - p.x) - w * 0.13) / (w * 0.26 + 15), 0, 1);
  if (fade > 0.05)
    c.filter = "brightness(" + Math.round(100 + fade * 97) + "%) saturate(78%)";
  drawRig(e, w, h, charge, lunge, recoil);
  if (fade > 0.05) {
    c.filter = "none";
    c.globalCompositeOperation = "lighter";
    glow(
      0,
      -w * 0.45,
      w * 0.56,
      w * 0.11,
      e.hitTone,
      fade * 0.7,
      e.hitStyle === 1 ? 0.8 : -0.65,
    );
  }
  c.restore();
  if (e.hp < life[k] && k !== 4) {
    box(e.x - 21, e.y - w * 0.86 - 12, 42, 4, ink);
    box(
      e.x - 21,
      e.y - w * 0.86 - 12,
      (42 * (e.previousHp || e.hp)) / life[k],
      3,
      gold,
    );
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
// Layer tapered horns, mane, cheek and whiskers over the moving sword wave.
function crest(width, u, finisher, flip) {
  c.save();
  const scale = width / 25;
  c.scale(scale, flip ? -scale : scale);
  const ribbon = (path, color) => {
    c.fillStyle = color;
    c.fill(new Path2D(path));
  };
  const fire = gradient(
    -135,
    0,
    28,
    0,
    "#ed272100",
    "#db243a",
    "#ff6d28",
    "#ffedb4",
  );
  ribbon("M28 0 Q-18 -18 -156 -18 L-85 -5 -138 23 Q-48 5 -15 22 L22 8Z", fire);
  ribbon("M-3 -10 Q-52 -49 -120 -55 L-70 -37 -106 -33 Q-63 -34 -24 -4Z", gold);
  ribbon(
    "M-26 -5 Q-59 -30 -99 -17 Q-59 -15 -32 2 L-95 39 -46 26 -60 48 0 9Z",
    fire,
  );
  ribbon(
    "M-66 -24 L-13 -17 0 -8 21 -6 32 3 27 10 3 6 -12 13 21 13 9 21 -35 17 -19 7 -55 0 -24 -2Z",
    finisher ? "#fff3b5" : "#ffd07c",
  );
  ribbon("M-29 -12 L-6 -6 -2 -1 -19 -4Z", "#91122a");
  ribbon("M-16 -6 L-7 -5 -5 -2 -13 -3Z", white);
  ribbon("M-43 1 L-19 1 -37 17 -94 30Z", "#ff562c");
  for (let i of [-1, 1]) {
    c.beginPath();
    c.moveTo(23, 2);
    c.bezierCurveTo(-7, 59 * i, -97, -32 * i, -172, (38 + sin(u * 8) * 15) * i);
    c.lineWidth = 1.6;
    c.strokeStyle = white;
    c.stroke();
  }
  c.restore();
}
// Soft particles are cached separately from the battle RNG. Each pass has
// its own envelope so the hot edge vanishes before the surrounding haze.
const brushes = new Map();
function warmBrushes() {
  for (const col of [
    red,
    ice,
    gold,
    white,
    "#ff4316",
    "#ff3214",
    "#ff9929",
    "#ffb665",
    "#ff3e18",
    "#ffac47",
    "#ff5d22",
    "#ff7e39",
    "#ff3422",
    "#ff5a15",
    "#ff5221",
    "#59eaff",
    "#beffff",
    "#ff7324",
  ])
    lightBrush(col, false);
  for (const col of [
    ice,
    "#ff3214",
    "#ff9929",
    "#59eaff",
    "#a40a27",
    "#16638b",
    "#ff3712",
    "#fe481e",
  ])
    lightBrush(col, true);
}
function lightBrush(col, smoke) {
  const key = col + (smoke ? "mist" : "light");
  if (brushes.has(key)) return brushes.get(key);
  const canvas = document.createElement("canvas"),
    g = canvas.getContext("2d");
  canvas.width = canvas.height = 128;
  const image = g.createImageData(128, 128),
    rgb = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16));
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 128; i++) {
      const x = (i - 63.5) / 64,
        y = (j - 63.5) / 64,
        d = x * x + y * y,
        idx = 4 * (j * 128 + i);
      let density = Math.max(0, 1 - d) ** 3;
      if (smoke) {
        const swirl = sin(4 * x + 3 * y) + 0.4 * cos(11 * x - 5 * y);
        const q = 9 * y + swirl + sin(4 * x + 8 * y);
        density *= clamp(
          0.54 +
            0.27 * sin(q) +
            0.2 * sin(q * 2.4 + 7 * x) +
            0.12 * cos(q * 4.3 + x * 13),
          0,
          1,
        );
      }
      image.data[idx] = rgb[0];
      image.data[idx + 1] = rgb[1];
      image.data[idx + 2] = rgb[2];
      image.data[idx + 3] = 255 * density;
    }
  g.putImageData(image, 0, 0);
  brushes.set(key, canvas);
  return canvas;
}
function glow(x, y, rx, ry, col, amount, angle = 0, smoke = false) {
  if (amount * c.globalAlpha < 0.008 || rx < 0.1 || ry < 0.1) return;
  c.save();
  c.translate(x, y);
  if (angle) c.rotate(angle);
  c.globalAlpha *= Math.min(1, amount);
  c.drawImage(lightBrush(col, smoke), -rx, -ry, 2 * rx, 2 * ry);
  c.restore();
}
function sparkSeed(i) {
  const n = sin(i * 13.531 + 1.7) * 43758.11;
  return n - Math.floor(n);
}
// Draw an irregular spine in world space. Normal vectors control transverse
// displacement, allowing the same light model to follow arcs or a flying edge.
function swordTrail(f, u) {
  const arc = f.kind === "slash",
    beam = f.kind === "wave",
    trace = f.kind === "trace";
  const cold = f.col === ice,
    amber = f.col === gold;
  const heat = cold ? "#59eaff" : amber ? "#ff9929" : "#ff3214",
    rim = cold ? "#beffff" : "#ffb665";
  const age = clamp(u, 0, 1),
    r = 1 - age,
    spread = 1 - Math.pow(1 - Math.min(1, u * 3.25), 3);
  const width =
    (beam ? (f.last ? 46 : 31) : arc ? (f.r > 190 ? 30 : 23) : 19) *
    (0.32 + 0.68 * r);
  const phase = f.x * 0.027 + f.y * 0.006 + f.a * 3;
  c.rotate(f.a);
  if (arc) {
    c.scale(
      1,
      (f.reverse ? -1 : 1) * (f.basic === 0 ? 0.48 : f.basic === 2 ? 0.64 : 1),
    );
    c.transform(1, 0, f.tilt * 0.76, 1, 0, 0);
  }
  const end = arc
    ? f.span * (0.05 + 0.95 * spread + 0.13 * u)
    : beam
      ? 535 * (0.16 + 0.84 * spread)
      : f.length * (0.74 + 0.26 * spread);
  const start = arc
    ? f.span * (-1 + 0.98 * u * u)
    : beam
      ? end * u * u
      : -f.length * (1 - 0.62 * u);
  const count = arc ? Math.ceil(((end - start) * f.r) / 12) : beam ? 46 : 22;
  const path = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count,
      z = start + (end - start) * t;
    const wave = sin(t * 6.7 - u * 7 + phase),
      amp = Math.max(0, sin(t * Math.PI)) ** 0.62;
    const radius = arc
      ? f.r * (0.72 + 0.24 * t + 0.09 * u) + wave * width * 0.13
      : 0;
    const x = arc ? cos(z) * radius : z;
    const y = arc
      ? sin(z) * radius
      : beam
        ? width * (wave * 0.64 + 0.22 * sin(t * 12 + u * 6)) + (t - 0.5) * 6
        : 0;
    const a = arc
      ? z + 1.48
      : beam
        ? Math.atan2(width * 4.3 * cos(t * 6.7 - u * 7 + phase), end - start)
        : 0;
    path.push({ x, y, a, nx: -sin(a), ny: cos(a), amp, t });
  }
  const opacity =
    (1 - u * u) ** 2 * (f.skill ? 0.76 : beam ? 0.82 : trace ? 0.78 : 0.93);
  if (opacity < 0.012) return;
  c.globalAlpha = opacity;
  // Dense pigment underneath the light keeps it readable over pale terrain.
  for (let j = 0; j <= count; j += 2) {
    const { x, y, a, nx, ny, amp, t } = path[j],
      flutter = 0.8 + 0.25 * sin(t * 18 - phase + u * 10);
    glow(
      x + nx * width * 0.34,
      y + ny * width * 0.34,
      48,
      width * 1.9 * flutter,
      cold ? "#16638b" : "#a40a27",
      amp * 0.52,
      a,
      true,
    );
  }
  c.globalCompositeOperation = "lighter";
  for (let j = 0; j <= count; j += 2) {
    const { x, y, a, nx, ny, amp, t } = path[j];
    const d = width * (0.25 + sin(t * 17 + u * 9 + phase) * 0.25);
    glow(x, y, 47, width * 2.7, heat, 0.24 * amp, a);
    glow(
      x + nx * d,
      y + ny * d,
      68,
      width * (1.45 + u),
      heat,
      0.56 * amp,
      a,
      true,
    );
    glow(x, y, 32, width * 0.66, rim, 0.37 * amp * r, a);
  }
  // The bright heart shears into independently flowing, broken strands.
  for (let j = 0; j < 19; j++) {
    const major = j < 3,
      seed = sparkSeed(j + phase),
      offset = major ? 0 : (seed - 0.41) * 2.65;
    const from = major ? 0 : Math.floor(count * sparkSeed(j + 5) * 0.65);
    const to = major
      ? count
      : Math.min(
          count,
          from + Math.ceil(count * (0.15 + 0.61 * sparkSeed(j + 13))),
        );
    c.beginPath();
    for (let side of [-1, 1])
      for (let h = from; h <= to; h++) {
        const i = side === -1 ? h : to + from - h,
          { x, y, nx, ny, t, amp } = path[i];
        const local = (i - from) / (to - from);
        const curve = sin(
          t * (7 + seed * 9) + phase + seed * 15 - u * (5 + seed * 4),
        );
        const w = major ? [0.36, 0.14, 0.05][j] : 0.009 + seed * 0.022;
        const noise = sin(t * 32 + phase + seed * 40 + u * 10);
        const mid = major
          ? 0.047 * curve
          : offset * (0.3 + 0.68 * curve) + 0.18 * noise + 0.6 * u * offset;
        const d =
          width *
          amp *
          (mid +
            side *
              w *
              (0.8 + 0.15 * noise) *
              Math.max(0, sin(local * Math.PI)) ** 0.44);
        c.lineTo(x + nx * d, y + ny * d);
      }
    c.globalAlpha =
      opacity *
      (major ? [0.52, 0.75, 0.96][j] : 0.25 + seed * 0.53) *
      (major ? r ** 0.55 : 1);
    c.fillStyle = major ? [heat, rim, white][j] : j % 3 === 0 ? rim : heat;
    c.fill();
  }
  c.globalAlpha = opacity;
  const head = path[count];
  glow(head.x, head.y, 68, 33, heat, 0.76 * r, head.a);
  glow(head.x, head.y, 49, 8, rim, 0.87 * r, head.a);
  if (beam) {
    c.save();
    c.translate(head.x - 12 * r, head.y);
    c.rotate(head.a * 0.42);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha *= 0.78;
    crest(width * 0.72, u, f.last, cos(f.a) < 0);
    c.restore();
  }
}
// Keep the sparks in world space once the slash has passed their location.
function drift(f, u) {
  const elapsed = u * f.max,
    arc = f.source === "slash" || f.source === "blade",
    wave = f.source === "wave";
  const n = arc ? (f.skill ? 42 : 32) : wave ? 26 : 16;
  c.globalCompositeOperation = "lighter";
  const seed = f.x * 0.12 + f.y * 0.37 + f.a * 49;
  for (let i = 0; i < n; i++) {
    const t = sparkSeed(i + seed),
      q = sparkSeed(i + 29 + seed),
      z = sparkSeed(i + 42 + seed);
    const age = elapsed - t * 0.125;
    if (age < 0) continue;
    const life = age / (0.21 + 0.48 * q);
    if (life >= 1) continue;
    const a = arc ? (2 * t - 1) * f.span : 0;
    const rad = arc
      ? f.r * (0.73 + 0.24 * t)
      : wave
        ? 506 * t
        : (t * 2 - 1) * f.length;
    let y = sin(a) * rad + (z - 0.5) * 24;
    let x = cos(a) * rad + (f.tilt || 0) * y;
    if (f.basic === 0) y *= 0.48;
    if (f.basic === 2) y *= 0.64;
    if (f.reverse) y = -y;
    const dir = f.a + (f.reverse ? -a : a) + (z - 0.5) * 2.6;
    const velocity = (1 - (1 - life) ** 2) * (0.36 + q) * 74;
    const X = x * cos(f.a) - y * sin(f.a) + cos(dir) * velocity;
    const Y =
      x * sin(f.a) + y * cos(f.a) + sin(dir) * velocity - 45 * life * life;
    c.globalAlpha = (1 - life) ** 1.2 * (0.67 + 0.33 * cos(z * 44 + age * 23));
    glow(
      X,
      Y,
      10 + 9 * q,
      7 + 3 * q,
      f.col === ice ? ice : "#ff4316",
      0.58,
      dir,
    );
    glow(
      X,
      Y,
      2 + 12 * (1 - life) ** 4,
      1 + q * 2,
      f.col === ice ? white : gold,
      1,
      dir,
    );
  }
}
function impact(f, u) {
  const r = 1 - u,
    fade = r * r * 0.78,
    w = Math.sqrt(f.weight) * 0.88;
  c.rotate(f.a);
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = fade;
  glow(0, 0, 106 * w, 76 * w, "#ff3e18", 0.66);
  glow(0, 0, 63 * w, 41 * w, "#ffac47", 0.96);
  glow(0, 0, 116 * w, 6 * w, white, 1);
  glow(0, 0, 8 * w, 54 * w, white, 0.84);
  glow(0, 0, 23 * w, 23 * w, white, 1);
  for (let j = 0; j < 15; j++) {
    const a = sparkSeed(j) * T,
      rad = (8 + sparkSeed(j + 17) * 80) * (1 - r ** 3) * w;
    glow(
      cos(a) * rad,
      sin(a) * rad,
      4 + 15 * r,
      2.6 * r + 0.5,
      j % 2 ? gold : white,
      0.78 * (1 - r ** 6),
      a,
    );
  }
}

function effectDraw(f) {
  let r = f.life / f.max,
    u = 1 - r;
  c.save();
  c.translate(f.x, f.y);
  c.globalAlpha = Math.min(1, 2 * r);
  switch (f.kind) {
    case "ribbon": {
      c.rotate(f.a);
      c.globalCompositeOperation = "lighter";
      const d = f.reach,
        x0 = f.beam ? 28 : -d,
        tip = x0 + (d - x0) * (1 - r ** 5);
      for (let j = -2; j <= 2; j++) {
        const bend = j * (f.beam ? 22 : 8) * r;
        c.beginPath();
        c.moveTo(x0, 0);
        c.bezierCurveTo(
          x0 + d * 0.28,
          bend,
          tip - d * 0.36,
          -bend * 1.4,
          tip,
          0,
        );
        c.quadraticCurveTo((tip + x0) / 2, bend * 0.5 + 5 * r, x0, 0);
        c.fillStyle = gradient(x0, 0, tip, 0, f.col + "00", f.col, white);
        c.globalAlpha = r * r * (j ? 0.24 : 0.95);
        c.fill();
      }
      c.globalAlpha = r;
      glow(tip, 0, 44, 6, f.col, 0.8);
      break;
    }
    case "thorns":
      if (Math.abs(f.x - p.x) < 65 && f.y >= p.y - 12 && f.y < p.y + 135)
        c.globalAlpha *= 0.46;
      thorns(u);
      break;
    case "ghost":
      c.globalAlpha = r * 0.48;
      c.globalCompositeOperation = "lighter";
      glow(0, -40, 63, 88, ice, 0.46);
      frame("step1", 4, f.face, 0, 0);
      break;
    case "foot":
      c.globalAlpha = 0.54 * r;
      ellipse(f.dx, 0, 4 + u * 17, 2 + u * 5, ice, 1.4 * r);
      break;
    case "spark":
      c.globalCompositeOperation = "lighter";
      glow(0, 0, 6 + 12 * r, 3 * r + 1, f.col, r, Math.atan2(f.vy, f.vx));
      glow(0, 0, 3, 2, white, r);
      break;
    case "label":
      c.shadowBlur = 5;
      c.shadowColor = "#020315";
      text(f.str, 0, -u * 54, 16 + 5 * r, f.col, "center", 800);
      break;
    case "ring":
      c.globalCompositeOperation = "lighter";
      for (let j = 0; j < 36; j++) {
        let a = (T * j) / 36,
          d = f.r * (1 - 0.52 * r * r);
        glow(
          cos(a) * d,
          sin(a) * d,
          f.r * 0.37,
          13 + u * 21,
          "#ff5221",
          0.38 * r,
          a + T / 4,
        );
      }
      break;
    case "hunt":
      huntCut(0, 0, f.j, f.last, u);
      break;
    case "thread": {
      c.rotate(f.a);
      for (let i = -1; i <= 1; i++) {
        c.beginPath();
        c.moveTo(15 + u * f.d * 0.7, 0);
        c.quadraticCurveTo(f.d * 0.65, i * r * 39, f.d, 0);
        c.strokeStyle = i === 0 ? gold : i === 1 ? "#25142e" : f.col;
        c.lineWidth = r * (i ? 1 : 3);
        c.stroke();
      }
      break;
    }
    case "defeat": {
      const w = size[f.k];
      const launch = (1 - r ** 3) * f.force,
        travel = launch * (f.water ? 12 : 46);
      c.globalAlpha = clamp(1.35 - u * 1.68, 0, 1);
      c.translate(
        cos(f.a) * travel,
        sin(f.a) * travel +
          u * u * 21 -
          Math.sin(u * Math.PI) * (f.lift ? 41 : 21) * f.force,
      );
      c.rotate(cos(f.a) * launch * 0.76);
      c.scale(f.face, 1 - 0.13 * u);
      if (u < 0.17) c.filter = "brightness(170%)";
      c.drawImage(I.enemies, ...crops[f.k], -w / 2, -0.88 * w, w, w);
      c.filter = "none";
      c.globalAlpha = r * clamp(u * 6, 0, 1);
      for (let i = 0; i < 18; i++) {
        let x = sin(i * 123) * w * (0.26 + u * 0.55),
          y = -(i % 7) * 0.1 * w - u * 67;
        c.fillStyle = i % 4 ? "#17132b" : f.col;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 6 * r, y - 12 * r);
        c.lineTo(x + 10 * r, y + 3 * r);
        c.fill();
      }
      break;
    }
    case "wake": {
      c.translate(0, -31);
      c.rotate(f.a);
      c.globalCompositeOperation = "lighter";
      const end = 204 * (1 - r ** 3);
      for (let j = 0; j < 14; j++) {
        const d = sparkSeed(j + 53),
          x = end * (0.3 + 0.67 * d),
          y = (sparkSeed(j) - 0.5) * 58;
        glow(x, y, 46 + 55 * d, 16, ice, 0.21 * r, 0, true);
        glow(x, y, 62, 1 + 2 * d, "#cbffff", 0.74 * r, 0.06 * sin(j));
      }
      break;
    }
    case "seal": {
      c.scale(1, 0.64);
      c.rotate(u * 1.5);
      const R = (f.col === ice ? 109 : 80) * (1 + 0.6 * u);
      c.globalCompositeOperation = "lighter";
      c.globalAlpha *= 0.7;
      for (let i = 0; i < 25; i++) {
        const a = (i * T) / 25;
        glow(cos(a) * R, sin(a) * R, 45, 17, f.col, 0.28, a + T / 4, true);
      }
      for (let j = 0; j < 8; j++) {
        c.rotate(T / 8);
        c.beginPath();
        c.arc(0, 0, R, 0, 0.58);
        c.strokeStyle = f.col;
        c.lineWidth = r * 2;
        c.stroke();
        line(R - 14, 0, R + 17, 0, white, 1.4);
        line(R, 0, R + 7, 7, f.col, 2);
        line(R + 7, 7, R + 14, 0, f.col, 2);
      }
      break;
    }
    case "embers":
      drift(f, u);
      break;
    case "blade":
      bladeWake(f, u);
      break;
    case "contact":
      impact(f, u);
      break;
    case "trace":
    case "wave":
    case "slash":
      swordTrail(f, u);
      break;
  }
  c.restore();
}
function world() {
  c.save();
  c.translate(-cam.x + (rand() - 0.5) * shake, -cam.y + (rand() - 0.5) * shake);
  c.drawImage(I.map, 0, 0, 2379, 1488);
  box(0, 0, 2379, 1488, "#0d173326");
  if (p.cast || p.rush) box(cam.x, cam.y, 1280, 720, "#1209235c");
  flow();
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let f of fx) {
    const ratio = f.life / f.max;
    if (f.kind === "contact")
      glow(f.x, f.y + 37, 103, 30, "#ff5d22", 0.49 * ratio);
    if (f.kind === "wave" || f.kind === "slash" || f.kind === "blade")
      glow(f.x, f.y + 44, 182, 54, f.col, 0.15 * ratio);
  }
  c.restore();
  for (let e of mobs) telegraph(e);
  rootWarnings();
  if (mouse && mode === "play" && (!p.cast || p.pulses)) {
    const a = angle({ x: p.x - cam.x, y: p.y - cam.y - 36 }, mouse);
    c.save();
    c.translate(p.x, p.y - 36);
    c.rotate(a);
    const range = p.cast
      ? 216
      : ((p.atk ? p.hot : p.boost) ? empowered : cuts)[
          p.atk ? p.cut : combo % 3
        ].reach;
    line(
      41,
      0,
      range,
      0,
      gradient(41, 0, range, 0, "#ffeeb100", "#ffeeb1cf"),
      1.6,
    );
    for (let d of [-1, 1]) line(range, 0, range - 13, d * 6, gold, 2);
    c.restore();
  }
  for (let o of [...mobs, p]) {
    let s = o === p ? 31 : size[o.k] * 0.41;
    ellipse(o.x, o.y, s, 8, "#07102670");
  }
  for (let f of fx)
    if (["ghost", "seal", "wake", "defeat"].includes(f.kind)) effectDraw(f);
  let hidden = false;
  for (let e of [...mobs].sort((a, b) => a.y - b.y)) {
    if (!hidden && !p.rush && e.y > p.y) {
      hero();
      hidden = true;
    }
    enemy(e);
  }
  if (!hidden) hero();
  for (const d of dragons) drawDragon(d);
  if (boss?.hp > 0 && boss.roots)
    for (const root of boss.roots) {
      c.beginPath();
      c.arc(
        root.x,
        root.y,
        root.r + 4,
        -T / 4,
        -T / 4 + T * clamp(1 - boss.rootTime / 1.1, 0, 1),
      );
      c.strokeStyle = "#ffebae";
      c.lineWidth = 3;
      c.stroke();
    }
  // Overdraw projectile cores after the sword trails so incoming fire stays legible.
  for (let s of shots) {
    c.save();
    c.translate(s.x, s.y - 23);
    c.rotate(s.a);
    c.globalCompositeOperation = "lighter";
    glow(-19, 0, 43, 12, "#ff3712", 0.78, 0, true);
    glow(-13, 0, 29, 4, "#ff7e39", 0.91);
    glow(0, 0, 30, 30, "#ff3422", 0.62);
    c.restore();
  }
  for (let f of fx)
    if (!["ghost", "seal", "wake", "defeat", "label"].includes(f.kind))
      effectDraw(f);
  for (let s of shots) {
    ellipse(s.x, s.y - 23, 9, 9, "#9e160e");
    glow(s.x, s.y - 23, 13, 13, "#ff5a15", 1);
    ellipse(s.x, s.y - 23, 4.7, 4.7, "#ffdf8b");
  }
  for (let f of fx) if (f.kind === "label") effectDraw(f);
  c.restore();
  if (flash > 0) box(0, 0, 1280, 720, "rgba(255,236,195," + flash + ")");
  motes(clock);
}
function hud() {
  if (p.cast || p.rush)
    box(0, 0, 1280, 115, gradient(0, 0, 0, 115, "#040b1cf4", "#040b1c00"));
  if (clock < p.until && p.streak >= 2) {
    text(p.streak + "  HIT", 30, 145, 26, p.streak >= 10 ? gold : white);
    box(30, 155, (108 * (p.until - clock)) / 1.72, 2, gold);
  }
  if (p.cast || p.rush) {
    actionBanner();
  }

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
    text(
      boss.fury ? "枯冠   /   荆棘潮汐" : "黑流之主   ·   枯冠",
      640,
      41,
      21,
      white,
      "center",
    );
    box(433, 54, 414, 8, ink);
    if (boss.hp > 0 && boss.previousHp)
      box(433, 54, (414 * boss.previousHp) / life[4], 8, gold);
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
    679,
    16,
    white,
  );
  for (let [x, key, name, status, done] of [
    [825, "Q", names[2], p.qcd ? p.qcd.toFixed(1) + "s" : "就绪", !p.qcd],
    [
      610,
      "空格",
      equipped(1) ? names[1] : "闪避",
      p.cd ? p.cd.toFixed(1) + "s" : "就绪",
      !p.cd,
    ],
    [
      1040,
      "E",
      p.boost ? "强化普攻" : names[3],
      p.boost
        ? p.boost.toFixed(1) + "s"
        : p.sp >= 100
          ? "释放"
          : Math.floor(p.sp) + "%",
      p.boost > 0 || p.sp >= 100,
    ],
  ]) {
    if ((key === "Q" && !equipped(2)) || (key === "E" && !equipped(3)))
      continue;
    if (key === "E" && p.boost)
      box(x, 637, (205 * p.boost) / boostTime, 5, red);
    if (key === "空格" && p.night) box(x, 640, (205 * p.night) / 1.12, 3, ice);
    box(x, 644, 205, 53, done ? "#0c172de8" : "#061023ac");
    box(x, 695, 205, 2, done ? gold : "#687b98");
    text(key, x + 13, 677, 16, gold);
    text(name, x + (key === "空格" ? 54 : 35), 677, 16);
    text(status, x + 193, 677, 15, done ? gold : ice, "right");
  }
  if (clock < 5 && !p.rush && !p.cast)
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
  text("0 全技能    1 奔夜    2 绝影-驰    3 天喟", 76, 477, 17, ice);
  text("当前携带    /    " + names[loadout], 76, 511, 18, gold);
  box(76, 539, 324, 66, "#ed4835");
  text("开始作战", 99, 581, 24);
  text("ENTER   →", 376, 580, 16, white, "right");
  text("WASD  移动      空格  闪避      Q  绝影-驰      E  天喟", 77, 656, 17);
  text("F11   全屏     /     v0.19", 1220, 656, 15, white, "right");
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
  if (mode === "play") {
    while (dt > 0 && mode === "play") {
      const step = Math.min(dt, 1 / 60);
      update(step);
      dt -= step;
    }
  }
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
    "step0",
    "step1",
    "step2",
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
).then(() => {
  if (document.createElement) warmBrushes();
  mode = "title";
});
