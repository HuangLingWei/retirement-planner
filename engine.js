// 退休試算引擎。金額單位：元。每一步是一年，年初支出、年底結算報酬。
// H：[年, 加權指數漲跌%, S&P 500 含息報酬%(美元), 美元兌台幣變動%, 台灣 CPI%]
const H=[[1988,118.78,16.61,-2.62,1.28],[1989,88.0,31.68,-7.31,4.42],[1990,-52.93,-3.1,3.92,4.13],[1991,0.23,30.47,-5.17,3.62],[1992,-25.62,7.62,-1.19,4.47],[1993,79.76,10.08,5.17,2.94],[1994,17.14,1.32,-1.45,4.1],[1995,-27.46,37.58,3.54,3.66],[1996,34.41,22.96,0.74,3.08],[1997,18.08,33.36,18.12,0.9],[1998,-21.6,28.58,-0.51,1.69],[1999,31.63,21.04,-2.2,0.17],[2000,-43.85,-9.1,4.74,1.25],[2001,17.02,-11.89,4.71,0],[2002,-19.79,-22.1,0.34,-0.2],[2003,32.3,28.68,-2.13,-0.28],[2004,4.23,10.88,-5.54,1.61],[2005,6.66,4.91,3.47,2.31],[2006,19.48,15.79,-2.33,0.6],[2007,8.72,5.49,-0.31,1.79],[2008,-46.03,-37.0,2.3,3.54],[2009,78.34,26.46,-2.74,-0.88],[2010,9.58,15.06,-7.27,0.97],[2011,-21.18,2.11,1.17,1.42],[2012,8.87,16.0,-3.99,1.93],[2013,11.85,32.39,2.34,0.8],[2014,8.08,13.69,5.48,1.2],[2015,-10.41,1.38,4.59,-0.31],[2016,10.98,11.96,-2.41,1.4],[2017,15.01,21.83,-6.39,0.62],[2018,-8.6,-4.38,2.76,1.36],[2019,23.33,31.49,-1.7,0.55],[2020,22.8,18.4,-6.8,-0.23],[2021,23.66,28.71,-1.61,1.97],[2022,-22.4,-18.11,10.47,2.95],[2023,26.83,26.29,1.95,2.49],[2024,28.47,25.02,4.23,2.18],[2025,25.74,17.88,-3.75,1.66]];
const START=2027, NH=H.length;
// 加權指數不含息：2004 年起乘 1.037（與報酬指數 2003 年底至 2025 年底年化 11.49% 相符），更早以 1.5% 股息估計
const twTotal=r=>(1+r[1]/100)*(r[0]<2004?1.015:1.037);
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const center=a=>{const m=mean(a);return a.map(x=>x-m)};
const dTw=center(H.map(r=>Math.log(twTotal(r)))),dUs=center(H.map(r=>Math.log(1+r[2]/100))),
      dFx=center(H.map(r=>Math.log(1+r[3]/100))),dCpi=center(H.map(r=>r[4]/100));

