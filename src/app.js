'use strict';
const $ = (s) => document.querySelector(s);
const ui = $('#screen'),
  dialog = $('#dialog'),
  field = $('#field');
const signs = {
  logo: 'M2 20 12 2l10 18H2Zm4-3 6-10 6 10H6Zm6-10v15M3 11h18',
  back: 'M20 12H4m7-7-7 7 7 7',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  book: 'M4 3h16v18H4zM8 3v18m3-13h6m-6 4h5',
  badge: 'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10',
  sound: 'M3 9h4l5-5v16l-5-5H3zm13-2q5 5 0 10m3-13q8 8 0 16',
  mute: 'M3 9h4l5-5v16l-5-5H3zm13 0 6 6m0-6-6 6',
  expand: 'M3 10V3h7m4 0h7v7m0 4v7h-7m-4 0H3v-7',
  cross: 'M4 3l3 1 12 13-2 2L4 6zM4 21l6-6m4-6 6-6v4l-4 4M3 15l6 6m6 0 6-6m-3 3 3 3',
  target: 'M12 1v6m0 10v6M1 12h6m10 0h6M12 4a8 8 0 1 0 .1 0M12 11v2',
  danger: 'M2 20 12 3l10 17H2ZM12 9v5m0 2v2',
  tent: 'M2 20 14 2m8 18L10 2M1 20h22m-15 0 4-7 4 7',
  crown: 'M2 6l5 5 5-8 5 8 5-5-3 12H5ZM6 21h12',
  bag: 'M5 8h14l2 13H3ZM9 8V6a3 3 0 1 1 6 0v2',
  event: 'M8 8a4 4 0 1 1 6 3l-2 2v2m0 3v2',
  close: 'M5 5l14 14M5 19 19 5',
  more: 'M5 4l8 8-8 8m8-16 8 8-8 8',
};
const icon = (k) =>
  '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><path d="' +
  signs[k] +
  '"/></svg>';
const go = (act, label, cls = '', off = false, tip = '') =>
  '<button data-go="' +
  act +
  '" class="' +
  cls +
  '" ' +
  (off ? 'disabled' : '') +
  ' title="' +
  tip +
  '">' +
  label +
  '</button>';
const mainBtn = (act, t, off) => go(act, t + icon('arrow'), 'primary', off);
const face = (id) =>
  '<span class="face" style="--pic:url(art/face' + id + '.webp);--color:' + actors[id].color + '"></span>';

function relicStyle(i) {
  const sheet = Math.floor(i / 16) || '';
  return (
    '--tint:' +
    ['', '#284043', '#25473e', '#203f52', '#474133', '#512f37'][relicGroup(i)] +
    ';--atlas:url(art/relics' +
    sheet +
    '.webp);--xy:' +
    ((i % 4) * 100) / 3 +
    '% ' +
    ((Math.floor(i / 4) % 4) * 100) / 3 +
    '%'
  );
}
const art = (i, c = '') => '<span class="item ' + c + '" style="' + relicStyle(i) + '"></span>';
function relicButton(i, act, selected = false) {
  const title = relics[i][0] + ' · ' + relics[i][1];
  return (
    '<button aria-label="' +
    relics[i][0] +
    '" data-id="' +
    String(i + 1).padStart(3, '0') +
    '" class="item ' +
    (selected ? 'selected' : '') +
    '" style="' +
    relicStyle(i) +
    '" title="' +
    title +
    '" data-go="' +
    act +
    ':' +
    i +
    '"></button>'
  );
}
const join = (a) => a.join('');
const over = (t) => '<div class="eyebrow">' + t + '</div>';
const choose = (act, label, desc, picked, off) =>
  go(
    act,
    '<strong>' + label + '</strong><small>' + desc + '</small>',
    'choice ' + (picked ? 'selected' : ''),
    off,
  );
let r = null,
  game = null,
  paused = false,
  sel = 0,
  squad = 0,
  lane = 0,
  first = 0,
  view = '',
  frame = 0,
  clock = 0,
  waitToast,
  sound;
