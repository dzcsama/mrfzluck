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
  "six pulses and no repeat below limit",
  `
 mobs=[];p.sp=100;input('KeyE');for(let i=0;i<61;i++)update(1/60)
 assert.equal(p.pulses,6);input('KeyE');assert.equal(p.cast,0)`,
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
input('KeyQ');for(let i=0;i<45;i++)attack(.016)
assert.equal(p.strikes,5);assert.equal(kills,1)
assert.equal(b.hp,life[3]-3*22-51)
assert.deepEqual(fx.filter(f=>f.owner===b).map(f=>f.str),[117])
input('KeyQ');assert.equal(p.rush,0)`,
);
check(
  "wave can steer and strike beyond the surrounding slash",
  `
mobs=[];spawn(3);let e=mobs[0];Object.assign(e,{enter:0,x:p.x,y:p.y-454})
p.sp=100;input('KeyE');attack(.09);assert.equal(e.hp,life[3]-45)
input('KeyD');for(let i=0;i<40;i++)attack(.016)
assert.ok(Math.abs(p.aim)<.01);assert.equal(e.hp,life[3]-45)`,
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
