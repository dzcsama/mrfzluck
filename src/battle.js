'use strict';
const clamp = (a, min, max) => Math.min(max, Math.max(min, a));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const stepPos = (a, dir, n) => ({ x: a.x + Math.cos(dir) * n, y: a.y + Math.sin(dir) * n });
const shortName = (h) => (h.id === 0 ? '陈' : actors[h.id].name);
const M = 40,
  W = 1120,
  H = 660;
function point(a) {
  return { x: a.x, y: a.y };
}
class Battle {
  constructor(run, type, first = 0) {
    this.r = run;
    this.type = type;
    this.t = 0;
    this.p = { x: W * 1.5, y: 330 };
    this.team = run.crew.map((o) => ({
      ...o,
      mp: o.master[o.skill],
      sp: info(o).start,
      cd: 0,
      active: 0,
      guard: run.items.includes(34) ? 240 : 0,
      shield: 0,
      shieldTime: 0,
      charge: 0,
      lures: run.modules?.[2] ? 3 : 2,
      refill: 0,
      calm: 0,
      autoEvade: false,
      bot: 0,
      extra: 0,
      aid: 0,
      slow: 0,
    }));
    this.index = first;
    this.keys = new Set();
    this.bolts = [];
    this.mobs = [];
    this.zones = [];
    this.fx = [];
    this.areas = [];
    this.decoys = [];
    this.drones = [];
    this.waves = [];
    this.items = new Set(run.items);
    this.boost = new Set();
    this.pool = shuffle(run.items.filter((i) => !permanent.has(i)));
    this.open = [false, true, false];
    this.power = run.items.includes(46) ? 55 : 0;
    this.timers = {};
    this.kills = 0;
    this.loot = 0;
    this.next = 0;
    this.dir = 0;
    this.inv = 1;
    this.cd = 0;
    this.dashCD = 0;
    this.dash = 0;
    this.rage = 0;
    this.weak = 0;
    this.evade = 0;
    this.knife = 3;
    this.swapBonus = 0;
    this.elites = 0;
    this.nextHeal = 5;
    this.tipTime = 0;
    this.hold = 0;
    this.shake = 0;
    this.jolt = 0;
    this.length = type === 'boss' ? 130 : type === 'hunt' ? 80 : type === 'danger' ? 75 : 60;
    this.posts = [0, 1, 2].flatMap((k) =>
      [
        [272, 180],
        [805, 465],
        [840, 157],
        [241, 488],
      ].map(([x, y]) => ({ x: k * W + x, y })),
    );
    this.boxes = [
      { x: W / 2, y: 255 },
      { x: 2.5 * W, y: 425 },
    ];
    this.areas = [
      { ...this.p, x: this.p.x - 240, y: 335, kind: 'trap', r: 47, time: Infinity },
      { ...this.p, x: this.p.x + 260, y: 300, kind: 'trap', r: 47, time: Infinity },
    ];
    this.totems = run.modules || [];
    this.fusions = fused(run.items).map((f) => f[0]);
    this.nextBack = 0;
    if (type === 'boss') this.spawn(4);
    if (type === 'hunt') for (let i = 0; i < 3; i++) this.spawn(3);
    this.note(
      type === 'hunt'
        ? '击倒 3 名标记精英'
        : type === 'boss'
          ? '击败 ' + bosses[run.floor]
          : '左右门外藏有补给 · 走近自动拾取',
    );
  }
  get hero() {
    return this.team[this.index];
  }
  live(id) {
    return this.team.find((h) => h.id === id && h.hp > 0);
  }
  has(n) {
    return this.items.has(n);
  }
  lit(n) {
    return this.boost.has(n);
  }
  note(t) {
    this.tip = t;
    this.tipTime = 2.1;
  }
  ring(p, r, c, life = 0.32) {
    this.fx.push({ ...point(p), r, c, life, d: life });
  }
  beam(a, b, c, width = 3) {
    this.fx.push({ ...point(a), to: point(b), c, width, life: 0.17, d: 0.17 });
  }
  label(p, text, c) {
    this.fx.push({ ...point(p), text, c, d: 0.66, life: 0.66 });
  }
  near(range = Infinity, p = this.p) {
    return this.mobs
      .filter((e) => e.hp > 0 && dist(p, e) < range + e.radius)
      .sort((a, b) => dist(p, a) - dist(p, b));
  }
  atk(h) {
    return (
      actors[h.id].atk *
      (this.has(57) ? 1.18 : 1) *
      (1 +
        0.09 * this.r.floor +
        (h.elite ? 0.17 : 0) +
        (h.helpers.includes(6) ? 0.08 : 0) +
        bond(this.r, actors[h.id].job)) *
      (this.has(7) ? 1 + (3 - this.team.length) * (this.lit(7) ? 0.22 : 0.12) : 1)
    );
  }
  gain(h, x) {
    if (!h.active) h.sp = Math.min(cost(h), h.sp + x);
  }
  heal(h, n) {
    if (!h || h.hp <= 0 || h.hp >= actors[h.id].max) return;
    const amount = Math.min(
      actors[h.id].max - h.hp,
      n *
        (this.has(57) ? (this.lit(57) ? 0.9 : 0.7) : 1) *
        (this.has(3) ? 1.2 : 1) *
        (h.helpers.includes(7) ? 1.08 : 1),
    );
    h.hp += amount;
    if (n >= 40) this.label(this.p, shortName(h) + ' +' + Math.ceil(amount), '#9effab');
  }
  // 计时按战斗秒结算。没有有效目标时保留本次触发。
  ready(id, seconds) {
    if (!this.has(id) || this.t < (this.timers[id] ?? seconds)) return false;
    this.timers[id] = this.t + seconds;
    return true;
  }
  relicTick() {
    const p = this.p,
      h = this.hero;
    if (this.ready(35, 8)) {
      const wounded = this.team.filter((x) => x.hp > 0 && x.hp < actors[x.id].max);
      wounded.sort((a, b) => a.hp / actors[a.id].max - b.hp / actors[b.id].max);
      for (const x of wounded.slice(0, this.lit(35) ? 2 : 1)) this.heal(x, actors[x.id].max * 0.06);
    }
    if (this.ready(38, 9)) {
      this.ring(p, 200, '#ffd76a');
      for (const e of this.near(200)) if (e.kind < 3) e.stop = Math.max(e.stop, 1);
      if (this.lit(38)) this.bolts = this.bolts.filter((b) => dist(p, b) > 200);
    }
    if (this.ready(61, this.fusions.includes(61) ? 4 : 7)) {
      this.ring(p, 160, '#7de6bc');
      for (const e of this.near(160)) if (e.kind < (this.lit(61) ? 4 : 3)) e.stop = Math.max(e.stop, 0.8);
    }
    if (this.trailEnd && !this.dash) {
      this.trailEnd = false;
      if (this.lit(39))
        for (const e of this.near(150)) if (e.kind < 3) this.place(e, stepPos(p, angle(p, e), 28));
      this.burst(p, 80, 350, h, '#ffd082', true);
    }
    if (!this.mobs.length) return;
    if (this.ready(16, this.fusions.includes(16) ? 2 : 3)) {
      const enemies = this.near(),
        target = enemies[0];
      if (target) {
        const a = angle(p, target);
        this.beam(p, this.lit(16) ? stepPos(p, a, 1400) : target, '#ffeebe', 5);
        for (const e of enemies) {
          const theta = angle(p, e) - a;
          if (
            e === target ||
            (this.lit(16) && Math.cos(theta) > 0 && Math.abs(Math.sin(theta)) * dist(p, e) < e.radius + 9)
          )
            this.hit(e, 420, h, true);
        }
      }
    }
    if (this.ready(18, 6)) {
      const list = this.near();
      if (this.fusions.includes(20)) list.sort((a, b) => b.hp / b.max - a.hp / a.max);
      const e = list.at(-1);
      if (e) {
        this.beam(p, e, '#ffca72', 6);
        this.hit(e, this.lit(18) && e.hp < e.max / 2 ? 1700 : 850, h, true);
      }
    }
    if (this.ready(19, 8)) {
      const radius = this.lit(19) ? 160 : 100,
        enemies = this.near();
      let best = this.fusions.includes(19) && enemies.find((e) => e.kind >= 3);
      if (!best) {
        let count = 0;
        for (const e of enemies) {
          const near = enemies.filter((x) => dist(e, x) < radius + x.radius).length;
          if (near > count) {
            count = near;
            best = e;
          }
        }
      }
      if (best) this.burst(best, radius, 620, h, '#ffa362', true);
    }
  }
  onRelicActivated(i) {
    if (i === 34) for (const h of this.team) if (h.hp) h.guard += 180;
    if (i === 46) for (const h of this.team) if (h.hp) this.gain(h, 4);
    if (this.has(44))
      for (const h of this.fusions.includes(44) ? this.team : [this.hero])
        this.heal(h, actors[h.id].max * (this.lit(44) ? 0.07 : 0.04));
    if (this.has(45)) this.burst(this.p, this.lit(45) ? 320 : 160, 340, this.hero, '#96deff');
  }