const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem('abyss01.' + k)) ?? d;
  } catch {
    return d;
  }
};
let meta = read('meta', { found: [], logs: [], audio: true, points: 0, mods: [false, false, false] });
function storeState(k, v) {
  try {
    localStorage.setItem('abyss01.' + k, JSON.stringify(v));
  } catch {
    toast('本地存储不可用，本次进度无法保存');
  }
}
function save() {
  storeState('run', r);
  storeState('meta', meta);
}
function toast(text) {
  clearTimeout(waitToast);
  $('#flash').textContent = text;
  waitToast = setTimeout(() => ($('#flash').textContent = ''), 1850);
}
function beep(hz = 470, d = 0.08) {
  if (!meta.audio || !window.AudioContext) return;
  sound ??= new AudioContext();
  const a = sound.createOscillator(),
    g = sound.createGain();
  a.frequency.value = hz;
  g.gain.setValueAtTime(0.045, sound.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, sound.currentTime + d);
  a.connect(g).connect(sound.destination);
  a.start();
  a.stop(sound.currentTime + d);
}
function pop(title, text, close = 'close') {
  dialog.hidden = false;
  dialog.innerHTML =
    '<section class="modal stack"><div class="between"><h2>' +
    title +
    '</h2>' +
    go(close, icon('close'), 'bare', false, '关闭') +
    '</div><div class="line"></div>' +
    text +
    '</section>';
}
function hide() {
  dialog.hidden = true;
  dialog.innerHTML = '';
}
function stats() {
  return (
    '<div class="row stats">' +
    join(
      [
        ['指挥等级', r.level],
        ['探索生命', r.life + '/' + r.maxLife],
        ['希望', r.hope],
        ['古币', r.coins],
        ['专精资料', r.manual],
      ].map(([l, n]) => '<span>' + l + '<b>' + n + '</b></span>'),
    ) +
    '</div>'
  );
}
function page(name, sub, back, body, cls = '', right = '') {
  view = name;
  ui.innerHTML =
    '<div class="page ' +
    cls +
    '"><header class="bar"><div class="row">' +
    go(back, icon('back'), 'bare', false, '返回') +
    '<h2>' +
    name +
    '</h2>' +
    over(sub) +
    '</div>' +
    (right || (r ? stats() : '')) +
    '</header>' +
    body +
    '</div>';
}
function home() {
  r = read('run', null);
  view = 'home';
  hide();
  const tool = (a, t) => go(a, icon(a === 'audio' ? (meta.audio ? 'sound' : 'mute') : a), '', false, t);
  ui.innerHTML =
    '<div class="home"><div class="brand row">' +
    icon('logo') +
    '<div><b>深潜行动</b><small>ABYSS / 01</small></div></div><div class="tools">' +
    tool('audio', meta.audio ? '关闭音效' : '开启音效') +
    tool('expand', '全屏') +
    '</div><section class="homeContent"><div class="series">第 01 期　/　黑流树海</div><h1>深渊幸存者</h1><div class="enTitle">ABYSSAL SURVIVORS</div><nav class="menu">' +
    go(
      r ? 'continue' : 'new',
      '<div>' +
        (r ? '继续探索' : '开始探索') +
        '<small>' +
        (r ? 'RESUME　 /　0' + (r.floor + 1) : 'START EXPEDITION') +
        '</small></div>' +
        icon('more'),
      'start light',
    ) +
    go('archive', icon('badge') + '树海物质编目') +
    go('help', icon('book') + '作战指南') +
    go('history', icon('target') + '探索记录') +
    go('modules', icon('bag') + '模组整备') +
    (r ? go('reset', '重新探索', 'reset') : '') +
    '</nav></section><div class="homefoot between"><div class="row">' +
    over('FIELD OPS　//　V.0.2.0') +
    '<span class="stripes"></span></div>' +
    over('BLACKFLOW　 /　SECTOR 01') +
    '</div>' +
    join(
      Array.from(
        { length: 25 },
        () =>
          '<i class="spark" style="bottom:' +
          Math.random() * 55 +
          '%;left:' +
          Math.random() * 80 +
          '%;animation-delay:-' +
          Math.random() * 8 +
          's"></i>',
      ),
    ) +
    '</div>';
}
function portrait(id, selected, act, desc, off) {
  const a = actors[id];
  return (
    '<button data-go="' +
    act +
    '" class="portrait ' +
    (selected ? 'selected' : '') +
    '" style="--pic:url(art/face' +
    id +
    '.webp)" ' +
    (off ? 'disabled' : '') +
    '><span class="tag">' +
    a.job +
    '　/　' +
    a.title +
    '</span><div class="caption"><em>★★★★★★</em><b>' +
    a.name +
    '</b><small>' +
    desc +
    '</small></div></button>'
  );
}
function setup() {
  page(
    '初始招募',
    'ENTRY SQUAD',
    'home',
    '<div class="between"><h3>选择首发干员</h3><p>医疗与辅助仅可在探索中招募</p></div><section class="pick"><div class="grid3">' +
      join(
        ['追斩 · 近身压制', '电梭 · 自主索敌', '救援 · 探索中招募'].map((t, i) =>
          portrait(i, sel === i, 'pick:' + i, t, i === 2),
        ),
      ) +
      '</div><div class="stack side">' +
      over('01 / OPERATIVE') +
      '<h2>' +
      actors[sel].name +
      '</h2><p>' +
      actors[sel].talent +
      '</p><div>' +
      over('02 / SQUAD') +
      '</div>' +
      join(squads.map(([n, t], i) => choose('squad:' + i, n, t, squad === i))) +
      '</div></section><section class="bottom between"><p>初始招募免费　/　附带林地预备员、医务实习生</p>' +
      mainBtn('begin', '确认出发') +
      '</section>',
    '',
    '<span>黑流树海　/　常规探索</span>',
  );
}
function collect(i) {
  if (!receiveRelic(r, i)) return;
  if (!meta.found.includes(i)) meta.found.push(i);
  const combo = fused(r.items).find((f) => f.slice(0, 2).includes(i));
  if (combo) toast('藏品共鸣 · ' + combo[2] + '　' + combo[3]);
}
function teamBtns(action) {
  return join(
    r.crew.map((h, i) =>
      go(
        action + ':' + i,
        face(h.id) +
          '<div>' +
          shortName(h) +
          '<br><small>' +
          (h.hp ? 'HP ' + Math.ceil(h.hp) + ' / ' + actors[h.id].max : '已倒下') +
          '</small></div>',
        'btn teamBtn ' + (action === 'focus' && sel === i ? 'selected' : ''),
      ),
    ),
  );
}
function mapScreen() {
  lane = Math.min(lane, r.road[r.col].length - 1);
  const x = (j) => 5 + j * 29.5,
    y = (j, i) => (j === 3 ? 50 : 22 + i * 53);
  let paths = '',
    buttons = '';
  r.road.forEach((a, j) =>
    a.forEach((key, i) => {
      const here = j === r.col,
        chosen = r.path[j] === i;
      if (j > 0)
        r.road[j - 1].forEach((_, n) => {
          const connected = r.path[j - 1] === n && (chosen || (here && lane === i));
          paths +=
            '<line x1="' +
            x(j - 1) +
            '%" y1="' +
            y(j - 1, n) +
            '%" x2="' +
            x(j) +
            '%" y2="' +
            y(j, i) +
            '%" stroke="' +
            (connected ? '#ffaa46' : '#c6ddf080') +
            '" stroke-width="2" stroke-dasharray="' +
            (connected ? 'none' : '6 5') +
            '"/>';
        });
      buttons +=
        '<button class="node ' +
        key +
        (here ? ' now' + (lane === i ? ' on' : '') : chosen ? ' past' : ' future') +
        '" style="left:' +
        x(j) +
        '%;top:' +
        y(j, i) +
        '%" data-go="lane:' +
        i +
        '" ' +
        (here ? '' : 'disabled') +
        '><i>' +
        icon(nodes[key][2]) +
        '</i><b>' +
        nodes[key][0] +
        '</b></button>';
    }),
  );
  const key = r.road[r.col][lane],
    n = nodes[key];
  page(
    floors[r.floor],
    'LAYER　0' + (r.floor + 1) + ' / 05',
    'home',
    '<div class="between"><div class="belt">' +
      go('bag', '藏品　' + r.items.length, 'bare') +
      '<div class="strip">' +
      join(r.items.map((i) => relicButton(i, 'inspect'))) +
      '</div>' +
      '</div>' +
      '<div class="row">' +
      go('retire', '结束探索', 'bare') +
      go('help', icon('book') + '　指南', 'bare') +
      '</div>' +
      '</div><section class="routes"><svg>' +
      paths +
      '</svg>' +
      buttons +
      '</section><div class="between panel"><div><h3>' +
      n[0] +
      '　<em>' +
      (key === 'boss' ? bosses[r.floor] : '') +
      '</em></h3><p>' +
      n[1] +
      '</p></div>' +
      mainBtn('enter', '进入节点') +
      '</div><section class="bottom between"><div class="row">' +
      teamBtns('crew') +
      '<small>主战 ' +
      r.crew.length +
      ' / ' +
      slots(r) +
      '</small></div><div class="row">' +
      go('recruit', '招募与晋升') +
      go('crew:0', '小队整备', 'light') +
      '</div></section>',
    'map',
  );
}
function recruit() {
  const list = actors.map((a, i) => {
    let t = r.crew.find((h) => h.id === i);
    return choose(
      'hire:' + i,
      a.name + (t ? ' · ' + (t.elite ? '已精二' : '晋升') : ' · 招募'),
      t ? '希望 3　第三技能 / 协战位 +1' : r.crew.length >= slots(r) ? '主战位不足' : '希望 6　' + a.job,
      false,
      t ? t.elite || r.hope < 3 : r.hope < 6 || r.crew.length >= slots(r),
    );
  });
  pop(
    '招募与晋升',
    '<div class="between">' +
      stats() +
      '</div><p>指挥等级 2、7 分别开放第二、第三主战位。第三枚指针可提前开放第三位。</p><div class="grid3">' +
      join(list) +
      '</div>' +
      over('SUPPORT　/　招募后在小队整备中绑定') +
      '<div class="grid3">' +
      join(
        helpers.map(([n, s, j, d], i) =>
          choose(
            'aux:' + i,
            '★' + s + '　' + n + ' · ' + j + '　' + (r.roster.includes(i) ? '已入队' : price(i) + ' 希望'),
            d,
            false,
            r.roster.includes(i) || r.hope < price(i),
          ),
        ),
      ) +
      '</div>',
  );
}
function crew() {
  const h = r.crew[sel],
    a = actors[h.id],
    s = info(h),
    mp = h.master[h.skill],
    taken = new Set(r.crew.flatMap((x) => x.helpers));
  const cap = h.elite ? 3 : 2;
  const preview = r.stage === 'prep';
  const opts = a.skills.map((x, i) =>
    choose(
      'skill:' + i,
      'S' + (i + 1) + ' ' + x.name,
      i === 2 && !h.elite ? '精英二解锁' : x.mode,
      h.skill === i,
      i === 2 && !h.elite,
    ),
  );
  page(
    preview ? nodes[r.node][0] : '小队整备',
    preview ? 'BEFORE OPERATION' : 'SQUAD',
    'map',
    '<div class="between"><div class="row">' +
      teamBtns('focus') +
      '</div>' +
      go('recruit', '招募与晋升') +
      '</div><div class="board">' +
      portrait(h.id, false, 'details', (h.elite ? '精英二' : '精英一') + ' · 查看天赋与支援') +
      '<div class="stack"><div class="tabs">' +
      join(opts) +
      '</div><div class="panel stack"><div class="between"><h3>' +
      s.name +
      '</h3><em>初始 ' +
      s.start +
      ' / 消耗 ' +
      cost(h) +
      (s.duration ? '　' + (isFinite(s.duration) ? s.duration + ' 秒' : '永久') : '　瞬发') +
      '</em></div><p>' +
      s.desc +
      '</p><p>' +
      a.assist +
      '</p></div><div class="stack">' +
      join(
        ['技力消耗减至 ' + s.up, s.two, s.three].map(
          (x, i) => '<small><em>' + (mp > i ? '◆' : '◇') + ' 专' + (i + 1) + '</em>　' + x + '</small>',
        ),
      ) +
      '</div>' +
      go(
        'master',
        !h.elite ? '精二开放专精' : mp === 3 ? '专精完成' : '专精所选技能　/　消耗 1 份资料',
        '',
        !h.elite || mp >= 3 || !r.manual,
      ) +
      '</div><div class="panel stack"><h3>绑定协战　' +
      h.helpers.length +
      ' / ' +
      cap +
      '</h3><p>点击绑定或卸下，悬停查看效果</p>' +
      join(
        r.roster
          .filter((i) => i !== 8)
          .map((i) =>
            go(
              'bind:' + i,
              '★' + helpers[i][1] + '　' + helpers[i][0] + (h.helpers.includes(i) ? '　✓' : ''),
              'choice ' + (h.helpers.includes(i) ? 'selected' : ''),
              !h.helpers.includes(i) && (taken.has(i) || h.helpers.length >= cap),
              helpers[i][3],
            ),
          ),
      ) +
      '<small>' +
      (['近卫', '医疗', '术师', '特种', '狙击', '先锋', '重装']
        .map((j) => (bond(r, j) ? j + ' +' + bond(r, j) * 100 + '%' : ''))
        .filter(Boolean)
        .join(' / ') || '同职业 2 人增伤 3%，4 人 6%') +
      '</small></div></div><section class="bottom between"><div><p>' +
      (preview
        ? nodes[r.node][1] + '　/　首发 ' + shortName(r.crew[first])
        : '每名主控独立选择一项技能。作战中不可更改。') +
      '</p></div><div class="row">' +
      (preview
        ? go('lead', '设为首发', '', !h.hp || first === sel) + mainBtn('fight', '开始作战')
        : mainBtn('map', '返回路线')) +
      '</div></section>',
  );
}
function guide() {
  pop(
    '作战指南',
    '<p>通过五层树海，击败盘根之王。每列选一条路线，战前整备，战后用希望招募或晋升。节点进度自动保存。</p>' +
      join(
        [
          ['W A S D', '移动　·　自动攻击，按住鼠标左键指定近卫朝向'],
          ['Shift / 右键', '沿移动方向闪避，临近命中时触发完美闪避'],
          ['E', '释放选中的手动技能　·　陈的一技能攻击回复，自动施放'],
          ['1 2 3', '切换对应槽位。临近重击切陈，弹道接近切弥弧，致命时切森灯'],
          ['Space / C', '顺序 / 逆序切人　·　普通切换冷却 1 秒'],
          ['F', '精二医疗部署幻灯，鼠标控制位置'],
          ['Esc / Tab', '暂停与藏品详情　·　离开战斗可从战前继续'],
        ].map(([k, t]) => '<div><kbd>' + k + '</kbd>　' + t + '</div>'),
      ) +
      '<p>红圈落下前离开，避开紫色陷阱。房间左右中段有门，探索侧厅可取补给。击杀与支援自动活化全队藏品，战后重置。</p>',
  );
}

