const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = ['content', 'battle']
  .map((base) => fs.readFileSync(path.join(__dirname, '../src', base + '.js'), 'utf8'))
  .join('\n');
const {
  relics,
  permanent,
  fieldNotes,
  fused,
  choices,
  campaign,
  receiveRelic,
  redraw,
  expeditionBonus,
  member,
  Battle,
  relicGroup,
} = vm.runInNewContext(
  source +
    '\n;({relics,permanent,fieldNotes,fused,choices,campaign,receiveRelic,redraw,expeditionBonus,member,Battle,relicGroup})',
);
const ids = relics.map((_, i) => i);
function start(items) {
  const r = campaign(0, 0);
  r.items = items;
  r.crew = [0, 1, 2].map(member);
  return new Battle(r, 'fight');
}
function enemy(b, type, x) {
  b.spawn(type);
  const e = b.mobs.at(-1);
  Object.assign(e, { x: b.p.x + x, y: b.p.y, hp: 10000, max: 10000 });
  return e;
}
test('编目编号、插图、手记与十二组共鸣完整', () => {
  assert.equal(ids.length, 64);
  assert.equal(new Set(relics.map(([name]) => name)).size, 64);
  assert.equal(fieldNotes.length, 64);
  assert.equal(new Set(fieldNotes).size, 64);
  assert.equal(relics[15][0], '熔金树脂');
  for (const n of ['', '1', '2', '3'])
    assert.equal(
      fs.readFileSync(path.join(__dirname, '../art/relics' + n + '.webp')).toString('ascii', 8, 12),
      'WEBP',
    );
  assert.equal(fused(ids).length, 12);
  for (const [a, b] of fused(ids)) {
    assert.equal(fused([a]).length, 0);
    assert.equal(fused([a, b]).length, 1);
  }
});
test('53 件可活化，11 件常驻或一次性效果不进入活化池', () => {
  const b = start(ids);
  assert.equal(b.power, 55);
  assert.equal(b.pool.length, 53);
  b.energize(6000);
  assert.equal(b.boost.size, 53);
  for (const i of ids) assert.equal(b.lit(i), !permanent.has(i));
  assert.equal(start(ids).boost.size, 0);
});
test('风险物品不自动发放，满级不再掉落第三枚指针', () => {
  const r = campaign(0, 0);
  r.level = 7;
  assert.ok(!choices(r, 64).includes(5));
  r.items = ids.filter((i) => relicGroup(i) !== 5);
  assert.equal(choices(r, 1).length, 0);
  assert.equal(choices(r).length, 3);
});
test('一次性探索收益不会因重复收集或读档重发', () => {
  const r = campaign(0, 0);
  const old = [r.coins, r.hope, r.maxLife, r.life];
  for (const i of [49, 52, 54]) assert.ok(receiveRelic(r, i));
  const saved = JSON.parse(JSON.stringify(r));
  for (const i of [49, 52, 54]) assert.equal(receiveRelic(saved, i), false);
  assert.deepEqual(
    [saved.coins, saved.hope, saved.maxLife, saved.life],
    old.map((v, i) => v + [12, 4, 3, 3][i]),
  );
});
test('航图与钱袋叠加，交易折扣、恢复与保险独立结算', () => {
  const r = campaign(0, 0);
  r.items = [48];
  assert.equal(expeditionBonus(r).cash, 2);
  r.items.push(49, 51, 53, 62);
  assert.deepEqual({ ...expeditionBonus(r) }, { cash: 4, price: 4, heal: 26, insurance: 1 });
});
test('远望镜仅刷新本节点一次并排除持有与展示中的藏品', () => {
  const r = campaign(0, 0);
  r.items = [55];
  r.picks = [1, 2, 3];
  assert.equal(redraw(r), false);
  r.stage = 'shop';
  assert.ok(redraw(r));
  assert.equal(new Set([...r.picks, 1, 2, 3, 55]).size, 7);
  assert.equal(redraw(JSON.parse(JSON.stringify(r))), false);
});
test('贯甲缩短破阵矢间隔，活化后击穿同一直线', () => {
  const b = start([16, 23]);
  const near = enemy(b, 0, 60),
    far = enemy(b, 0, 180);
  b.t = 2;
  b.relicTick();
  assert.ok(near.hp < 10000);
  assert.equal(far.hp, 10000);
  b.boost.add(16);
  b.t = 4;
  b.relicTick();
  assert.ok(far.hp < 10000);
});
test('定点清除优先命中孤立的首领', () => {
  const b = start([19, 22]);
  const weak = enemy(b, 0, 30);
  enemy(b, 0, 35);
  const boss = enemy(b, 4, 400);
  b.t = 8;
  b.relicTick();
  assert.ok(boss.hp < 10000);
  assert.equal(weak.hp, 10000);
});
test('交接同时保护新上场队员、治疗离场者并缩短冷却', () => {
  const b = start([40, 41, 42]);
  b.hero.hp = 200;
  b.switchTo(1);
  assert.ok(b.team[0].hp > 200);
  assert.equal(b.hero.guard, 90);
  assert.equal(b.cd, 0.8);
  assert.equal(b.timers[40], 4);
  assert.equal(b.timers[41], 4);
});
test('丰收的活化治疗覆盖后备但不复苏阵亡队员', () => {
  const b = start([44, 45]);
  b.team[1].hp = 1;
  b.team[2].hp = 0;
  const mob = enemy(b, 0, 60);
  b.activate();
  assert.ok(b.team[1].hp > 1);
  assert.equal(b.team[2].hp, 0);
  assert.ok(mob.hp < 10000);
});
test('返生种仅触发一次且不替代致命救援', () => {
  const b = start([63]);
  b.hero.hp = 310;
  b.applyDamage(100);
  assert.ok(b.hero.hp > 210);
  b.hero.hp = 310;
  b.applyDamage(100);
  assert.equal(b.hero.hp, 210);
  const second = start([63]);
  second.applyDamage(99999);
  assert.equal(second.team[0].hp, 0);
});
