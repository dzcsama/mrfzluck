const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const code=require('node:fs').readFileSync(__dirname+'/../game.js','utf8')
function check(name,src){
 test(name,()=>vm.runInNewContext(code+'\nsound=()=>{};audio={resume(){}};start();'+src,{
 assert,document:{querySelector(){return {getContext(){return {scale(){}}}}}},performance,requestAnimationFrame(){},Image:class{decode(){}},onkeydown:null,onkeyup:null,onblur:null,onpointermove:null,onpointerup:null,oncontextmenu:null
 }))
}
check('dodge and perfect timing',`
 input('Space');hurt(12);assert.equal(p.hp,100);assert.equal(p.sp,70);hurt(12);assert.equal(p.sp,70)`)
check('flow kills ordinary enemies and preserves boss',`
 mobs=[];spawn(0);spawn(4);clock=10.1
 for(let e of mobs)Object.assign(e,{x:1069,y:675,enter:0})
 update(.016);assert.equal(kills,1);assert.equal(boss.hp,life[4])`)
check('six pulses and no repeat below limit',`
 mobs=[];p.sp=100;input('KeyE');for(let i=0;i<61;i++)update(1/60)
 assert.equal(p.pulses,6);input('KeyE');assert.equal(p.cast,0)`)
check('boss appears, victory, restart, defeat',`
 clock=42;update(.016);assert.ok(boss);boss.enter=0;hit(boss,2000,0)
 for(let i=0;i<70;i++)update(1/60);assert.equal(mode,'end');assert.ok(win)
 input('Enter');assert.equal(clock,0);assert.equal(boss,null);hurt(100);assert.equal(mode,'end');assert.ok(!win)`)
check('pause and resume clear movement',`
 input('KeyW');input('Escape');assert.equal(mode,'pause');assert.equal(K.size,0);input('Escape');assert.equal(mode,'play')`)