function rng(s){return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
// 連續 5 年為一段抽樣，保留大跌後反彈或連跌的歷史順序
function makePaths(n,T,seed=20261225){
  const r=rng(seed),out=[];
  for(let i=0;i<n;i++){const s=new Int16Array(T);for(let t=0;t<T;){let k=Math.floor(r()*NH);for(let b=0;b<5&&t<T;b++,t++)s[t]=(k+b)%NH}out.push(s)}
  return out}
const flatPath=T=>new Int16Array(T).fill(-1);
// 退休前用平均報酬，退休後從指定年份開始依序重播
function replayPath(T,retT,year){const s=flatPath(T),k=year-1988;for(let t=retT;t<T;t++)s[t]=(k+t-retT)%NH;return s}

const BR=[[610000,.05],[1380000,.12],[2770000,.2],[5190000,.3],[Infinity,.4]];
function bracket(x,k){let t=0,lo=0;for(const[hi,r]of BR){const h=hi*k;if(x<=lo)break;t+=(Math.min(x,h)-lo)*r;lo=h}return t}
// 因投資與租金多出來的所得稅（股利在合併計稅與 28% 分開計稅中取較低者）
function extraTax(sal,rentInc,div,ded,k){
  const b=bracket(Math.max(0,sal-ded),k),
        a=bracket(Math.max(0,sal+rentInc+div-ded),k)-Math.min(div*.085,80000),
        c=bracket(Math.max(0,sal+rentInc-ded),k)+div*.28;
  return Math.min(a,c)-b}
const pvLoan=(m,yrs,r=.023)=>yrs<=0?0:m*12*(1-Math.pow(1+r,-yrs))/r;
const annuity=(bal,yrs,r=.011473)=>bal*r/(1-Math.pow(1+r,-yrs));

// 每年再平衡台美股會多出「再平衡紅利」。這裡扣掉它，讓整體股票的長期年化等於使用者填的加權報酬，避免高估
let bk='',bf=1;
function blendFix(p){const k=[p.us,p.rTw,p.rUs,p.fx].join();if(k===bk)return bf;
  const a=1+p.rTw,b=(1+p.rUs)*(1+p.fx),m=mean(H.map((_,i)=>Math.log((1-p.us)*a*Math.exp(dTw[i])+p.us*b*Math.exp(dUs[i]+dFx[i]))));
  bk=k;return bf=Math.exp(Math.log((1-p.us)*a+p.us*b)-m)}
// 單一路徑。A：以今日幣值覆寫退休當天資產（含預備金）；log：逐年明細
function simulate(p,seq,A=null,log=null,track=null){
  const bx=blendFix(p),T=p.end-p.age,retT=Math.max(0,p.ret-p.age),couple=p.couple==1;
  const people=[{age:p.age,sal:p.salary,lab:p.labSal,ly:p.labYears,claim:p.labClaim,ny:p.npYears,pen:p.pen,self:p.penSelf,ltc:p.ltcAge}];
  if(couple)people.push({age:p.sAge,sal:p.sSalary,lab:p.sLabSal,ly:p.sLabYears,claim:p.sLabClaim,ny:p.sNpYears,pen:p.sPen,self:p.sPenSelf,ltc:p.ltcAge});
  for(const q of people){q.done=0;q.ann=0;q.lp=-1;q.np=-1}
  const stat=65+(p.polAgeOn?p.polAge:0);
  let V=p.assets,E=p.emergency,cum=1,cpi60=1,med=1,idx=1,peak=1,tier=0,sold=false,fail=-1,retReal=0,retPen=0;
  if(track)track[0]=V+E;
  for(let t=0;t<T;t++){
    const age=p.age+t,work=t<retT,h=seq[t],wi=Math.pow(1+p.wageG,t),yr=START+t;
    const inf=Math.max(-.02,p.inf+(p.polInfOn?p.polInf:0)+(h<0?0:dCpi[h]));
    if(t===retT){
      if(A!==null){V=A*cum-E;fail=-1}
      retReal=(V+E)/cum;retPen=people.reduce((s,q)=>s+q.pen,0)/cum}
    let lab=0,nat=0,pan=0,npFee=0,salTax=0,bn=0;
    for(const q of people){
      const a=q.age+t;
      if(work){
        const m=q.sal*wi;
        if(m>0){q.pen+=Math.min(m,150000)*12*(.06+q.self);salTax+=Math.max(0,m*12-227000*cum-Math.min(m,150000)*12*q.self);q.ly++}
      }else{
        if(!q.done&&a>=60){q.done=1;if(p.penMode==1)q.ann=annuity(q.pen,p.penLife);else V+=q.pen;q.pen=0;q.end=t+p.penLife}
        if(q.ann&&t<q.end)pan+=q.ann;
        if(p.npJoin==1&&a<65&&q.lp<0){q.ny++;npFee+=21103*cum*.105*.6*12}
        // 勞保
        const claim=Math.max(stat-5,Math.min(stat+5,q.claim));
        if(q.lp<0&&a>=claim){
          const avg=q.lab*Math.pow(1+p.capG,t),f=1+.04*Math.max(-5,Math.min(5,a-stat));
          if(q.ly>=15||(q.ly+q.ny>=15&&a>=65&&q.ly>0))q.lp=Math.max(avg*q.ly*.00775+3000*(q.ly>=15?1:0),avg*q.ly*.0155)*f/cum;
          else if(a>=65||q.ly===0){q.lp=0;V+=avg*q.ly}
        }
        if(q.np<0&&a>=65){const B=21103*q.ny*.013,Am=21103*q.ny*.0065+(q.ny>0?4049:0);q.np=q.lp>0||q.ly>0?B:Math.max(Am,B)}
        if(q.lp>0)lab+=q.lp*12*cum*(p.polCutOn&&yr>=p.polCutYr?1-p.polCut:1);
        if(q.np>0)nat+=q.np*12*cum}
    }
    // 租金
    let rent=0,rentTax=0,rentGross=0;
    if(p.rent>0&&!sold){
      if(p.sellAge>0&&age>=p.sellAge){sold=true;V+=p.prop*Math.pow(1+p.propG,t)*(1-p.sellCost)-pvLoan(p.rentLoan,p.rentLoanY-t)}
      else{rentGross=p.rent*12*Math.pow(1+p.rentG,t)*(1-p.vac);rentTax=rentGross*.57;rent=rentGross*(1-p.rentCost)-(t<p.rentLoanY?p.rentLoan*12:0)}}
    // 負擔
    const debt=(t<p.homeLoanY?p.homeLoan*12:0)+(t<p.debtY?p.debt*12:0),
          dep=((t<p.kidY?p.kid:0)+(t<p.parY?p.par:0))*12*cum;
    let ltc=0;
    for(const q of people){const a=q.age+t;if(a>=q.ltc&&a<q.ltc+p.ltcY)ltc+=Math.max(0,p.ltc*med-p.ltcIns)*12}
    const living=p.spend*12*cum+p.medical*12*med;
    let need=0,extra=0,inc=0;
    if(work){
      const freed=((p.homeLoan*(t>=p.homeLoanY)+p.debt*(t>=p.debtY))+(p.kid*(t>=p.kidY)+p.par*(t>=p.parY))*cum)*12*p.freed;
      extra=p.save*12*wi+rent+freed-ltc;
    }else{
      need=living+debt+dep+ltc+npFee;inc=lab+nat+pan+rent;V-=need-inc}
    if(V<0){E+=V;V=0;if(E<0){if(fail<0)fail=t;E=0}}
    // 股災現金規則
    const dd=1-idx/peak;
    if(p.strat==1){
      const now=dd>=p.d3?3:dd>=p.d2?2:dd>=p.d1?1:0;
      if(now>tier)tier=now;else if(dd<.05)tier=0}else tier=0;
    const c=p.cash*(1-tier/3),q=V*(1-c),us=q*p.us,tw=q-us;
    const rt=Math.exp((h<0?0:dTw[h])+Math.log(1+p.rTw))*(h<0?1:bx)-p.feeTw,
          ru=Math.exp((h<0?0:dUs[h]+dFx[h])+Math.log(1+p.rUs)+Math.log(1+p.fx))*(h<0?1:bx)-p.feeUs;
    const divT=tw*p.yTw,divU=us*p.yUs;
    let ded=(101000*(people.length+p.kids*(t<p.kidY)+p.pars*(t<p.parY))+136000*people.length+(ltc?180000:0))*cum;
    const tax0=extraTax(salTax,rentTax,divT,ded,cum);
    let tax=tax0*(p.polTaxOn&&tax0>0?1+p.polTax:1), // 股利抵減退稅（負值）不因加稅放大
       
        nhi=p.polNhiOn?(divT+rentGross+V*c*p.rCash>=20000?(divT+rentGross+V*c*p.rCash)*.0211:0):(divT/p.divN>=20000?divT*.0211:0),
        us30=divU*.3;
    const eq=q>0?(tw*rt+us*ru)/q:(1-p.us)*rt+p.us*ru,g=eq*(1-c)+c*(1+p.rCash);
    if(log)log.push({t,age,yr,work,cum,start:V+E,need,living,debt,dep,ltc,lab,nat,pan,rent,div:divT+divU-us30,tax:tax+nhi+us30,extra,eq:eq-1,inf});
    const tot=V*g-tax-nhi-us30+(extra>0?extra*(1+(g-1)/2):extra);
    V=tot-(work&&p.divOut==1?divT+divU-us30:0);
    if(V<0){E+=V;V=0;if(E<0){if(fail<0)fail=t;E=0}}
    E*=1+p.rCash;
    for(const z of people)if(!z.done)z.pen*=1+p.rPen+(h<0?0:.5*(eq-1-((1-p.us)*(p.rTw-p.feeTw)+p.us*(p.rUs-p.feeUs))));
    idx*=eq;if(idx>peak)peak=idx;
    cum*=1+inf;med*=1+inf+p.medX;
    if(fail>=0&&!work){V=0;E=0}
    if(track)track[t+1]=(V+E)/cum}
  const endReal=(V+E)/cum,target=p.goal==1?retReal:p.legacy;
  return{ok:fail<0&&endReal>=target*.999,fail,endReal,retReal,retPen}}

function rate(p,paths,A=null){let k=0;for(const s of paths)if(simulate(p,s,A).ok)k++;return k/paths.length}
const pct=(a,q)=>a[Math.min(a.length-1,Math.max(0,Math.floor(q*(a.length-1)+.5)))];
function full(p,paths){
  const T=p.end-p.age,tr=paths.map(()=>new Float64Array(T+1)),r=paths.map((s,i)=>simulate(p,s,null,null,tr[i]));
  const band=[];for(let t=0;t<=T;t++){const c=tr.map(x=>x[t]).sort((a,b)=>a-b);band.push([pct(c,.1),pct(c,.5),pct(c,.9)])}
  const col=k=>r.map(x=>x[k]).sort((a,b)=>a-b),fails=r.filter(x=>x.fail>=0).map(x=>x.fail).sort((a,b)=>a-b);
  return{rate:r.filter(x=>x.ok).length/r.length,band,ret:pct(col('retReal'),.5),pen:pct(col('retPen'),.5),endLow:pct(col('endReal'),.1),endMid:pct(col('endReal'),.5),failAge:fails.length?p.age+pct(fails,.5):null}}
// 找最小（或最大）值使成功機率達標
function solve(f,lo,hi,target,n=14,up=true){
  if((up?f(hi):f(lo))<target)return null;if((up?f(lo):f(hi))>=target)return up?lo:hi;
  for(let i=0;i<n;i++){const m=(lo+hi)/2;if((f(m)>=target)===up)hi=m;else lo=m}return up?hi:lo}
const needed=(p,paths)=>solve(A=>rate(p,paths,A),0,5e8,p.target,20);
if(typeof module!=='undefined')module.exports={H,START,simulate,makePaths,flatPath,replayPath,full,rate,solve,needed,bracket,extraTax,annuity,twTotal};