let catalogFilter = 0;
function book(bag = false, selected, filter = catalogFilter) {
  catalogFilter = filter;
  const group = catalogGroups[filter];
  const source = bag ? r.items : relics.map((_, i) => i);
  const ids = source.filter((i) => {
    if (!filter) return true;
    if (group === '共鸣') return fusions.some(([a, b]) => i === a || i === b);
    if (group === '未发现') return !meta.found.includes(i);
    return relicGroup(i) === filter;
  });
  const i = ids.includes(selected) ? selected : ids[0];
  const detail =
    i === undefined
      ? '<p>此分类暂无藏品</p>'
      : '<div class="specimen" style="' +
        relicStyle(i) +
        '">' +
        art(i, 'big') +
        '</div>' +
        over(
          'NO. ' +
            String(i + 1).padStart(3, '0') +
            '　/　' +
            catalogGroups[relicGroup(i)] +
            '　/　' +
            (meta.found.includes(i) ? '已发现' : '未发现'),
        ) +
        '<h2>' +
        relics[i][0] +
        '</h2><p>' +
        relics[i][1] +
        '</p><em>' +
        (permanent.has(i) ? '类型' : '活化') +
        '　' +
        relics[i][2] +
        '</em>' +
        join(
          fusions
            .filter(([a, b]) => a === i || b === i)
            .map(([a, b, c, d]) => {
              const pair = a === i ? b : a;
              return (
                '<div class="combo"><strong>共鸣 · ' +
                c +
                (bag && source.includes(pair) ? '　✓ 生效' : '') +
                '</strong><p>与「' +
                relics[pair][0] +
                '」同时持有</p><p>' +
                d +
                '</p></div>'
              );
            }),
        ) +
        '<p class="field-note">' +
        fieldNotes[i] +
        '</p>';
  const columns =
    '<div class="catalog"><div class="items">' +
    join(ids.map((j) => relicButton(j, bag ? 'carried' : 'show', j === i))) +
    '</div><div class="detail stack">' +
    detail +
    '</div></div>';
  const scroll = selected !== undefined ? dialog.querySelector('.items')?.scrollTop : 0;
  pop(
    (bag ? '随行藏品' : '树海物质编目') +
      '　' +
      (bag ? source.length : meta.found.length + ' / ' + relics.length),
    '<div class="filters">' +
      join(
        catalogGroups.map((name, j) =>
          go((bag ? 'filterBag' : 'filter') + ':' + j, name, filter === j ? 'selected' : ''),
        ),
      ) +
      '</div>' +
      columns,
  );
  dialog.querySelector('.items').scrollTop = scroll || 0;
}
function modules() {
  pop(
    '模组整备　/　档案点 ' + meta.points,
    '<p>每次探索击败一名楼层首领获得 1 点。解锁后自动装备，从下一次新探索开始生效。</p><div class="grid3">' +
      join(
        ['完美闪避额外恢复 1 技力', '电梭首次接敌从第二档倍率起步', '幻灯储备上限 +1'].map((d, i) =>
          choose(
            'mod:' + i,
            actors[i].name + '　' + (meta.mods[i] ? '已装备' : '1 点'),
            d,
            false,
            meta.mods[i] || !meta.points,
          ),
        ),
      ) +
      '</div>',
  );
}
function advance() {
  lane = r.chosen;
  r.path.push(lane);
  r.col++;
  r.stage = 'map';
  lane = 0;
  if (r.col === 4) {
    if (r.floor === 4) {
      finish(r.flags >= 2 ? '返航 · 灯塔重明' : '返航 · 穿过黑流');
      return;
    }
    r.floor++;
    r.col = 0;
    r.path = [];
    r.road = route();
  }
  save();
  mapScreen();
}
function finish(title) {
  const log = {
    title,
    floor: r.floor + 1,
    kills: r.kills,
    items: r.items.length,
    names: r.crew.map(shortName).join('　/　'),
    date: new Date().toLocaleDateString(),
  };
  meta.logs.unshift(log);
  meta.logs.length = Math.min(20, meta.logs.length);
  r = null;
  save();
  page(
    '探索结算',
    'RECORD',
    'home',
    '<div class="sheet stack"><h1>' +
      title +
      '</h1><h2>' +
      log.names +
      '</h2><p>第 ' +
      log.floor +
      ' 层　/　歼灭 ' +
      log.kills +
      '　/　藏品 ' +
      log.items +
      '</p>' +
      mainBtn('home', '返回标题') +
      '</div>',
  );
}
function display() {
  save();
  hide();
  if (r.stage === 'map') return mapScreen();
  if (r.stage === 'prep') {
    first = r.crew.findIndex((h) => h.hp > 0);
    sel = first;
    crew();
    return;
  }
  const type = r.stage;
  let label = '',
    sub = '',
    body = '',
    end = '';
  if (type === 'prize' || type === 'shop') {
    const shop = type === 'shop';
    const shopPrice = expeditionBonus(r).price;
    label = shop ? '树海行商' : r.won ? '作战胜利' : '初始收藏品';
    sub = shop
      ? '每件藏品 ' + shopPrice + ' 古币。点击购买后仍可继续选购。'
      : (r.won ? r.summary + '　/　' : '') + '选择一件藏品带走';
    body = join(
      r.picks.map(
        (i) =>
          '<div class="tile stack' +
          (relicGroup(i) === 5 ? ' risky' : '') +
          '">' +
          over('NO. ' + String(i + 1).padStart(3, '0') + '　/　' + catalogGroups[relicGroup(i)]) +
          art(i, 'big') +
          '<h2>' +
          relics[i][0] +
          '</h2><p>' +
          relics[i][1] +
          '</p><small>' +
          (permanent.has(i) ? '类型' : '活化') +
          '　' +
          relics[i][2] +
          '</small>' +
          join(
            fusions
              .filter(([a, b]) => i === a || i === b)
              .map(
                ([a, b, c]) =>
                  '<em>' +
                  (r.items.includes(i === a ? b : a)
                    ? '可触发「' + c + '」'
                    : '共鸣搭档 · ' + relics[i === a ? b : a][0]) +
                  '</em>',
              ),
          ) +
          mainBtn('take:' + i, shop ? '购买　' + shopPrice + ' 古币' : '带走', shop && r.coins < shopPrice) +
          '</div>',
      ),
    );
    if (!body) body = '<p>' + (shop ? '货物已售罄' : '本次藏品已全部收集。') + '</p>';
    end = shop
      ? go('buy', '购买专精资料　5 古币', '', r.coins < 5) + mainBtn('next', '离开')
      : go('skip', '放弃藏品，古币 +3');
    if (r.items.includes(55) && !r.rerolled && r.picks.length) end += go('reroll', '远望镜 · 免费刷新');
  } else if (type === 'camp' || type === 'event') {
    const camp = type === 'camp';
    label = camp ? '安全屋 · 熄火车站' : '没有回信的灯塔';
    sub = camp
      ? '休息的时间只够进行一项整备。'
      : '黑流切断了灯塔的电源。值班员留下了一把铜钥匙，还有两块应急电池。';
    const acts = camp
      ? [
          ['医疗处置', '复苏全体，恢复所有主战生命'],
          ['补充物资', '探索生命 +3，希望 +2'],
          ['研习技能', '获得 2 份专精资料'],
        ]
      : [
          ['重启灯塔', '消耗 1 探索生命，留下信标并获得随机藏品'],
          ['拆下电池', '古币 +8，获得 1 份专精资料'],
          ['带走钥匙', '希望 +3'],
        ];
    body = join(acts.map(([a, b], i) => choose('event:' + i, a, b, false, !camp && !i && r.life <= 1)));
  } else {
    label = '撤离作战';
    sub = r.summary;
    end = mainBtn('retry', r.node === 'boss' ? '重整后再战' : '前往下一节点');
  }
  page(
    label,
    'EXPEDITION',
    'home',
    '<section class="sheet stack"><h3>' +
      sub +
      '</h3><div class="grid3">' +
      body +
      '</div><div class="row wrap">' +
      end +
      '</div></section>',
  );
}
function done() {
  const b = game,
    win = b.finished === 'win',
    boss = r.node === 'boss',
    bonus = expeditionBonus(r);
  game = null;
  field.hidden = true;
  ui.hidden = false;
  hide();
  for (let j = 0; j < r.crew.length; j++) {
    const old = r.crew[j],
      cur = b.team[j];
    old.rescue = cur.rescue;
    const max = actors[cur.id].max;
    old.hp = win ? (cur.hp ? Math.min(max, cur.hp + (max * bonus.heal) / 100) : 0) : max * 0.65;
  }
  r.kills += b.kills;
  if (!win) {
    const loss = (boss ? 4 : r.node === 'danger' ? 3 : 2) - bonus.insurance;
    r.life -= loss;
    if (r.life <= 0) return finish('探索中止 · 迷失树海');
    r.stage = 'lost';
    r.summary =
      '探索生命 −' +
      loss +
      '，全员休整至 65% 生命。' +
      (boss ? '必须战胜本层首领才能继续。' : '此次作战无奖励。');
  } else {
    const extra = r.node === 'danger' || boss;
    const cash = 5 + bonus.cash + b.loot + (extra ? 3 : 0);
    r.level++;
    r.won++;
    r.hope += 2;
    r.coins += cash;
    r.manual += Number(extra);
    if (boss) {
      meta.points++;
      for (const h of r.crew) if (!h.hp) h.hp = actors[h.id].max * 0.4;
    }
    r.summary =
      '歼灭 ' +
      b.kills +
      '　存活者恢复 ' +
      bonus.heal +
      '%　希望 +2　古币 +' +
      cash +
      (extra ? '　资料 +1' : '') +
      (boss ? '　档案点 +1' : '');
    if (extra || (r.items.includes(4) && Math.random() < 0.04 * r.seen.length)) {
      const item = choices(r, 1)[0];
      if (item !== undefined) {
        collect(item);
        r.summary += '　额外获得 ' + relics[item][0];
      }
    }
    r.stage = 'prize';
    r.rerolled = false;
    r.picks = choices(r);
  }
  display();
}
function fight() {
  if (!r.seen.includes(r.node)) r.seen.push(r.node);
  save();
  game = new Battle(r, r.node, first);
  paused = false;
  ui.hidden = true;
  field.hidden = false;
  clock = performance.now();
  frame = requestAnimationFrame(loop);
}
function pause() {
  cancelAnimationFrame(frame);
  paused = true;
  game.keys.clear();
  game.manual = false;
  pop(
    '作战暂停',
    '<p>WASD 移动　/　Shift 闪避　/　E 手动技能　/　数字键切换　/　F 幻灯</p>' +
      join(
        game.team.map(
          (h, i) =>
            '<p><kbd>' +
            (i + 1) +
            '</kbd>' +
            shortName(h) +
            '　' +
            info(h).name +
            '　' +
            actors[h.id].assist +
            '</p>',
        ),
      ) +
      '<div class="stack">' +
      join(
        r.items.map(
          (i) =>
            '<span>' +
            (game.lit(i) ? '<em>◆ 已活化　</em>' : '◇　') +
            relics[i][0] +
            '　' +
            relics[i][1] +
            (game.lit(i) ? '　' + relics[i][2] : '') +
            '</span>',
        ),
      ) +
      '</div><div class="row">' +
      mainBtn('resume', '继续战斗') +
      go('exit', '保存战前进度并返回标题') +
      '</div>',
    'resume',
  );
}
function loop(now) {
  if (!game || paused) return;
  let dt = Math.min(0.08, (now - clock) / 1000);
  clock = now;
  const hit = game.kills;
  while (dt > 0) {
    const step = Math.min(dt, 1 / 60);
    game.tick(step);
    dt -= step;
  }
  if (game.kills > hit) beep(154, 0.04);
  paint(game);
  if (game.finished) return done();
  frame = requestAnimationFrame(loop);
}
function click(act, i) {
  const h = r?.crew[sel];
  switch (act) {
    case 'home':
      home();
      break;
    case 'retire':
      pop('结束本次探索', '<p>结算当前记录。未完成的节点将会放弃。</p>' + mainBtn('retired', '确认结算'));
      break;
    case 'retired':
      hide();
      finish('探索中止 · 主动撤离');
      break;
    case 'reset':
      pop(
        '重新探索',
        '<p>新探索会覆盖当前进度，保留已发现的藏品和局外模组。</p>' + mainBtn('new', '选择新分队'),
      );
      break;
    case 'new':
      hide();
      r = null;
      sel = squad = lane = 0;
      setup();
      break;
    case 'pick':
      sel = i;
      setup();
      break;
    case 'squad':
      squad = i;
      setup();
      break;
    case 'begin':
      r = campaign(sel, squad);
      sel = first = 0;
      if (r.items.includes(15) && !meta.found.includes(15)) meta.found.push(15);
      r.modules = meta.mods.slice();
      r.crew[0].helpers = [6, 7];
      r.road = route();
      r.stage = 'prize';
      r.rerolled = false;
      r.picks = choices(r);
      display();
      break;
    case 'audio':
      meta.audio = !meta.audio;
      storeState('meta', meta);
      home();
      break;
    case 'expand':
      (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => toast('当前窗口无法进入全屏'));
      break;
    case 'modules':
      modules();
      break;
    case 'mod':
      meta.points--;
      meta.mods[i] = true;
      storeState('meta', meta);
      modules();
      break;
    case 'continue':
      lane = r.path[r.col] ?? r.chosen ?? 0;
      display();
      break;
    case 'history':
      pop(
        '探索记录',
        join(
          meta.logs.map(
            (l) =>
              '<div class="panel"><strong>' +
              l.title +
              '　' +
              l.date +
              '</strong><p>' +
              l.names +
              '　/　第 ' +
              l.floor +
              ' 层　歼灭 ' +
              l.kills +
              '　藏品 ' +
              l.items +
              '</p></div>',
          ),
        ) || '<p>还没有完成的探索。</p>',
      );
      break;
    case 'filter':
    case 'filterBag':
      book(act === 'filterBag', undefined, i);
      break;
    case 'archive':
      book(false, undefined, 0);
      break;
    case 'show':
      book(false, i);
      break;
    case 'inspect':
    case 'bag':
      book(true, i, 0);
      break;
    case 'carried':
      book(true, i);
      break;
    case 'help':
      guide();
      break;
    case 'close':
      hide();
      break;
    case 'crew':
      sel = i;
      crew();
      break;
    case 'focus':
      sel = i;
      crew();
      break;
    case 'lead':
      first = sel;
      crew();
      break;
    case 'details':
      pop(
        actors[h.id].name,
        '<p>攻击 ' +
          actors[h.id].atk +
          '　防御 ' +
          actors[h.id].armor +
          '　法抗 ' +
          actors[h.id].resist +
          '　移速 ' +
          actors[h.id].speed +
          '</p><p>' +
          actors[h.id].talent +
          '</p><p>' +
          actors[h.id].assist +
          '</p>' +
          join(h.helpers.map((j) => '<p>' + helpers[j][0] + '　' + helpers[j][3] + '</p>')),
      );
      break;
    case 'skill':
      h.skill = i;
      save();
      crew();
      break;
    case 'master':
      h.master[h.skill]++;
      r.manual--;
      save();
      crew();
      break;
    case 'bind':
      if (h.helpers.includes(i)) h.helpers = h.helpers.filter((j) => i !== j);
      else h.helpers.push(i);
      save();
      crew();
      break;
    case 'recruit':
      recruit();
      break;
    case 'hire':
    case 'aux': {
      if (act === 'hire') {
        const x = r.crew.find((m) => m.id === i);
        if (x) {
          x.elite = true;
          r.hope -= 3;
        } else {
          r.crew.push(member(i));
          r.hope -= 6;
        }
      } else {
        r.roster.push(i);
        r.hope -= price(i);
      }
      save();
      if (view === floors[r.floor]) mapScreen();
      else crew();
      recruit();
      break;
    }
    case 'lane':
      lane = i;
      mapScreen();
      break;
    case 'map':
      r.stage = 'map';
      display();
      break;
    case 'enter': {
      const k = (r.node = r.road[r.col][lane]);
      r.chosen = lane;
      if (!['hunt', 'fight', 'boss', 'danger'].includes(k) && !r.seen.includes(k)) r.seen.push(k);
      r.stage = ['camp', 'shop', 'event'].includes(k) ? k : 'prep';
      if (k === 'shop') {
        r.rerolled = false;
        r.picks = choices(r);
      }
      display();
      break;
    }
    case 'reroll':
      if (redraw(r)) display();
      else toast('剩余藏品不足以刷新');
      break;
    case 'take':
    case 'skip':
      const shopPrice = expeditionBonus(r).price;
      if (act === 'take') collect(i);
      else r.coins += 3;
      if (r.stage === 'shop') {
        r.coins -= shopPrice;
        r.picks = r.picks.filter((j) => j !== i);
        display();
      } else if (!r.node) {
        r.stage = 'map';
        display();
      } else advance();
      break;
    case 'buy':
      r.coins -= 5;
      r.manual++;
      display();
      break;
    case 'event':
      if (r.stage === 'camp') {
        if (i === 0) for (let x of r.crew) x.hp = actors[x.id].max;
        if (i === 1) {
          r.life = Math.min(r.maxLife, r.life + 3);
          r.hope += 2;
        }
        if (i === 2) r.manual += 2;
      } else if (!i) {
        r.life--;
        r.flags++;
        let n = choices(r, 1)[0];
        collect(n);
        if (n !== undefined) toast('获得 ' + relics[n][0]);
      } else if (i === 1) {
        r.coins += 8;
        r.manual++;
      } else r.hope += 3;
      advance();
      break;
    case 'next':
      advance();
      break;
    case 'retry':
      if (r.node === 'boss') {
        r.stage = 'prep';
        display();
      } else advance();
      break;
    case 'fight':
      fight();
      break;
    case 'resume':
      hide();
      paused = false;
      clock = performance.now();
      frame = requestAnimationFrame(loop);
      break;
    case 'exit':
      game = null;
      field.hidden = true;
      ui.hidden = false;
      home();
      break;
  }
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-go]');
  if (!b || b.disabled || (!dialog.hidden && !dialog.contains(b))) return;
  const [a, n] = b.dataset.go.split(':');
  beep();
  click(a, n === undefined ? undefined : Number(n));
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.code;
  if (game) {
    e.preventDefault();
    if (['Escape', 'Tab'].includes(k)) {
      if (paused) click('resume');
      else pause();
      return;
    }
    if (paused) return;
    game.keys.add(k);
    if (k === 'KeyE' && info(game.hero).mode === '手动') game.cast();
    if (k === 'KeyF') game.deploy();
    if (k.startsWith('Shift')) game.dodge();
    if (/^Digit[123]$/.test(k)) game.switchTo(Number(k[5]) - 1);
    if (k === 'Space' || k === 'KeyC') {
      const n = game.team.length;
      for (let i = 1; i < n; i++) {
        const j = (game.index + (k === 'KeyC' ? -i : i) + n) % n;
        if (game.team[j].hp) {
          game.switchTo(j);
          break;
        }
      }
    }
  } else if (k === 'Escape') {
    if (!dialog.hidden) hide();
    else if (view !== 'home') document.querySelector('.bar button')?.click();
  }
});
window.addEventListener('keyup', (e) => game?.keys.delete(e.code));
window.addEventListener('blur', () => {
  if (game && !paused) pause();
});
field.addEventListener('mousemove', (e) => {
  if (!game || paused) return;
  const scale = Math.min(innerWidth / 1320, innerHeight / 742);
  game.aim = {
    x: (e.clientX - innerWidth / 2) / scale + 660 + camera(game),
    y: (e.clientY - innerHeight / 2) / scale + 330,
  };
});
field.oncontextmenu = (e) => e.preventDefault();
field.onmousedown = (e) => {
  if (!game || paused) return;
  if (e.button === 2) game.dodge();
  else game.manual = true;
};
window.addEventListener('mouseup', () => {
  if (game) game.manual = false;
});
home();
