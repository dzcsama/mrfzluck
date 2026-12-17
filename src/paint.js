'use strict';
const ctx = document.querySelector('canvas').getContext('2d', { alpha: false });
const textures = {};
for (const n of [
  'ruin',
  'enemies',
  'unit0',
  'unit1',
  'unit2',
  'face0',
  'face1',
  'face2',
  'relics',
  'relics1',
  'relics2',
  'relics3',
]) {
  const pic = new Image();
  pic.src = 'art/' + n + '.webp';
  textures[n] = pic;
}
const camera = (g) => clamp(g.p.x - 660, 0, 3 * W - 1320);
function rect(x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
}
function text(s, x, y, size = 16, col = 'white', align = 'left') {
  ctx.font = '600 ' + size + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = col;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
}
function circle(p, r, c, fill = false, w = 2) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = c;
    ctx.fill();
  } else {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.stroke();
  }
}
function line(p, q, col, w = 2) {
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(q.x, q.y);
  ctx.lineWidth = w;
  ctx.strokeStyle = col;
  ctx.stroke();
}
function sprite(i, x, y, w) {
  // Separate atlas rectangles keep the textures independent of screen resolution.
  const [u, v, a, b] = [
    [0, 29, 367, 358],
    [391, 20, 443, 354],
    [860, 0, 383, 384],
    [4, 401, 408, 438],
    [421, 388, 450, 452],
    [904, 398, 343, 439],
  ][i];
  ctx.drawImage(textures.enemies, u, v, a, b, x - w * 0.5, y - w * 0.82, w, w);
}
function unit(i, x, y, w, flip = false) {
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(textures['unit' + i], -w * 0.5, -w * 0.82, w, w);
  ctx.restore();
}
const hot = '#ffac47',
  black = '#08111cec',
  mint = '#83f1cd';