  activate() {
    let n = this.lit(15) ? 2 : 1;
    while (n-- && this.pool.length) {
      const i = this.pool.pop();
      this.boost.add(i);
      this.onRelicActivated(i);
      this.note('藏品活化  /  ' + relics[i][0] + ' · ' + relics[i][2]);
      this.ring(this.p, 120, '#ffcc63');
    }
  }
  energize(n) {
    if (this.pool.length) {
      this.power += n * (this.has(15) ? 1.4 : 1);
      while (this.power >= 100 && this.pool.length) {
        this.power -= 100;
        this.activate();
      }
    }
  }
  hit(e, amount, h = this.hero, physical = false) {
    if (!e || e.hp <= 0) return;
    const pen = (this.has(2) ? 8 : 0) + (h.id === 1 && h.elite ? 15 : 0);
    let dmg = amount * (physical ? 0.94 : 1 - Math.max(0, e.resist - pen) / 100) * (this.rage > 0 ? 1.25 : 1);
    if (this.has(1) && dist(this.p, e) < 120) dmg *= 1.18;
    if (!physical && this.lit(2) && Math.random() < 0.15) dmg *= 2;
    if (this.has(20) && e.hp < e.max * (this.lit(20) ? 0.5 : 0.3)) dmg *= 1.22;
    if (this.has(21) && dist(e, this.p) > 240) dmg *= this.lit(21) ? 1.3 : 1.16;
    if (this.has(22) && e.kind >= 3) dmg *= 1.14;
    if (this.has(23) && physical) dmg *= this.lit(23) ? 1.4 : 1.22;
    if (this.has(24) && e.hp > e.max * (this.lit(24) ? 0.5 : 0.75)) dmg *= 1.25;
    if (this.has(31) && (e.stop > 0 || e.mute > 0)) dmg *= this.lit(31) ? 1.42 : 1.24;
    if (this.has(56)) dmg *= this.lit(56) ? 1.4 : 1.28;
    if (this.has(58)) dmg *= e.kind >= 3 ? 1.35 : this.lit(58) ? 1 : 0.88;
    if (this.has(59) && dist(e, this.p) < 120) dmg *= 1.28;
    e.hp -= dmg;
    e.flash = 0.09;
    if (this.fx.length < 95)
      this.label(
        { x: e.x + Math.random() * 25 - 12, y: e.y - 25 },
        Math.ceil(dmg),
        physical ? '#f7ebce' : dmg > 700 ? '#ffcb76' : '#bcf2ff',
      );
    if (e.hp > 0) return;
    this.kills++;
    if (this.has(32) && this.kills % 12 === 0)
      this.heal(this.hero, actors[this.hero.id].max * (this.lit(32) ? 0.09 : 0.05));
    if (e.kind === 3 && this.has(47)) {
      for (const x of this.team) this.heal(x, actors[x.id].max * 0.08);
      if (this.lit(47)) this.energize(50);
    }
    this.energize(e.kind >= 3 ? 48 : 9);
    if (e.kind === 3) this.elites++;
    if (this.lit(1) && dist(this.p, e) < 120) this.heal(this.hero, 12);
    if (this.r.roster.includes(8) && this.kills % 10 === 0)
      this.label(this.p, '小咕 ▸ ' + this.kills + ' 连斩！', '#ffcd60');
    if (e.mute > 0 && h.id === 0 && h.skill === 0 && h.mp === 3 && h.active && h.extra < 5) {
      let t = Math.min(0.3, 5 - h.extra);
      h.active += t;
      h.extra += t;
    }
    this.ring(e, e.radius + 10, '#ffc091', 0.22);
  }
  burst(p, r, dmg, h, color, physical = false) {
    this.ring(p, r, color);
    for (const e of this.near(r, p)) this.hit(e, dmg, h, physical);
  }
  // 世界由三间庭院与两道窄门构成。仅在中间的门洞允许跨房。
  place(obj, v, rad = 15) {
    let x = clamp(v.x, 45, W * 3 - 45),
      y = clamp(v.y, 70, H - 60);
    for (let i of [W, 2 * W])
      if (Math.abs(y - 330) > 68 && (Math.abs(x - i) < 34 || (obj.x - i) * (x - i) < 0))
        x = i + Math.sign(obj.x - i || 1) * 34;
    for (let o of this.posts) {
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < rad + 26) {
        const q = stepPos(o, Math.atan2(y - o.y, x - o.x), rad + 26);
        x = q.x;
        y = q.y;
      }
    }
    obj.x = x;
    obj.y = y;
  }
  spawn(k) {
    const a = Math.random() * Math.PI * 2,
      p = stepPos(this.p, a, 330 + Math.random() * 170);
    const room = Math.floor(this.p.x / W);
    p.x = clamp(p.x, W * room + 55, W * (room + 1) - 55);
    p.y = clamp(p.y, 75, 590);
    if (dist(p, this.p) < 200) p.x = this.p.x + (this.p.x % W > 560 ? -310 : 310);
    let max =
      [310, 445, 580, 3100, 12600][k] *
      (1 + this.r.floor * (k === 4 ? 0.68 : 0.34)) *
      (this.type === 'danger' ? 1.2 : 1);
    this.mobs.push({
      ...p,
      kind: k,
      hp: max,
      max,
      radius: [14, 15, 18, 27, 40][k],
      speed: [64, 117, 45, 66, 88][k] + this.r.floor * 6,
      cd: 0.9,
      mute: 0,
      stop: 0,
      face: a + Math.PI,
      flash: 0,
      resist: [0, 10, 15, 12, 16][k],
      cast: 2,
    });
  }
  warning(kind) {
    if (kind === 1) return this.bolts.some((b) => dist(this.p, b) < 82);
    if (kind === 0) return this.zones.some((z) => z.time < 0.36 && dist(this.p, z) < z.r);
    return !!this.pending;
  }
  switchTo(i) {
    const h = this.team[i],
      old = this.hero;
    if (!h || !h.hp || old === h) return;
    const support = this.warning(h.id);
    if (this.pending && h.id !== 2) return;
    if (!support && (this.cd > 0 || this.chain)) return;
    this.chain = null;
    this.cd = this.has(42) ? (this.lit(42) ? 0.6 : 0.8) : 1;
    if (this.has(40) && this.t >= (this.timers[40] || 0)) {
      h.guard = Math.min(600, h.guard + (this.lit(40) ? 170 : 90));
      this.timers[40] = this.t + (this.fusions.includes(40) ? 4 : 6);
    }
    if (this.has(41) && this.t >= (this.timers[41] || 0)) {
      this.heal(old, actors[old.id].max * (this.lit(41) ? 0.1 : 0.06));
      this.timers[41] = this.t + (this.fusions.includes(40) ? 4 : 10);
    }
    this.index = i;
    this.weak = 0;
    this.evade = 0;
    if (old.id === 1) {
      old.bot = old.active && old.skill === 2 ? Math.min(6, old.active) : 2;
      if (old.skill === 2) old.active = old.bot;
    }
    if (h.id === 0) {
      const dir = angle(this.p, this.near()[0] || stepPos(this.p, this.dir, 30));
      for (const e of this.near(110)) if (Math.cos(angle(this.p, e) - dir) > 0) this.hit(e, this.atk(h), h);
      this.fx.push({ ...point(this.p), dir, r: 110, d: 0.26, life: 0.26, c: '#ff7753' });
    }
    if (this.has(13) && this.swapBonus <= 0) {
      this.gain(h, 3);
      this.swapBonus = this.lit(13) ? 4 : 8;
    }
    this.ring(this.p, 55, actors[h.id].color);
    if (!support) return;
    this.inv = h.id === 2 ? 1 : 0.5;
    this.energize(24);
    if (h.id === 2) {
      this.pending = null;
      this.heal(old, actors[old.id].max * 0.25);
      h.rescue = 60;
      this.gain(h, 8);
    } else if (h.id === 1) {
      this.bolts = this.bolts.filter((b) => dist(this.p, b) > 200);
      this.burst(this.near()[0] || this.p, 135, this.atk(h) * 3, h, '#7be8ff');
    } else {
      this.burst(this.p, 155, this.atk(h) * 2, h, '#ffb379');
      this.gain(h, 4);
      this.weak = 2;
    }
    if (this.has(43))
      for (const e of this.near(200)) if (e.kind < 4) e.stop = Math.max(e.stop, this.lit(43) ? 2 : 1);
    if (this.has(14)) this.rage = 5;
    if (this.lit(14)) this.burst(this.p, 200, 800, h, '#ffeac0');
    this.note('极限支援  /  ' + ['迎击', '消磁', '致命救援'][h.id]);
  }
  hurt(n, magic = false, heavy = false, trap = false) {
    const h = this.hero,
      m = this.live(2),
      p = this.p;
    if (this.inv > 0 || this.chain || this.pending || this.finished) return;
    const inField = this.areas.some((z) => z.kind === 'safe' && dist(p, z) < z.r);
    if (h.autoEvade || ((this.evade > 0 || (magic && inField)) && Math.random() < 0.3)) {
      h.autoEvade = false;
      this.label(p, '闪避', '#ffe7af');
      return;
    }
    if (heavy && h.helpers.includes(4) && !(h.block > 0)) {
      h.block = 24;
      this.ghost(4);
      return;
    }
    if (magic && m?.skill === 1 && m.charge && h.shield <= 0) {
      m.charge--;
      h.shield = this.atk(m) * 2.2;
      h.shieldTime = 5;
      this.ring(p, 62, '#8cf7ed');
    }
    const a = actors[h.id];
    const res = a.resist + (m ? (m === h ? 15 : 8) : 0) + (h.shield ? 15 : 0) + (inField ? 25 : 0);
    let v = magic
      ? n * Math.max(0.1, 1 - res / 100) * (trap && inField ? 0.7 : 1)
      : Math.max(n * 0.18, n - a.armor);
    if (this.has(33) && !magic) v *= this.lit(33) ? 0.78 : 0.88;
    if (this.lit(22) && heavy) v *= 0.8;
    if (this.fusions.includes(34) && magic && h.guard > 0) v *= 0.8;
    if (this.has(56)) v *= 1.2;
    if (magic) {
      let used = Math.min(v, h.shield);
      v -= used;
      h.shield -= used;
    }
    let absorbed = Math.min(v, h.guard);
    v -= absorbed;
    h.guard -= absorbed;
    if (!v) return;
    if (v >= h.hp && !trap && m && m !== h && m.rescue <= 0) {
      this.pending = { left: 0.45, damage: v };
      return;
    }
    this.applyDamage(v);
  }
  applyDamage(v) {
    const h = this.hero;
    h.hp = Math.max(0, h.hp - v);
    if (h.hp > 0) {
      if (this.has(63) && !this.seedUsed && h.hp < actors[h.id].max * 0.3) {
        this.seedUsed = true;
        this.heal(h, actors[h.id].max * 0.18);
        if (this.lit(63)) h.guard += 220;
      }
      if (this.has(29)) this.burst(this.p, this.lit(29) ? 160 : 100, 260, h, '#fff2be', true);
    }
    h.calm = 0;
    this.inv = 0.38;
    this.shake = 0.18;
    this.label(this.p, '−' + Math.ceil(v), '#ff7565');
    if (h.hp <= 0) {
      let i = this.team.findIndex((t) => t.hp > 0);
      if (i < 0) {
        this.finished = 'loss';
        return;
      }
      this.index = i;
      this.inv = 1;
      this.chain = null;
      this.note(shortName(h) + ' 倒下了');
    }
  }
  ghost(id) {
    this.label({ ...this.p, y: this.p.y - 56 }, helpers[id][0] + ' · 协战', '#ffd897');
    this.fx.push({ ...point(this.p), helper: id, d: 0.7, life: 0.7 });
  }
  moveAngle() {
    const k = this.keys,
      dx = Number(k.has('KeyD')) - Number(k.has('KeyA')),
      dy = Number(k.has('KeyS')) - Number(k.has('KeyW'));
    return dx || dy ? Math.atan2(dy, dx) : null;
  }
  dodge() {
    if (this.dashCD > 0 || this.pending || this.chain) return;
    if (this.has(17))
      this.areas.push({
        ...point(this.p),
        kind: 'spikes',
        r: this.lit(17) ? 120 : 80,
        time: 3,
        tick: 0,
        h: this.hero,
      });
    if (this.has(39)) this.trailEnd = true;
    this.dash = 0.18;
    this.dashDir = this.moveAngle() ?? this.dir;
    this.inv = 0.34;
    this.dashCD = this.lit(12) ? 1.05 : 1.5;
    if (this.warning(0) || this.warning(1)) {
      this.weak = 2;
      if (!this.hero.id && this.totems[0]) this.gain(this.hero, 1);
      if (this.has(37)) this.energize(20);
      if (this.lit(37)) this.gain(this.hero, 2);
      const target = this.near()[0];
      if (this.has(30) && target) {
        this.beam(stepPos(target, -Math.PI / 2, 180), target, '#bfebff', 6);
        const zap = this.fusions.includes(30) ? 1080 : 540;
        if (this.lit(30)) this.burst(target, 80, zap, this.hero, '#78eaff');
        else this.hit(target, zap);
      }
      this.note('完美闪避');
      this.hold = 0.2;
      if (this.hero.helpers.includes(3)) {
        this.burst(this.p, 144, this.atk(this.hero) * 2, this.hero, '#e0faff');
        this.gain(this.hero, 3);
        this.ghost(3);
      }
    }
  }
  deploy(p = this.aim, free = false) {
    let h = this.hero;
    if (!free && (!h.elite || h.id !== 2 || h.lures < 1 || this.pending)) return;
    if (!free) h.lures--;
    let q = point(this.p);
    this.place(q, p && dist(p, this.p) < 330 ? p : stepPos(this.p, this.dir, 95));
    this.decoys.push({ ...q, hp: 3000, time: free ? 7 : 12 });
    this.ring(q, 90, '#a1ffd6');
  }
  cast(h = this.hero) {
    if (this.pending || h.active || h.sp < cost(h) || this.chain) return;
    const s = info(h),
      i = h.skill;
    if (h.id === 0 && i === 1 && !this.near(340).length) {
      this.note('追击范围内没有目标');
      return;
    }
    h.sp = 0;
    h.active = s.duration;
    h.extra = 0;
    if (this.has(28)) {
      this.burst(this.p, 120, 400, h, '#ffc96e', true);
      if (this.lit(28)) h.guard = Math.min(600, h.guard + 140);
    }
    this.note(s.name);
    this.ring(this.p, 110, actors[h.id].color);
    if (h.id === 0 && i === 1)
      this.chain = {
        target: this.aim ? this.near(340).sort((a, b) => dist(a, this.aim) - dist(b, this.aim))[0] : null,
        n: h.mp >= 2 ? 10 : 8,
        total: 0,
        wait: 0,
        stack: 0,
      };
    if (h.id === 0 && i === 2)
      this.waves.push({
        ...point(this.p),
        dir: this.aim ? angle(this.p, this.aim) : this.dir,
        hit: new Set(),
        path: [],
        time: 1.1,
        h,
      });
    if (h.id === 2 && i === 0 && h.mp === 3)
      for (const x of this.team) {
        this.heal(x, this.atk(h) * 1.7);
        x.slow = 0;
      }
    if (h.id === 2 && i === 2) {
      this.areas.push({ ...point(this.p), time: 20, r: h.mp >= 2 ? 340 : 280, kind: 'safe', tick: 0, h });
      if (h.mp === 3) for (const x of [-118, 118]) this.deploy({ x: this.p.x + x, y: this.p.y }, true);
    }
  }

  blade(dt, h) {
    const p = this.p,
      c = this.chain,
      atk = this.atk(h);
    if (c) {
      if ((c.wait -= dt) > 0) return;
      const e = c.target?.hp > 0 ? c.target : this.near(370)[0];
      if (!e || !c.n || c.total >= 16) {
        this.chain = null;
        this.evade = 4;
        this.inv = 0.28;
        this.place(p, stepPos(p, this.moveAngle() ?? this.dir, 65));
        return;
      }
      c.stack = c.target === e ? c.stack + 1 : 0;
      c.target = e;
      c.total++;
      c.wait = 0.12;
      c.n--;
      const pos = stepPos(e, c.total * 2.4, 40);
      this.beam(p, pos, '#fff8b6', 7);
      this.place(p, pos);
      this.beam(p, e, '#ff553f', 10);
      this.hit(e, atk * 1.5 * (h.mp === 3 ? 1 + Math.min(0.5, c.stack * 0.1) : 1));
      if (e.hp <= 0) c.n++;
      return;
    }
    if (h.cd > 0) return;
    const wide = h.active && h.skill === 2,
      fast = h.active && h.skill === 0;
    const r = (wide ? 180 : fast && h.mp >= 2 ? 125 : 104) + (this.has(25) ? 24 : 0),
      targets = this.near(r);
    if (!targets.length) return;
    h.cd = 0.75 / (fast ? 1.25 : 1);
    this.dir = angle(p, this.manual && this.aim ? this.aim : targets.find((e) => e.kind >= 3) || targets[0]);
    this.fx.push({ ...point(p), dir: this.dir, r, d: 0.26, life: 0.26, c: wide ? '#fff7ac' : '#ff6c55' });
    let landed = false;
    for (const e of targets
      .filter((e) => Math.cos(angle(p, e) - this.dir) >= (this.lit(25) ? 0 : 0.5))
      .slice(0, wide ? (h.mp >= 2 ? 8 : 6) : Infinity)) {
      landed = true;
      const dot = Math.cos(angle(e, p) - e.face);
      const back = dot < -0.5 || this.weak > 0 || (this.lit(11) && dot < 0.5);
      if (back && this.fusions.includes(11) && this.t >= this.nextBack) {
        this.gain(h, 1);
        this.nextBack = this.t + 1;
      }
      const factor = back ? 1.35 + (this.has(11) ? 0.25 : 0) : dot < 0.5 ? 1.2 : 1;
      if (fast && e.kind !== 4) e.mute = h.mp >= 2 ? 3 : 2;
      for (let i = 0; i < (wide ? 3 : fast ? 2 : 1); i++)
        this.hit(e, atk * factor * (fast ? 0.85 * (e.kind === 4 ? 1.1 : 1) : 1));
      if (wide && back && this.jolt <= 0) {
        this.burst(e, 87, atk, h, '#ff9060');
        this.jolt = 0.4;
      }
    }
    if (landed && h.skill === 0) this.gain(h, 1);
  }
  dronesTick(dt, h) {
    const front = h === this.hero,
      s = h.skill,
      enh = !!h.active,
      patrol = enh && s === 1,
      storm = enh && s === 2;
    const n = front
      ? enh
        ? storm
          ? 3
          : 2
        : 1
      : patrol
        ? h.mp === 3
          ? 2
          : 1
        : h.bot > 0
          ? storm
            ? 3
            : 1
          : 0;
    const power = this.atk(h) * (patrol ? 1.2 : 1) * (front ? 1 : patrol && h.mp === 3 ? 0.45 : 0.4);
    const speed = enh && !s ? 1.45 : patrol && h.mp >= 2 ? 1.2 : 1;
    this.drones.length = n;
    if (!n) return;
    const list = this.near(storm ? Infinity : patrol ? 480 : 280);
    if (storm) list.sort((a, b) => (b.kind === 2) - (a.kind === 2));
    if (!s && enh) list.sort((a, b) => b.kind - a.kind);
    if (front && !storm && h.cd <= 0 && list.length) {
      h.cd = 1.2 / speed;
      this.dir = angle(this.p, list[0]);
      this.beam(this.p, list[0], '#69cfff');
      this.hit(list[0], power, h);
    }
    const used = new Set();
    for (let i = 0; i < n; i++) {
      let d = (this.drones[i] ??= { ...point(this.p), cd: 0, n: 0 });
      if (
        !list.includes(d.target) ||
        d.target?.hp <= 0 ||
        (patrol && used.has(d.target)) ||
        (!s && enh && d.target !== list[0])
      ) {
        d.target = (patrol && list.find((e) => !used.has(e) && e.hp > 0)) || list[0];
        d.n = this.totems[1] ? 1 : 0;
      }
      const e = d.target;
      used.add(e);
      const o = stepPos(this.p, this.t * 2 + i * 2, 49);
      d.x = o.x;
      d.y = o.y - 28;
      d.cd -= dt;
      if (!e || d.cd > 0 || e.hp <= 0) continue;
      d.cd = (0.63 / speed) * (front && this.has(26) ? (this.lit(26) ? 0.76 : 0.88) : 1);
      this.beam(d, e, '#8cf2ff', 2);
      this.hit(e, power * Math.min(0.9, 0.3 + d.n * 0.15), h);
      d.n += !s && enh ? 2 : 1;
      if (storm) e.stop = 0.3;
      if (enh && Math.random() < (this.has(9) ? 0.2 : 0.12)) {
        this.burst(e, storm && h.mp >= 2 ? 108 : 80, power * (!s && h.mp >= 2 ? 3.8 : 3), h, '#69ccff');
        d.cd += 0.6;
        if (s || h.mp < 3) d.n = 0;
        for (const a of this.near(210, e)
          .filter((a) => a !== e)
          .slice(
            0,
            (storm && h.mp === 3 ? 3 : 0) + Number(this.lit(9)) + (this.fusions.includes(9) ? 2 : 0),
          )) {
          this.beam(e, a, '#88edff');
          this.hit(a, power, h);
        }
      }
    }
  }
  medic(dt, h) {
    const front = h === this.hero;
    if (h.elite && h.lures < (this.totems[2] ? 3 : 2) && (h.refill += dt) >= 30) {
      h.refill = 0;
      h.lures++;
    }
    const buff = h.active && h.skill === 0;
    if (h.cd > 0 || (!front && !buff)) return;
    const ratio = (x) => x.hp / actors[x.id].max;
    const hurt = this.team.filter((x) => x.hp && ratio(x) < 1).sort((a, b) => ratio(a) - ratio(b));
    const power = this.atk(h);
    if (hurt.length) {
      for (const x of hurt.slice(0, buff ? 2 : 1)) {
        this.heal(
          x,
          power *
            (this.has(27) && ratio(x) < (this.lit(27) ? 0.8 : 0.5) ? 1.3 : 1) *
            (buff ? 1.7 : 1) *
            (front ? 1 : 0.5) *
            (buff && h.mp >= 2 && ratio(x) < 0.3 ? 1.4 : 1),
        );
        if (this.fusions.includes(10))
          this.heal(
            hurt.find((z) => z !== this.hero),
            power * 0.25 * (front ? 1 : 0.5),
          );
        if (this.has(10)) x.guard = Math.max(x.guard, Math.min(300, x.guard + (this.lit(10) ? 80 : 40)));
      }
      h.cd = buff ? 1.5 : 2.4;
      this.ring(this.p, 74, '#95ffc3');
    } else if (front) {
      const e = this.near(280)[0];
      if (e) {
        h.cd = 1.2;
        this.beam(this.p, e, '#a3eec2');
        this.hit(e, power * 0.75, h);
      }
    }
  }
  updateMember(h, dt) {
    if (!h.hp) return;
    const front = h === this.hero;
    for (const key of ['active', 'cd', 'rescue', 'bot', 'block', 'slow', 'aid', 'shieldTime'])
      if (h[key] > 0) h[key] = Math.max(0, h[key] - dt);
    if (!h.shieldTime && h.shield) {
      if (this.live(2)?.mp === 3) this.heal(h, h.shield * 0.5);
      h.shield = 0;
    }
    if (h.id || h.skill)
      this.gain(h, dt * (front ? 1 : 0.5) * (this.has(0) ? (this.lit(0) ? 1.45 : 1.15) : 1));
    if (h.helpers.includes(5) && Math.floor(this.t / 10) > Math.floor((this.t - dt) / 10)) {
      this.gain(h, (cost(h) - h.sp) * 0.25);
      this.ghost(5);
    }
    if (h.id === 2 && h.skill === 1) {
      if (h.sp >= cost(h) && h.charge < (h.mp >= 2 ? 3 : 2)) {
        h.charge++;
        h.sp = 0;
      }
    } else if (info(h).mode !== '手动' && front && h.sp >= cost(h)) this.cast(h);
    if (h.id === 1) this.dronesTick(dt, h);
    if (h.id === 2) this.medic(dt, h);
    if (!front) return;
    if (!h.id) {
      if (h.elite && (h.calm += dt) >= 6) {
        this.heal(h, 256);
        h.autoEvade = true;
        h.calm = 0;
      }
      this.blade(dt, h);
    }
    const p = this.p,
      boost = this.lit(6) ? 1.5 : 1;
    for (let i of h.helpers) {
      if (i > 2) continue;
      h['timer' + i] = (h['timer' + i] || 0) - dt;
      if (h['timer' + i] > 0) continue;
      const e = this.near(440);
      if (i === 1) {
        if (h.hp > actors[h.id].max * 0.5) continue;
        this.heal(h, actors[h.id].max * 0.12);
      } else if (!e.length) continue;
      else if (!i) {
        const a = angle(p, e[0]);
        this.beam(p, stepPos(p, a, 470), '#ffe4a8');
        for (let x of e)
          if (Math.cos(angle(p, x) - a) > 0.982) this.hit(x, this.atk(h) * 1.8 * boost, h, true);
      } else this.areas.push({ ...point(e.at(-1)), kind: 'fire', r: 98, time: 3, tick: 0, h, boost });
      h['timer' + i] = [4, 15, 6][i] * (this.has(6) ? 0.85 : 1);
      this.ghost(i);
    }
  }
  monsters(dt) {
    const p = this.p,
      f = this.r.floor;
    if ((this.next -= dt) <= 0 && this.mobs.length < 68) {
      this.next =
        Math.max(0.32, 1.3 - f * 0.105 - this.t * 0.008) *
        (this.type === 'danger' ? 0.64 : this.type === 'boss' ? 1.55 : 1);
      for (let j = 0; j < (this.t > 28 || this.t < 2 ? 2 : 1); j++) this.spawn(sample([0, 0, 0, 1, 1, 2]));
      if (this.type === 'danger' && Math.random() < 0.1) this.spawn(3);
    }
    for (const e of this.mobs) {
      if (e.hp <= 0) continue;
      const k = e.kind,
        boss = k === 4;
      e.mute -= dt;
      e.flash -= dt;
      e.stop -= dt;
      if (e.stop > 0 && !boss) continue;
      const target = this.decoys.find((d) => d.hp > 0 && dist(e, d) < 310) || p;
      let dir = angle(e, target),
        d = dist(e, target);
      if (Math.floor(e.x / W) !== Math.floor(target.x / W)) {
        const tx = W * (Math.floor(e.x / W) + (target.x > e.x ? 1 : 0));
        dir = angle(e, { x: tx + Math.sign(target.x - e.x) * 45, y: 330 });
      }
      if ((e.cast -= dt) <= 0 && boss) {
        e.cast = e.hp < e.max * 0.5 ? 3.6 : 5.2;
        const count = 6 + f;
        for (let n = 0; n < count; n++) this.shoot(e, this.t + (n * 2 * Math.PI) / count);
        if (f === 1 || f === 4) this.windup(stepPos(target, this.dir, 130), 80, 1.45, 560, true);
        if (f === 3 && this.mobs.length < 54) for (let n = 0; n < 2; n++) this.spawn(1);
        this.windup(target, 88 + f * 5, 1.2, 675 + 75 * f, true);
        if (f >= 2) for (let x of [-178, 178]) this.windup({ x: p.x + x, y: p.y }, 77, 1.35, 850, true);
      }
      e.cd -= dt;
      if (!e.wind) e.face = dir;
      if (e.wind > 0) {
        e.wind -= dt;
        continue;
      }
      if (k === 2 && e.mute <= 0 && d < 375) {
        if (e.cd <= 0) {
          this.shoot(e, dir);
          e.cd = 2.7;
        }
      } else if (d < e.radius + 34) {
        if (e.cd <= 0) {
          const delay = k >= 3 ? 0.82 : 0.46;
          e.wind = delay;
          e.cd = delay + 1;
          this.windup(target, k >= 3 ? 90 : 42, delay, [275, 250, 205, 680, 810][k] + f * 55, false, k >= 3);
        }
      } else {
        const speed = e.speed * (boss && d > 140 ? 1.35 : 1);
        const q = stepPos(e, dir, speed * dt);
        const post = this.posts.find((o) => dist(o, q) < e.radius * 0.6 + 27);
        if (post) {
          const side = Math.sin(dir - angle(e, post)) >= 0 ? 1 : -1;
          this.place(e, stepPos(e, angle(e, post) + side * Math.PI * 0.5, speed * dt), e.radius * 0.6);
        } else this.place(e, q, e.radius * 0.6);
      }
    }
    for (const z of this.zones) {
      if ((z.time -= dt) > 0) continue;
      this.ring(z, z.r, '#ff6547');
      if (dist(p, z) < z.r) this.hurt(z.n, z.magic, z.heavy);
      for (const l of this.decoys) if (dist(l, z) < z.r) l.hp -= z.n;
    }
    this.zones = this.zones.filter((z) => z.time > 0);
    for (const b of this.bolts) {
      Object.assign(b, stepPos(b, b.dir, 198 * dt));
      b.life -= dt;
      const l = this.decoys.find((l) => dist(l, b) < 24);
      if (l) {
        l.hp -= 100;
        b.life = 0;
      } else if (dist(b, p) < 19) {
        this.hurt(207 + f * 38, true);
        b.life = 0;
      }
    }
    this.bolts = this.bolts.filter((b) => b.life > 0);
    this.decoys = this.decoys.filter((l) => (l.time -= dt) > 0 && l.hp > 0);
  }
  shoot(p, dir) {
    this.bolts.push({ ...point(p), dir, life: 3.6 });
  }
  windup(p, r, time, n, magic, heavy = true) {
    this.zones.push({ ...point(p), r, time, n, d: time, magic, heavy });
  }
  landscape(dt) {
    for (const z of this.areas) {
      z.time -= dt;
      z.tick = (z.tick || 0) - dt;
      if (z.tick > 0) continue;
      if (z.kind === 'spikes') {
        for (const e of this.near(z.r, z)) if (this.lit(17) && e.kind !== 4) e.stop = Math.max(e.stop, 0.22);
        this.burst(z, z.r, 135, z.h, '#ecd396', true);
        z.tick = 0.55;
      }
      if (z.kind === 'fire') {
        this.burst(z, z.r, this.atk(z.h) * 0.64 * z.boost, z.h, '#ed762c');
        z.tick = 0.6;
      }
      if (dist(this.p, z) > z.r) continue;
      if (z.kind === 'safe') {
        this.heal(this.hero, this.atk(z.h) * 0.35);
        z.tick = 1;
      }
      if (z.kind === 'trap') {
        this.hurt(125, true, false, true);
        if (!this.lit(36)) this.hero.slow = 0.75;
        z.tick = 1;
      }
    }
    this.areas = this.areas.filter((z) => z.time > 0);
    for (let w of this.waves) {
      if (w.time > 0) {
        w.path.push(point(w));
        if (this.aim) w.dir += clamp(Math.sin(angle(w, this.aim) - w.dir), -dt * 4, dt * 4);
        Object.assign(w, stepPos(w, w.dir, 570 * dt));
        w.time -= dt;
        if (w.time <= 0) {
          w.hit.clear();
          if (w.h.mp < 3) w.path = [];
        }
      } else Object.assign(w, w.path.pop());
      for (const e of this.near(72, w))
        if (!w.hit.has(e)) {
          w.hit.add(e);
          const a = this.atk(w.h);
          this.hit(e, clamp(e.hp * (e.kind === 4 ? 0.03 : 0.25), a * 4, a * 8), w.h);
        }
    }
    this.waves = this.waves.filter((w) => w.time > 0 || w.path.length);
    for (const b of this.boxes)
      if (!b.found && dist(this.p, b) < 54) {
        b.found = true;
        const coins = this.has(50) ? 9 : 4;
        this.loot += coins;
        this.note('补给箱  /  古币 +' + coins + ' · 全队恢复 20%');
        for (const x of this.team) this.heal(x, actors[x.id].max * 0.2);
      }
  }
  tick(dt) {
    if (this.finished) return;
    if (this.pending) {
      if ((this.pending.left -= dt) <= 0) {
        const n = this.pending.damage;
        this.pending = null;
        this.applyDamage(n);
      }
      return;
    }
    if (this.hold > 0) {
      this.hold -= dt;
      dt *= 0.3;
    }
    this.t += dt;
    for (let k of [
      'inv',
      'dashCD',
      'dash',
      'cd',
      'rage',
      'weak',
      'evade',
      'knife',
      'swapBonus',
      'nextHeal',
      'tipTime',
      'shake',
      'jolt',
    ])
      if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    const p = this.p,
      h = this.hero;
    const dir = this.dash ? this.dashDir : this.moveAngle();
    this.moving = dir !== null;
    if (this.moving && !this.chain) {
      const speed = this.dash
        ? this.has(36)
          ? 1000
          : 800
        : actors[h.id].speed *
          M *
          (this.has(59) && !this.lit(59) ? 0.92 : 1) *
          (this.has(12) ? 1.1 : 1) *
          (h.slow ? 0.65 : 1);
      this.place(p, stepPos(p, dir, dt * speed));
      this.dir = dir;
    }
    const room = Math.floor(p.x / W);
    if (!this.open[room] && this.has(60)) {
      this.activate();
      if (this.lit(60)) for (const x of this.team) this.heal(x, actors[x.id].max * 0.06);
    }
    this.open[room] = true;
    this.relicTick();
    if (!this.live(1)) this.drones = [];
    for (const x of this.team) this.updateMember(x, dt);
    if (!this.knife && this.has(8)) {
      this.knife = 4;
      for (const e of this.near(500).slice(0, this.lit(8) ? 3 : 1)) {
        this.beam(p, e, '#fff2ce');
        this.hit(e, 650, h, true);
      }
    }
    if (!this.nextHeal && this.lit(3)) {
      this.nextHeal = 5;
      for (const x of this.team) this.heal(x, actors[x.id].max * 0.03);
    }
    this.landscape(dt);
    this.monsters(dt);
    this.fx = this.fx.filter((x) => (x.life -= dt) > 0);
    this.mobs = this.mobs.filter((e) => e.hp > 0);
    if (this.finished || this.pending) return;
    if (
      (this.type === 'boss' && !this.mobs.some((e) => e.kind === 4)) ||
      (this.type === 'hunt' && this.elites >= 3)
    )
      this.finished = 'win';
    else if (this.t >= this.length) this.finished = ['hunt', 'boss'].includes(this.type) ? 'loss' : 'win';
  }
}
