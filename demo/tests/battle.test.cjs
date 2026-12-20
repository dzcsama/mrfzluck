const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const code = require("node:fs").readFileSync(__dirname + "/../game.js", "utf8");
function check(name, src) {
  test(name, () =>
    vm.runInNewContext(
      code + "\nsound=()=>{};audio={resume(){}};start();" + src,
      {
        assert,
        document: {
          querySelector() {
            return {
              getContext() {
                return { scale() {} };
              },
            };
          },
        },
        performance,
        requestAnimationFrame() {},
        Image: class {
          decode() {}
        },
        onkeydown: null,
        onkeyup: null,
        onblur: null,
        onpointermove: null,
        onpointerup: null,
        oncontextmenu: null,
      },
    ),
  );
}
check(
  "dodge and perfect timing",
  `
 input('Space');hurt(12);assert.equal(p.hp,100);assert.equal(p.sp,70);hurt(12);assert.equal(p.sp,70)`,
);
check(
  "flow kills ordinary enemies and preserves boss",
  `
 mobs=[];spawn(0);spawn(4);clock=10.1
 for(let e of mobs)Object.assign(e,{x:1069,y:675,enter:0})
 update(.016);assert.equal(kills,1);assert.equal(boss.hp,life[4])`,
);
check(
  "天喟收招后强化，强化中禁止重开",
  `
 mobs=[];p.sp=100;input('KeyE');for(let i=0;i<68;i++)update(1/60)
 assert.equal(p.pulses,1);assert.ok(p.boost>5);p.sp=100;input('KeyE');assert.equal(p.cast,0)`,
);
check(
  "boss appears, victory, restart, defeat",
  `
 clock=42;update(.016);assert.ok(boss);boss.enter=0;hit(boss,2000,0)
 for(let i=0;i<70;i++)update(1/60);assert.equal(mode,'end');assert.ok(win)
 input('Enter');assert.equal(clock,0);assert.equal(boss,null);hurt(100);assert.equal(mode,'end');assert.ok(!win)`,
);
check(
  "pause and resume clear movement",
  `
 input('KeyW');input('Escape');assert.equal(mode,'pause');assert.equal(K.size,0);input('Escape');assert.equal(mode,'play')`,
);
check(
  "basic attacks connect on their own contact frames",
  `
for(let i=0;i<3;i++){
 start();mobs=[];spawn(3);let e=mobs[0];Object.assign(e,{enter:0,x:p.x+80,y:p.y})
 combo=i;attack(0);attack(cuts[i].contact-.002)
 assert.equal(e.hp,life[3]);attack(.004)
 assert.equal(e.hp,life[3]-cuts[i].damage);assert.equal(freeze,cuts[i].stop)
 attack(.01);assert.equal(e.hp,life[3]-cuts[i].damage)
}`,
);
check(
  "rush transfers on defeat and combines damage numbers",
  `
mobs=[];spawn(0);spawn(3);const [a,b]=mobs
Object.assign(a,{enter:0,x:p.x+55,y:p.y,hp:1})
Object.assign(b,{enter:0,x:p.x+111,y:p.y})
input('KeyQ');for(let i=0;i<79;i++)attack(.016)
assert.equal(p.strikes,11);assert.equal(kills,1)
assert.equal(b.hp,life[3]-9*12-36)
assert.deepEqual(fx.filter(f=>f.owner===b).map(f=>f.str),[144])
input('KeyQ');assert.equal(p.rush,0)`,
);
check(
  "龙剑气锁定后独立追击，角色转身不改变锁定",
  `
mobs=[];spawn(3);let e=mobs[0];Object.assign(e,{enter:0,x:p.x,y:p.y-454})
p.sp=100;input('KeyE');attack(.47);assert.equal(e.hp,life[3]);const d=dragons[0];const x0=d.x;p.x+=180
input('KeyD');for(let i=0;i<100;i++)attack(.016)
assert.ok(Math.abs(p.aim)<.01);assert.ok(Math.abs(d.x-x0)<.001);assert.equal(e.hp,life[3]-108);attack(.08);assert.equal(e.hp,life[3]-108)`,
);
check(
  "dodge cancels a windup and a perfect dodge counters once",
  `
mobs=[];spawn(3);let e=mobs[0];Object.assign(e,{x:p.x+50,y:p.y,enter:0})
attack(0);assert.ok(p.pending);input('Space');assert.ok(!p.pending)
hurt(7);p.dash=0;attack(.01);attack(.01);assert.equal(e.hp,life[3]-72)`,
);
check(
  "dash distance stays constant at different frame rates",
  `
for(let hz of [30,60,144]){
 start();mobs=[];input("KeyW");input("Space")
 const y=p.y
 while(p.dash>0)update(1/hz)
 assert.ok(Math.abs(y-p.y-197.2)<.001)
}`,
);
check(
  "one early dodge is buffered but pause discards it",
  `
p.cd=.12;input('Space');for(let i=0;i<9;i++)update(.016)
assert.ok(p.dash>0);assert.equal(p.buffer,null)
start();p.cd=.12;input('Space');input('Escape');input('Escape')
for(let i=0;i<9;i++)update(.016);assert.equal(p.dash,0)
`,
);
check(
  "attack follows movement before contact, mouse overrides tracking",
  `
mobs=[];spawn(1);const t=mobs[0]
Object.assign(t,{x:p.x+100,y:p.y,enter:0});attack(0)
t.y+=40;attack(.05);assert.ok(p.a>0&&p.a<=.201)
mouse={x:p.x-cam.x-100,y:p.y-cam.y-36}
attack(.05);assert.equal(p.a,Math.PI);assert.equal(p.track,null)
`,
);
check(
  "root telegraph locks onto the ground and permits evasion",
  `
mobs=[];spawn(4);boss.hp=life[4]/2
bossPattern(boss,.01);clock+=.5;bossPattern(boss,.01)
assert.equal(boss.roots.length,3)
const center=boss.roots[1];p.y-=260;assert.equal(center.y,670)
bossPattern(boss,1.1);assert.equal(p.hp,100);assert.equal(boss.roots,null)
clock+=6;bossPattern(boss,.01);bossPattern(boss,1.1);assert.equal(p.hp,85)
`,
);
check(
  "trails leave fading particles without adding hits",
  `
mobs=[];spawnAt=100;spawn(3);const victim=mobs[0]
Object.assign(victim,{enter:0,x:p.x+120,y:p.y,cd:30})
p.cut=0;slash(0,164,41,1.36,red)
assert.equal(victim.hp,life[3]-41)
assert.equal(p.streak,1)
assert.equal(fx.filter(f=>f.kind==="embers").length,1)
mobs=[];for(let i=0;i<26;i++)update(1/60)
assert.ok(!fx.some(f=>f.kind==="slash"))
assert.ok(fx.some(f=>f.kind==="embers"))
for(let i=0;i<40;i++)update(1/60)
assert.equal(fx.length,0)
assert.equal(p.streak,1)
`,
);
check(
  "sword trail, rush, wave and embers draw finite coordinates at every phase",
  `
let stamps=0
function finite(...args){for(const n of args)if(typeof n==='number'&&!Number.isFinite(n))throw Error('invalid coordinate')}
Object.assign(c,{save(){},restore(){},translate:finite,rotate:finite,transform:finite,scale:finite,beginPath(){},fill(){},lineTo:finite,globalAlpha:1})
glow=(...args)=>{finite(...args);stamps++}
crest=finite
const sample=Math.random
Math.random=()=>{throw Error('rendering must not roll battle randomness')}
for(const kind of ['slash','wave','trace']){
 const f={kind,x:200,y:250,a:1.4,r:355,tilt:.22,span:3.1,length:112,col:gold,reverse:true,last:true,max:.8}
 for(let k=0;k<=20;k++){
  f.life=f.max*(1-k/20)
  effectDraw(f);effectDraw({...f,kind:'embers',source:kind})
 }
}
Math.random=sample
assert.ok(stamps>100)
`,
);
check(
  "连斩从上一刀的收势接续，水平挥剑不穿地",
  `
for (let k=0;k<3;k++){
 const {duration,contact}=cuts[k];
 if(k<2){
 const end=poseAt(k,duration-contact),begin=poseAt(k+1,-cuts[k+1].contact);
 end.slice(1).forEach((v,j)=>assert.ok(Math.abs(v-begin[j+1])<.001))
 }
 for(let i=0;i<=120;i++){
 const q=armPose(k,duration*i/120-contact,Math.PI);
 assert.ok(Number.isFinite(q.tipX)&&q.tipY<=0)
 }
}`,
);
check(
  "击退分帧完成，上挑只挑起轻型敌人，首领后仰更小",
  `
mobs=[];spawn(0);spawn(4);p.cut=1;
for (const e of mobs){
 Object.assign(e,{enter:0,x:1200,y:660});
 hit(e,41,0,17);
 assert.equal(e.x,1200);
 resolveImpulse(e,.016);
 assert.ok(e.x>1200&&e.x<1200+17/(e.k+1));
 e.hit=e.hitSpan*.6;
}
const light=reaction(mobs[0]), bossHit=reaction(mobs[1]);
assert.ok(light.lift>0&&bossHit.lift===0&&light.lean>bossHit.lean);
for(const e of mobs){
 e.hit=0;resolveImpulse(e,.016);resolveImpulse(e,.016);
 assert.ok(Math.abs(e.x-1200-17/(e.k+1))<.001);
 assert.equal(reaction(e).lean,0)
}`,
);
check(
  "重斩分别向两侧击退扇区内目标",
  `
mobs=[];spawn(3);spawn(3);p.cut=2;
mobs.forEach((e,i)=>Object.assign(e,{enter:0,x:p.x+90,y:p.y+(i?32:-32)}));
slash(0,160,80,1,gold);
assert.ok(mobs[0].knockY<0&&mobs[1].knockY>0);
`,
);
check(
  "night adds one delayed cut after dodge",
  `
mobs=[];spawn(3);let e=mobs[0];Object.assign(e,{enter:0,x:p.x+60,y:p.y})
input("Space");slash(0,155,40,1,ice);assert.equal(e.hp,128)
attack(.05);assert.equal(e.hp,128);attack(.05);assert.equal(e.hp,106)
attack(.05);assert.equal(e.hp,106)`,
);
check(
  "single skill selection and reset",
  `
mode="title";input("Digit2");input("Enter");p.sp=100;input("KeyE");assert.equal(p.cast,0)
input("Space");assert.equal(p.night,0);assert.ok(p.dash)
mode="title";input("Digit3");input("Enter");mobs=[];spawn(3)
Object.assign(mobs[0],{enter:0,x:p.x+55,y:p.y});input("KeyQ");assert.equal(p.rush,0)
p.sp=100;input("KeyE");assert.ok(p.cast)`,
);
check(
  "ten hits on a single boss",
  `
mobs=[];spawn(4);Object.assign(boss,{enter:0,x:p.x+100,y:p.y})
input("KeyQ");for(let j=0;j<73;j++)attack(.016)
assert.equal(p.strikes,10);assert.equal(boss.hp,life[4]-144)`,
);
check(
  "skill tracks have ordered keys, grounded tips and a guard recovery",
  `
for(const track of [skyKeys,...chaseKeys]){
 for(let i=1;i<track.length;i++)assert.ok(track[i][0]>track[i-1][0])
 for(let t=0;t<track.at(-1)[0];t+=.003){
 const q=armPose(track,t,Math.PI);assert.ok(Number.isFinite(q.tipY)&&q.tipY<=0)
 }
 assert.deepEqual(track.at(-1).slice(1),guardPose.slice(1))
}`,
);
check(
  "握点固定，前臂长度与腕角在全方向连斩中稳定",
  `
for(const k of [0,1,2,skyKeys,...chaseKeys]){
 const basic=typeof k==="number";
 for(let j=0;j<8;j++)for(let i=0;i<=160;i++){
 const t=basic?cuts[k].duration*i/160-cuts[k].contact:k.at(-1)[0]*i/160;
 const q=armPose(k,t,j*Math.PI/4);
 assert.ok(Math.abs(Math.hypot(q.handX-q.wristX,q.handY-q.wristY)-12)<1e-6);
 assert.ok(Math.abs(Math.hypot(q.elbowX-q.wristX,q.elbowY-q.wristY)-43)<1e-6);
 assert.ok(Math.abs(q.blade-q.forearm)<=30*rad);
 }
}`,
);
check(
  "剑角独立于肘位，快速追斩不反复抬肩",
  `
for(const track of [...forms,...blazing,skyKeys,...chaseKeys]){
 const turned=track.map(row=>row.map((v,j)=>j===6?v+18:v));
 for(let t=track[0][0];t<track.at(-1)[0];t+=.005){
 const q=armPose(track,t,0), other=armPose(turned,t,0)
 assert.equal(q.elbowX,other.elbowX);assert.equal(q.elbowY,other.elbowY)
 const a=Math.atan2(q.shoulderY-q.elbowY,q.shoulderX-q.elbowX)
 assert.ok(q.forearm-a>=25.99*rad && q.forearm-a<=104.01*rad)
 if(chaseKeys.includes(track)&&t>.07&&t<track.at(-5)[0])
   assert.ok(a>=-42*rad && a<=-23*rad)
 }
}`,
);
check(
  "腕部轨迹驱动双节手臂，肘部不翻折",
  `
for(const track of [...forms,...blazing,skyKeys,...chaseKeys]){
 for(let i=0;i<=180;i++){
 const t=track[0][0]+(track.at(-1)[0]-track[0][0])*i/180
 const q=armPose(track,t,0),r=poseAt(track,t)
 const dx=q.shoulderX-q.wristX,dy=q.shoulderY-q.wristY
 assert.ok(Math.abs(Math.hypot(q.shoulderX-q.elbowX,q.shoulderY-q.elbowY)-38)<1e-6)
 assert.ok(Math.abs(dx*r[5]-dy*r[4])<1e-6)
 assert.ok(dx*(q.elbowY-q.shoulderY)-dy*(q.elbowX-q.shoulderX)>0)
 }
}`,
);
check(
  "绝影穿过目标，续斩结束后回到实际位置",
  `
for(let n=10;n<=15;n++){
 const home={x:100,y:120},target={x:280,y:170};
 for(let i=0;i<n;i++){
  const q=pursuitPoint(.068+i*chaseStep,n,home,target)
  assert.ok((q.x-target.x)*q.face>40)
  assert.equal(q.face,i%2?1:-1)
 }
 const end=pursuitPoint(chaseTime+(n-10)*chaseStep,n,home,target)
 assert.ok(dist(home,end)<.001)
}`,
);
check(
  "天喟蓄势后单次释放",
  `
assert.ok(skyKeys.some(row=>row[0]===releaseTime))
mobs=[];p.sp=100;input("KeyE")
for(let i=0;i<27;i++)attack(1/60);assert.equal(dragons.length,0);attack(.02)
assert.equal(fx.filter(f=>f.kind==="wave").length,0)
assert.equal(fx.filter(f=>f.kind==="slash"&&f.skill).length,1)
assert.equal(dragons.length,1);assert.equal(fx.filter(f=>f.kind==="ribbon"&&f.beam).length,0)
`,
);
check(
  "剑气穿透、收招后继续飞行、到期消散并随重试清空",
  `
mobs=[];for(const dx of [400,610]){spawn(3);Object.assign(mobs.at(-1),{x:p.x+dx,y:p.y,enter:0})}
p.sp=100;input("KeyE");for(let j=0;j<180;j++)attack(.01)
assert.equal(p.cast,0);assert.equal(dragons.length,1)
assert.equal(mobs[0].hp,life[3]-108);assert.equal(mobs[1].hp,life[3])
advanceDragons(.9);assert.equal(mobs[1].hp,life[3]-108);assert.equal(dragons.length,0)
dragons.push(launchDragon(p,0));start();assert.equal(dragons.length,0)`,
);
check(
  "龙气八方向渲染不改变弹道，路径缓存不随帧数增长",
  `
globalThis.Path2D=class{}
let depth=0
function finite(...args){for(const n of args)if(typeof n==="number")assert.ok(Number.isFinite(n))}
Object.assign(c,{save(){depth++},restore(){depth--},translate:finite,rotate:finite,scale:finite,beginPath(){},closePath(){},fill(){},stroke(){},lineTo:finite,moveTo:finite,bezierCurveTo:finite,globalAlpha:1})
glow=finite;gradient=()=>red;Math.random=()=>{throw Error("rng")}
let cached
for(let j=0;j<8;j++){
 const d=launchDragon(p,j*Math.PI/4)
 for(let i=0;i<=20;i++){
 d.age=flight*i/20
 const before=JSON.stringify(d);drawDragon(d)
 assert.equal(JSON.stringify(d),before);assert.equal(depth,0)
 cached??=dragonInk.size;assert.equal(dragonInk.size,cached)
 }
}
`,
);
check(
  "绝影转移从前一目标牵线，延长后的末刀才出现龙影",
  `
mobs=[];spawn(0);spawn(3);const [a,b]=mobs
Object.assign(a,{x:p.x+88,y:p.y,enter:0,hp:1})
Object.assign(b,{x:p.x+180,y:p.y,enter:0})
input("KeyQ");for(let i=0;i<79;i++)attack(.016)
const links=fx.filter(f=>f.kind==="thread"),marks=fx.filter(f=>f.kind==="hunt")
assert.equal(links.length,2);assert.equal(links[1].x,a.x)
assert.equal(marks.length,11);assert.equal(marks.filter(f=>f.last).length,1)
assert.equal(marks.at(-1).j,10);assert.equal(marks.at(-1).last,true)
assert.equal(dragons.length,0);assert.equal(b.hp,life[3]-144)
`,
);
check(
  "龙气反向自动起手，跟随移动目标，穿透后转弯追击",
  `
mobs=[];spawn(3);spawn(3);const [a,b]=mobs
Object.assign(a,{enter:0,x:p.x+190,y:p.y});Object.assign(b,{enter:0,x:p.x+330,y:p.y+190})
const d=launchDragon(p,Math.PI);assert.equal(d.target,a);assert.equal(d.a,0)
a.y+=60;advanceDragon(d,.06);assert.ok(d.a>0)
advanceDragon(d,.53);assert.ok(d.touched.has(a));assert.equal(d.target,b)
advanceDragon(d,1.5);assert.equal(d.touched.size,2);assert.equal(a.hp,life[3]-108);assert.equal(b.hp,life[3]-108)`,
);
check(
  "龙气无目标直飞，排除入场敌人并在目标阵亡后转移",
  `
mobs=[];const d=launchDragon(p,0);advanceDragon(d,.1);assert.equal(d.target,null)
spawn(3);spawn(3);const [a,b]=mobs
Object.assign(a,{enter:1,x:p.x+225,y:p.y});Object.assign(b,{enter:0,x:p.x+300,y:p.y+30})
advanceDragon(d,.02);assert.equal(d.target,b);a.enter=0;b.hp=0
advanceDragon(d,.01);assert.equal(d.target,a)
advanceDragon(d,.7);assert.equal(a.hp,life[3]-108);assert.ok(!d.touched.has(b))`,
);
check(
  "天喟首刀跟随自动锁定，后续挥剑可反向",
  `
mobs=[];spawn(3);Object.assign(mobs[0],{enter:0,x:p.x+500,y:p.y})
mouse={x:p.x-cam.x-240,y:p.y-cam.y-36};p.sp=100;input("KeyE");attack(.47)
assert.equal(p.face,-1);assert.equal(dragons[0].target,mobs[0])
for(let j=0;j<25;j++)attack(.016)
assert.equal(p.face,1);assert.equal(dragons[0].a,0)`,
);
check(
  "掠水收剑、挑月高举、贯虹贴地刺出，三段无跳帧衔接",
  `
const strike=(k,t)=>armPose(k,t,0)
assert.ok(strike(0,-.075).length<strike(0,0).length*.5)
assert.ok(strike(1,.115).tipY<strike(1,0).tipY-130)
assert.ok(Math.abs(strike(2,0).blade)<.12)
assert.ok(strike(2,0).tipX<strike(2,-.102).tipX-120)
for(let i=0;i<3;i++){
 const j=(i+1)%3
 const end=strike(i,cuts[i].duration-cuts[i].contact),begin=strike(j,-cuts[j].contact)
 for(const key of ["handX","handY","tipX","tipY","front","rear"])assert.ok(Math.abs(end[key]-begin[key])<.001)
}
assert.deepEqual(cuts.map(k=>[k.contact,k.damage,k.stop]),[[.19,41,.038],[.145,44,.023],[.26,82,.074]])`,
);

check(
  "强化普攻锁定起手模板，结束后恢复原距离与伤害",
  `
mobs=[];spawn(4);Object.assign(boss,{enter:0,x:p.x+215,y:p.y});p.boost=.10
attack(.01);assert.ok(p.hot&&p.pending)
for(let i=0;i<60;i++)attack(.01)
assert.equal(p.boost,0);assert.equal(boss.hp,life[4]-66)
assert.equal(p.atk,0);assert.ok(fx.some(f=>f.kind==="blade"&&f.hot))
boss.x=p.x+100;attack(.01);assert.ok(!p.hot);attack(.2)
assert.equal(boss.hp,life[4]-66-41)`,
);
check(
  "六秒强化保持暂停、重试清空，龙气与角色独立",
  `
mobs=[];p.sp=100;input("KeyE");for(let i=0;i<96;i++)attack(.01)
assert.ok(p.boost>5.9&&dragons.length===1);input("Escape");assert.equal(mode,"pause")
input("Escape");for(let i=0;i<601;i++)attack(.01)
assert.equal(p.boost,0);assert.equal(dragons.length,0);p.boost=3;start();assert.equal(p.boost,0)`,
);
