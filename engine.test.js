const e=require('./engine.js');
const D={age:35,ret:62,end:95,couple:0,sAge:35,salary:60000,sSalary:0,wageG:.02,save:20000,spend:40000,medical:4000,assets:1.5e6,emergency:3e5,
 labSal:45800,labYears:10,labClaim:65,sLabSal:45800,sLabYears:8,sLabClaim:65,npYears:0,sNpYears:0,npJoin:1,capG:.01,pen:4e5,penSelf:0,sPen:0,sPenSelf:0,penMode:0,penLife:24,rPen:.045,
 inf:.02,medX:.015,rTw:.07,rUs:.08,us:.4,fx:0,feeTw:.004,feeUs:.002,yTw:.035,yUs:.013,divN:8,divOut:0,rCash:.015,cash:.1,strat:1,d1:.2,d2:.3,d3:.4,
 rent:0,vac:.08,rentCost:.15,rentG:.015,rentLoan:0,rentLoanY:0,prop:0,propG:.02,sellAge:0,sellCost:.08,homeLoan:0,homeLoanY:0,debt:0,debtY:0,kid:0,kidY:0,kids:0,par:0,parY:0,pars:0,freed:0,
 ltcAge:85,ltcY:7,ltc:45000,ltcIns:0,goal:0,legacy:0,target:.85};
const P=(o={})=>({...D,...o}),T=60,ps=e.makePaths(600,T),as=require('assert'),ap=(a,b,t=1e-6)=>as(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' vs '+b);
// 手算核對
const zero={rTw:0,rUs:0,feeTw:0,feeUs:0,yTw:0,yUs:0,rCash:0,inf:0,medX:0,wageG:0,capG:0,rPen:0,cash:0,strat:0,npJoin:0,ltcY:0,labYears:0,salary:0,pen:0,emergency:0,medical:0};
let r=e.simulate(P({...zero}),e.flatPath(T)); ap(r.retReal,1.5e6+27*240000); ap(r.endReal,Math.max(0,1.5e6+27*240000-33*480000));
r=e.simulate(P({...zero,spend:20000}),e.flatPath(T)); ap(r.endReal,1.5e6+27*240000-33*240000); as(r.ok);
// 勞保：45800*30*1.55%=21297；減給20%
let lg=[];e.simulate(P({...zero,salary:45800,age:62,ret:65,end:70,labYears:27}),e.flatPath(9),null,lg); ap(lg[3].lab/12,45800*30*.0155);
lg=[];e.simulate(P({...zero,salary:45800,age:57,ret:60,end:70,labYears:27,labClaim:60}),e.flatPath(20),null,lg); ap(lg[3].lab/12,45800*30*.0155*.8);
// 勞保局公布範例（https://www.bli.gov.tw/0019825.html、0102677.html）。引擎年資以整年計，17,608 與 21,293 元兩例含零星月數，只核對公式
const lab=(sal,ly,age,claim)=>{const g=[];e.simulate(P({...zero,labSal:sal,age,ret:age,end:age+3,labYears:ly,labClaim:claim}),e.flatPath(9),null,g);return g[0].lab/12};
as.equal(Math.round(lab(40000,20,65,65)),12400);as.equal(Math.round(lab(32000,33,62,62)),14404);
as.equal(Math.round(32000*(35+6/12)*.0155),17608);as.equal(Math.round(Math.round(32000*38.33*.0155)*1.12),21293); // 勞保局年資取到小數兩位
// 國保 A 式 15年 = 6107
lg=[];e.simulate(P({...zero,age:65,ret:65,end:70,npYears:15}),e.flatPath(9),null,lg);console.log('NP',lg[0].nat/12);as(Math.abs(lg[0].nat/12-6107)<2);
ap(e.bracket(610000,1),30500);ap(e.bracket(1380000,1),30500+92400);ap(e.annuity(1e6,24,1e-9),1e6/24,1e-4);
// 複利
r=e.simulate(P({...zero,save:0,rTw:.07,rUs:.07,spend:0,ret:94}),e.flatPath(T));ap(r.endReal,1.5e6*1.07**60);
// 單調性
const R=o=>e.rate(P(o),ps);
as(R({spend:50000})<=R({}));as(R({save:30000})>=R({}));as(R({ret:66})>=R({}));as(R({polCutOn:1,polCut:.3,polCutYr:2031})<=R({}));as(R({polTaxOn:1,polTax:1})<=R({}));as(R({rent:15000})>=R({}));
// 換亂數種子，需要金額的差距要在 3% 以內
const nd=[1,2,3,4].map(s=>e.needed(P(),e.makePaths(5000,T,s))),gap=Math.max(...nd)/Math.min(...nd)-1;console.log('換種子差距',(gap*100).toFixed(1)+'%');as(gap<.03);
console.log('全部通過')