function meter(x, y, w, h, v, color) {
  rect(x, y, w, h, '#020812c9');
  rect(x, y, w * clamp(v, 0, 1), h, color);
}
function relic(i, x, y, w) {
  const image = textures['relics' + (Math.floor(i / 16) || '')];
  const a = image.naturalWidth / 4;
  i %= 16;
  if (a) ctx.drawImage(image, (i % 4) * a, Math.floor(i / 4) * a, a, a, x, y, w, w);
}
function paint(g) {
  const p = g.p,
    h = g.hero,
    cam = camera(g);
  ctx.fillStyle = '#090f17';
  ctx.fillRect(0, 0, 1320, 742);
  ctx.save();
  ctx.translate(-cam + g.shake * 24 * (Math.random() - 0.5), 41);
  const drawList = [];
  for (let room = 0; room < 3; room++) {
    const x = room * W;
    if (x - cam > 1320 || x + W < cam) continue;
    ctx.drawImage(textures.ruin, x, 0, W, H);
    rect(x, 0, W, H, ['#03223818', '#9b191931', '#31499d44', '#ba57052f', '#39035f55'][g.r.floor]);
    if (!g.open[room]) rect(x, 0, W, H, '#080f1ac0');
    if (room > 0) {
      rect(x - 48, 258, 96, 144, '#1e3839');
      for (let n = 0; n < 6; n++) rect(x - 47, 259 + n * 24, 94, 22, '#365357');
      for (let d of [-1, 1]) {
        line({ x: x + d * 12, y: 320 }, { x: x + d * 24, y: 330 }, hot, 3);
        line({ x: x + d * 12, y: 340 }, { x: x + d * 24, y: 330 }, hot, 3);
      }
    }
  }
  for (const o of g.posts) drawList.push([o, () => sprite(5, o.x, o.y, 80)]);
  for (const o of g.boxes)
    if (!o.found) {
      circle(o, 37 + 3 * Math.sin(g.t * 4), hot);
      relic(5, o.x - 21, o.y - 21, 42);
      text('补给', o.x, o.y - 42, 15, '#ffe297', 'center');
    }
  for (const z of g.areas) {
    const c = z.kind === 'trap' ? '#d75aff' : z.kind === 'safe' ? '#6affc5' : '#ff904f';
    circle(z, z.r, c + '30', true);
    circle(z, z.r, c + 'ca');
    if (z.kind === 'trap') text('×', z.x, z.y + 6, 24, '#f5c6ff', 'center');
  }
  for (const z of g.zones) {
    circle(z, z.r, '#fa363555', true);
    circle(z, z.r, '#ff9673');
    circle(z, z.r * (1 - z.time / z.d), '#ffc485', false, 3);
  }
  for (const e of g.mobs) {
    if (e.x < cam - 130 || e.x > cam + 1450) continue;
    drawList.push([
      e,
      () => {
        const size = [49, 56, 61, 85, 135][e.kind],
          y = e.y + Math.sin(g.t * 7 + e.x * 0.04) * 2;
        circle(e, e.radius, '#05151d88', true);
        ctx.save();
        ctx.translate(e.x, y);
        if (Math.cos(e.face) < 0) ctx.scale(-1, 1);
        if (e.flash > 0) ctx.globalAlpha = 0.65;
        sprite(e.kind, 0, 0, size);
        ctx.restore();
        if (e.kind === 3) text('◆', e.x, y - size * 0.87 - 10, 16, hot, 'center');
        if (e.hp < e.max || e.kind >= 3)
          meter(
            e.x - size * 0.32,
            y - size * 0.87,
            size * 0.64,
            4,
            e.hp / e.max,
            e.mute > 0 ? '#aab3bb' : '#ff705c',
          );
      },
    ]);
  }
  for (const l of g.decoys) {
    ctx.globalAlpha = 0.64;
    unit(2, l.x, l.y, 76);
    ctx.globalAlpha = 1;
    circle(l, 32, mint);
    meter(l.x - 22, l.y + 20, 44, 4, l.hp / 3000, mint);
  }
  drawList.push([
    p,
    () => {
      circle(p, 26, '#03101fc0', true);
      circle(p, 26, g.inv > 0 ? '#ffb95a' : '#c9fff3');
      if (h.shield || h.guard || h.autoEvade) circle({ x: p.x, y: p.y - 18 }, 43, '#84f3ff', false, 2);
      const y = p.y - (g.moving ? Math.abs(Math.sin(g.t * 14)) * 5 : Math.sin(g.t * 4) * 1.5);
      unit(h.id, p.x, y, 88, Math.cos(g.dir) < 0);
      meter(p.x - 28, p.y + 26, 56, 5, h.hp / actors[h.id].max, mint);
      meter(p.x - 28, p.y + 32, 56, 3, h.sp / cost(h), hot);
    },
  ]);
  drawList.sort(([a], [b]) => a.y - b.y).forEach(([, draw]) => draw());
  for (const b of g.bolts) {
    circle(b, 11, '#e94762b8', true);
    circle(b, 6, '#ffebac', true);
  }
  for (const d of g.drones) {
    circle(d, 9, '#42acff', true);
    circle(d, 12, '#adf4ff');
    circle(d, 5, 'white', true);
  }
  for (const w of g.waves) {
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(w.dir);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = ['#ff5044ac', '#ffd684', '#fff8e6'][i];
      ctx.lineWidth = [19, 10, 4][i];
      ctx.beginPath();
      ctx.arc(-60, 0, 90, -1.1, 1.1);
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const f of g.fx) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (f.life / f.d) * 1.6);
    if (f.to) {
      line(f, f.to, f.c, f.width);
      line(f, f.to, '#fff', 1);
    } else if (f.helper !== undefined) {
      ctx.globalAlpha *= 0.6;
      unit([0, 2, 1, 0, 2, 1][f.helper], f.x - 42, f.y - 18, 70);
    } else if (f.text) {
      const y = f.y - 26 - (1 - f.life / f.d) * 45;
      text(f.text, f.x + 1, y + 1, 17, '#0d121a', 'center');
      text(f.text, f.x, y, 17, f.c, 'center');
    } else if (f.dir !== undefined) {
      const a = f.dir - (g.lit(25) ? Math.PI / 2 : 1.06),
        b = f.dir + (g.lit(25) ? Math.PI / 2 : 1.06);
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.arc(f.x, f.y, f.r, a, b);
      ctx.closePath();
      ctx.fillStyle = f.c + '50';
      ctx.fill();
      for (let k of [1, 0.88]) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * k, a, b);
        ctx.lineWidth = k === 1 ? 7 : 2;
        ctx.strokeStyle = k === 1 ? '#fff4dd' : f.c;
        ctx.stroke();
      }
    } else circle(f, f.r * (1 - (0.72 * f.life) / f.d), f.c, false, 3);
    ctx.restore();
  }
  ctx.restore();
  hud(g);
}
function hud(g) {
  const h = g.hero,
    s = info(h),
    a = actors[h.id],
    boss = g.mobs.find((e) => e.kind === 4);
  rect(0, 0, 1320, 52, black);
  text('0' + (g.r.floor + 1) + '   /   ' + floors[g.r.floor], 26, 33, 19);
  text(nodes[g.type][0], 230, 32, 16, hot);
  const seconds = Math.ceil(g.length - g.t);
  text(
    String(Math.floor(seconds / 60)).padStart(2, '0') + ' : ' + String(seconds % 60).padStart(2, '0'),
    660,
    37,
    30,
    '#fff',
    'center',
  );
  text('歼灭  ' + g.kills + (g.type === 'hunt' ? '   /   精英 ' + g.elites + ' · 3' : ''), 924, 32, 17);
  text('ESC   暂停', 1290, 32, 16, '#d2dbea', 'right');
  g.team.forEach((x, i) => {
    const y = 74 + i * 80,
      alert = x !== h && x.hp && g.warning(x.id),
      c = alert ? hot : x === h ? '#fff' : '#95a0b0';
    ctx.save();
    if (!x.hp) ctx.globalAlpha = 0.42;
    rect(18, y, 198, 72, black);
    rect(18, y, 4, 72, c);
    const f = textures['face' + x.id],
      w = f.naturalWidth;
    if (w) ctx.drawImage(f, 0, w * 0.13, w, w, 22, y, 72, 72);
    rect(22, y, 18, 20, c);
    text(i + 1, 26, y + 16, 15, black);
    text(shortName(x), 103, y + 23, 16, c);
    meter(103, y + 34, 102, 6, x.hp / actors[x.id].max, mint);
    meter(103, y + 43, 102, 4, x.sp / cost(x), hot);
    text(
      !x.hp
        ? '倒下'
        : x.rescue
          ? '救援 ' + Math.ceil(x.rescue) + 's'
          : x.id === 2 && x.skill === 1
            ? '屏障 × ' + x.charge
            : Math.ceil(x.hp) + ' HP',
      103,
      y + 63,
      12,
      c,
    );
    if (alert) text('◀ 支援', 224, y + 40, 19, hot);
    ctx.restore();
  });
  for (let i = 0; i < 3; i++) {
    rect(1156 + i * 43, 68, 39, 24, g.open[i] ? '#80979d' : black);
    if (!g.boxes.some((b) => !b.found && Math.floor(b.x / W) === i)) continue;
    text('◇', 1175 + i * 43, 86, 17, hot, 'center');
  }
  circle({ x: 1156 + (g.p.x / W) * 43, y: 68 + (24 * g.p.y) / H }, 4, 'white', true);
  if (boss) {
    rect(436, 57, 448, 52, black);
    text(bosses[g.r.floor], 660, 80, 16, 'white', 'center');
    meter(453, 90, 414, 8, boss.hp / boss.max, '#ec674d');
  }
  if (g.tipTime > 0) {
    rect(442, 573, 436, 40, black);
    text(g.tip, 660, 600, 16, '#ffd89a', 'center');
  }
  rect(0, 664, 1320, 78, black);
  text('藏品活化', 24, 693, 16);
  meter(25, 707, 105, 6, g.power / 100, hot);
  const size = g.r.items.length <= 16 ? 32 : g.r.items.length <= 32 ? 31 : 21;
  const cols = Math.floor(512 / size);
  const start = 703 - (Math.ceil(g.r.items.length / cols) * size) / 2;
  g.r.items.forEach((i, j) => {
    const x = 151 + (j % cols) * size,
      y = start + Math.floor(j / cols) * size;
    rect(x, y, size - 2, size - 2, g.lit(i) ? '#514537' : '#28373d');
    relic(i, x, y, size - 2);
    if (g.lit(i)) rect(x, y + size - 3, size - 2, 2, hot);
  });
  text('[Shift]  ' + (g.dashCD ? g.dashCD.toFixed(1) + ' s' : '闪避'), 680, 702);
  text('[Space]  ' + (g.cd ? g.cd.toFixed(1) + ' s' : '切换'), 830, 702);
  if (h.id === 2 && h.elite) text('F  幻灯 × ' + h.lures, 840, 724, 13, mint);
  rect(1005, 675, 292, 55, h.active ? '#23524b' : h.sp >= cost(h) ? '#a65815' : '#293541');
  text((s.mode === '手动' ? '[ E ]' : '自动') + '   ' + s.name, 1018, 700, 17);
  text(
    h.active
      ? h.active === Infinity
        ? '常驻'
        : Math.ceil(h.active) + ' s'
      : Math.floor(h.sp) + ' / ' + cost(h),
    1280,
    700,
    16,
    '#fff',
    'right',
  );
  meter(1019, 713, 262, 6, h.active ? 1 : h.sp / cost(h), hot);
  if (g.pending) {
    rect(0, 0, 1320, 742, '#38051070');
    rect(434, 255, 452, 94, black);
    text('致命救援　按 ' + (g.team.indexOf(g.live(2)) + 1) + ' 切入医疗', 660, 306, 25, '#fff', 'center');
    meter(455, 324, 410, 5, g.pending.left / 0.45, hot);
  }
}
