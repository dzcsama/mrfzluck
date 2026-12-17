const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const code = ['content', 'battle']
  .map((f) => fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'))
  .join('\n');
function init(id = 0, skill = 0, team = false, items = []) {
  let seed = 1729;
  const ctx = vm.createContext({ random: () => (seed = (seed * 16807) % 2147483647) / 2147483647 });
  const lib = vm.runInContext(
    'Math.random=random;' + code + '\n;({Battle,campaign,slots,member,cost,fused})',
    ctx,
  );
  const r = lib.campaign(id, 0);
  if (team) r.crew = [0, 1, 2].map(lib.member);
  r.items = items;
  const h = r.crew[team ? id : 0];
  h.elite = true;
  h.skill = skill;
  h.master[skill] = 3;
  const b = new lib.Battle(r, 'fight', team ? id : 0);
  b.inv = 0;
  b.next = 1000;
  return { b, r, ...lib };
}
function advance(b, seconds) {
  for (let i = 0; i < seconds * 60; i++) b.tick(1 / 60);
}
function target(b) {
  b.spawn(3);
  let t = b.mobs.at(-1);
  Object.assign(t, { x: b.p.x + 52, y: b.p.y, hp: 1e6, speed: 0, cd: 100 });
  return t;
}
test('指挥等级 2 / 7 与第三枚指针', () => {
  const { slots, r } = init();
  assert.equal(slots(r), 1);
  r.level = 2;
  assert.equal(slots(r), 2);
  r.items = [5];
  assert.equal(slots(r), 3);
  r.level = 7;
  assert.equal(slots(r), 3);
});
test('医疗致命支援必须手动，独立冷却无法被怀表缩减', () => {
  const { b } = init(0, 0, true, [0, 14]);
  b.boost.add(0);
  b.hero.hp = 30;
  b.hurt(400);
  assert.ok(b.pending);
  b.switchTo(1);
  assert.equal(b.index, 0);
  b.switchTo(2);
  assert.equal(b.hero.rescue, 60);
  assert.equal(b.team[0].hp, 830);
  advance(b, 1.5);
  assert.ok(Math.abs(b.hero.rescue - 58.5) < 0.001);
  b.switchTo(0);
  b.hurt(10000);
  assert.equal(b.team[0].hp, 0);
  assert.ok(!b.pending);
});
test('支援超时不自动救援，切换存活者，地形不触发', () => {
  const { b } = init(0, 0, true);
  b.hurt(10000);
  advance(b, 0.52);
  assert.equal(b.hero.id, 1);
  assert.equal(b.team[0].hp, 0);
  b.inv = 0;
  b.hurt(10000, true, false, true);
  assert.equal(b.hero.id, 2);
  assert.equal(b.pending, null);
});
test('支援反击与消弹', () => {
  let { b } = init(1, 0, true);
  let e = target(b);
  b.windup(b.p, 45, 0.2, 900);
  b.switchTo(0);
  assert.ok(e.hp < 1e6);
  assert.ok(b.weak > 0);
  b.shoot(b.p, 0);
  b.switchTo(1);
  assert.equal(b.bolts.length, 0);
});
test('退场后永续双梭总伤害下降，未专三只留一枚', () => {
  const { b } = init(1, 1, true);
  const e = target(b),
    h = b.hero;
  h.active = Infinity;
  h.cd = 99;
  b.dronesTick(0.01, h);
  const front = 1e6 - e.hp;
  b.drones = [];
  b.index = 0;
  e.hp = 1e6;
  b.dronesTick(0.01, h);
  assert.equal(b.drones.length, 2);
  assert.ok(Math.abs((1e6 - e.hp) / front - 0.45) < 0.001);
  h.mp = 2;
  b.dronesTick(0.01, h);
  assert.equal(b.drones.length, 1);
});
test('活化仅限本场、全队共用、常驻藏品不会入池，专属共鸣成对生效', () => {
  const { b, r, Battle, fused } = init(0, 0, true, [1, 4, 5, 11]);
  b.energize(220);
  b.switchTo(1);
  assert.ok(b.boost.size > 0);
  assert.ok(!b.lit(4) && !b.lit(5));
  assert.equal(fused(r.items).length, 1);
  assert.equal(new Battle(r, 'fight').boost.size, 0);
});
for (let id = 0; id < 3; id++)
  for (let s = 0; s < 3; s++)
    test('主战 ' + id + ' 技能 ' + (s + 1) + ' 的启动和结算', () => {
      const { b, cost } = init(id, s, true);
      const h = b.hero,
        e = target(b);
      h.sp = cost(h);
      if (id === 2) b.team[0].hp = 1000;
      if (id === 2 && s === 1) {
        b.tick(0.01);
        assert.equal(h.charge, 1);
        b.switchTo(0);
        const before = b.hero.hp;
        b.hurt(200, true);
        assert.ok(b.hero.shield > 0);
        assert.equal(b.hero.hp, before);
        return;
      }
      if ((!id && !s) || (id === 1 && s === 1)) b.tick(0.01);
      else b.cast();
      advance(b, 1.7);
      assert.ok(h.sp < cost(h));
      assert.ok(Number.isFinite(h.hp));
      if (id !== 2) assert.ok(e.hp < 1e6);
      if (id === 2 && !s) assert.ok(b.team[0].hp > 1000);
      if (id === 2 && s === 2) {
        assert.equal(b.decoys.length, 2);
        b.switchTo(0);
        advance(b, 1);
        assert.ok(b.hero.hp > 1000);
      }
      if (!id && s === 1) assert.ok(b.evade > 0);
      if (id === 1 && s === 1) assert.equal(h.active, Infinity);
    });
test('三间房的门洞、宝箱只触发一次', () => {
  const { b } = init();
  b.p = { x: 1080, y: 100 };
  b.place(b.p, { x: 1150, y: 100 });
  assert.ok(b.p.x < 1120);
  b.p.y = 330;
  b.place(b.p, { x: 1150, y: 330 });
  assert.ok(b.p.x > 1120);
  b.p = { ...b.boxes[0] };
  advance(b, 0.1);
  assert.equal(b.loot, 4);
});
test('胜负条件、超时和首领死亡', () => {
  const { Battle, r } = init();
  for (const key of ['fight', 'danger', 'hunt', 'boss']) {
    const b = new Battle(r, key);
    b.t = b.length;
    b.tick(0.01);
    assert.equal(b.finished, ['hunt', 'boss'].includes(key) ? 'loss' : 'win');
  }
  const boss = new Battle(r, 'boss');
  boss.hit(boss.mobs[0], 1e7);
  boss.tick(0.01);
  assert.equal(boss.finished, 'win');
});

test('一次涌入的活化能量可连续活化，无重复', () => {
  const { b } = init(0, 0, false, [2, 9, 1, 4, 5]);
  b.energize(280);
  assert.equal(b.boost.size, 2);
  assert.equal(b.power, 80);
  b.energize(25);
  assert.equal(b.boost.size, 3);
});
test('全队阵亡判败，不能切换回倒下的干员', () => {
  const { b } = init(1, 0, true);
  b.hurt(10000, true, false, true);
  const backup = b.index;
  b.switchTo(1);
  assert.equal(b.index, backup);
  b.inv = 0;
  b.hurt(10000, true, false, true);
  b.inv = 0;
  b.hurt(10000, true, false, true);
  assert.equal(b.finished, 'loss');
});
test('开局技能、幻灯与局外模组', () => {
  const { r, Battle } = init(2, 2, true);
  r.modules = [false, false, true];
  const b = new Battle(r, 'fight', 2);
  assert.equal(b.hero.lures, 3);
  b.deploy();
  b.deploy();
  b.deploy();
  b.deploy();
  assert.equal(b.hero.lures, 0);
  assert.equal(b.decoys.length, 3);
});
