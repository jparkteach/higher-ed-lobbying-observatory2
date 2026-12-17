'use strict';
const $=id=>document.getElementById(id);
const {rows,names,models,fits}=OBS, sectors=['Public','Private nonprofit','For-profit'], colors=['#176f64','#ba603a','#526d98'];
const years=[...new Set(rows.map(r=>r[1]))].sort((a,b)=>a-b);
const yearLabel=y=>y===2025?'2025 (provisional)':String(y);
// The 2025 directory moved three IDs. Use a stable location key for profiles only.
const profileId=r=>r[1]===2025?(OBS.priorIds[r[0]]??r[0]):r[0];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=new Intl.NumberFormat('en-US'), num=n=>fmt.format(n), money=n=>'$'+num(Math.round(n)), pct=n=>(100*n).toFixed(1)+'%';
const opt=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
const table=(head,body)=>'<table><thead><tr>'+head.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+body.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const none=t=>'<p class="empty">'+t+'</p>';
const dashboardViews = ['trends', 'funding', 'campuses', 'models'];
function linkedView() {
 const target = window.location.hash.slice(1);
 return dashboardViews.includes(target) ? target : null;
}
let selection=[], annual=new Map(), view=linkedView() || 'trends', page=0, profile=[];
function counters(){return {n:0,obs:0,reg:0,paid:0,dollars:0}}
function add(a,r){a.n++;if(r[5]!==null){a.obs++;a.reg+=r[5]}if(r[6]!==null){a.paid++;a.dollars+=r[6]}}
function aggregate(data){const m=new Map();for(const r of data){const k=r[1]*3+r[4];if(!m.has(k))m.set(k,counters());add(m.get(k),r)}return m}
function nameOf(r){return names[r[2]]}
function showHeat(){
 const all=aggregate(rows);let html='';
 for(let s=0;s<3;s++){
  html+='<span class="rowname">'+['Public','Private nonprofit','For-profit'][s]+'</span>';
  for(const y of years){const a=all.get(y*3+s), v=a.obs?a.reg/a.obs:null; const tip=sectors[s]+' · '+yearLabel(y)+' · '+(v===null?'Unavailable':pct(v)+' covered');
   html+='<span role="img" aria-label="'+esc(tip)+'" title="'+esc(tip)+'" class="cell" style="--v:hsl(163 30% '+(94-(v||0)*94)+'%)"></span>'}
 }
 html+='<span></span>'+years.map((y,i)=>'<span class="axisyear">'+([0,10,years.length-1].includes(i)?y:'')+'</span>').join('');$('heat').innerHTML=html
}
function selectedSectors(){return $('sector').value===''?[0,1,2]:[Number($('sector').value)]}
function selectedYears(){return years.filter(y=>y>=+$('from').value&&y<=+$('to').value)}
function recalc(){
 const yr=selectedYears(),ss=selectedSectors(),st=$('state').value;
 selection=rows.filter(r=>r[1]>=yr[0]&&r[1]<=yr.at(-1)&&ss.includes(r[4])&&(!st||r[3]===st));
 annual=aggregate(selection);const sum=counters(), campuses=new Map();
 for(const r of selection){add(sum,r);const id=profileId(r);if(!campuses.has(id))campuses.set(id,{id,ids:new Set(),latest:r,obs:0,reg:0,n:0,paid:0,dollars:0,aliases:new Set()});const c=campuses.get(id);c.ids.add(r[0]);add(c,r);c.aliases.add(nameOf(r).toLowerCase());if(r[1]>c.latest[1])c.latest=r}
 profile=[...campuses.values()].sort((a,b)=>Number(b.paid>0)-Number(a.paid>0)||(b.dollars/(b.paid||1)-a.dollars/(a.paid||1))||a.latest[0]-b.latest[0]);
 $('kpis').innerHTML=[['Campuses',num(campuses.size)],['Campus-year records',num(sum.n)],['Covered campus-years',num(sum.reg)],['Covered share¹',sum.obs?pct(sum.reg/sum.obs):'—']].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('');
 page=0;render()
}
function render(){document.querySelectorAll('.view').forEach(e=>e.hidden=e.id!==view);document.querySelectorAll('[data-view]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.view===view)));
 $('filters').hidden=view==='models';$('kpis').hidden=view==='models';
 if(view==='trends')trends();else if(view==='funding')funding();else if(view==='campuses')campuses();else modelView()}
function publicScenarioYear(year){return year >= 2015 && year <= 2022}
function chartSpending(a,sector,year){
 if(!a.paid) return null;
 return $('scenario').checked && sector===0 && publicScenarioYear(year) ? a.dollars * 1.49 : a.dollars;
}
function trendValue(a,m,sector,year){return m==='money'?chartSpending(a,sector,year):m==='count'?(a.obs?a.reg:null):(a.obs?100*a.reg/a.obs:null)}
function trends(){
 const m=$('metric').value, y=selectedYears(),ss=selectedSectors();
 $('trendtitle').textContent={rate:'What share of campuses have lobbying coverage?',money:'How much do campuses spend on lobbying?',count:'How many campuses have lobbying coverage?'}[m];
 $('legend').innerHTML=ss.map(s=>'<span><i style="background:'+colors[s]+'"></i>'+sectors[s]+'</span>').join('');
 const series=ss.map(s=>y.map(yr=>trendValue(annual.get(yr*3+s)||counters(),m,s,yr)));
 const canAdjust = m==='money' && ss.includes(0) && y.some(publicScenarioYear);
 const showScenario = canAdjust && $('scenario').checked;
 $('scenario-note').hidden = !canAdjust;
 const W=$('line').clientWidth<500?420:960,H=W===420?235:270,L=53,R=19,T=29,B=36,iw=W-L-R,ih=H-B-T;
 const slot=iw/y.length,x=i=>L+slot*(i+.5);
 let max=Math.max(1,...series.flat().filter(v=>v!==null));const step=Math.pow(10,Math.floor(Math.log10(max/4)));max=Math.ceil(max/(4*step))*4*step;if(m==='rate')max=Math.min(100,max);if(m==='count')max=Math.max(max,4);
 const py=v=>T+ih*(1-v/max), axis=v=>m==='money'?(v>=1e6?'$'+num(v/1e6)+'m':v>=1e3?'$'+num(v/1e3)+'k':'$'+num(v)):m==='rate'?num(v)+'%':num(v);
 let svg='';
 for(let i=0;i<=4;i++){const v=max*i/4;svg+='<line class="grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+py(v)+'" y2="'+py(v)+'"/><text x="'+(L-6)+'" y="'+(py(v)+4)+'" text-anchor="end">'+axis(v)+'</text>'}
 for(const [yr,label] of [[2015,'2015 source'],[2023,'2023 filings']]){
  const cut=y.indexOf(yr);if(cut<1)continue;
  const bx=L+slot*cut, left=bx>=L+105;
  svg+='<line class="boundary" x1="'+bx+'" x2="'+bx+'" y1="'+T+'" y2="'+(H-B)+'"/><text x="'+(bx+(left?-5:5))+'" text-anchor="'+(left?'end':'start')+'" y="17">'+label+'</text>'
 }
 const tickCount=Math.min(y.length,W===420?5:11);
 const ticks=new Set(Array.from({length:tickCount},(_,i)=>Math.round(i*(y.length-1)/Math.max(1,tickCount-1))));
 y.forEach((yr,i)=>{if(ticks.has(i))svg+='<text x="'+x(i)+'" y="'+(H-12)+'" text-anchor="middle">'+yr+'</text>'});
 ss.forEach((s,j)=>{let last=null;series[j].forEach((v,i)=>{if(v===null){last=null;return}if(last)svg+='<line x1="'+last[0]+'" y1="'+last[1]+'" x2="'+x(i)+'" y2="'+py(v)+'" stroke="'+colors[s]+'" stroke-width="2.7"/>';svg+='<circle cx="'+x(i)+'" cy="'+py(v)+'" r="'+(y[i]===2025?4.3:3.9)+'" fill="'+(y[i]===2025?'white':colors[s])+'" stroke="'+colors[s]+'" stroke-width="'+(y[i]===2025?2.4:0)+'"><title>'+sectors[s]+' · '+yearLabel(y[i])+' · '+(m==='money'?money(v)+($('scenario').checked&&s===0&&publicScenarioYear(y[i])?' (49% scenario adjustment)':''):m==='rate'?v.toFixed(1)+'%':num(v))+'</title></circle>';last=[x(i),py(v)]})});
 const has=series.flat().some(v=>v!==null);$('line').innerHTML=has?'<svg class="plot" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc($('trendtitle').textContent)+' by year and sector. Values in annual chart data.">'+svg+'</svg>':none(selection.length?'No amounts are available for this selection.':'No campus records match these filters.');
 $('trendnote').textContent='¹ Coverage includes registration through a group. '+(m==='money'?'Totals include allocated shares in 2014 dollars. ':'')+(y.includes(2025)?'Hollow points show provisional 2025 estimates. ':'')+'Dashed lines mark source changes in 2015 and 2023. '+(y.at(-1)>=2023?'In 2023–2025, unmatched records count as zero. Missing amounts on covered records stay blank.':'');
 const tr=[];for(const yr of y)for(const s of ss){const a=annual.get(yr*3+s)||counters();tr.push([yearLabel(yr),sectors[s],num(a.n),num(a.obs),a.obs?num(a.reg):'—',a.obs?pct(a.reg/a.obs):'—',num(a.paid),a.paid?money(a.dollars):'—',...(showScenario?[a.paid?money(chartSpending(a,s,yr)):'—']:[])])}
 $('annual').innerHTML=table(['Year','Sector','Rows','Rows with status','Covered','Rate','Rows with spending values','Unadjusted (2014 dollars)',...(showScenario?['Chart spending (2014 dollars)']:[])],tr);
}
function funding(){
 const pell=$('fund').value==='pell',fi=pell?7:8,map=new Map();
 for(const r of selection){if((pell?r[4]!==2:r[4]===2)||r[fi]===null||r[6]===null)continue;
 let a=map.get(r[0]);if(!a){a={id:r[0],r,n:0,x:0,y:0};map.set(r[0],a)}a.x+=r[fi];a.y+=r[6];a.n++;if(a.r[1]<r[1])a.r=r}
 const points=[...map.values()].map(a=>({...a,x:a.x/a.n,y:a.y/a.n})), shown=points.filter(a=>!$('cap').checked||a.x<=100);
 const W=$('scatter').clientWidth<500?420:960,H=285,L=68,R=20,T=20,B=54,iw=W-L-R,ih=H-T-B;
 const xmax=Math.max(1,Math.ceil(Math.max(0,...shown.map(a=>a.x))/5)*5), logmax=Math.max(1,Math.ceil(Math.log10(1+Math.max(0,...shown.map(a=>a.y)))));
 let svg='';for(let i=0;i<=logmax;i++){const yy=T+ih*(1-i/logmax);svg+='<line class="grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+yy+'" y2="'+yy+'"/><text x="'+(L-5)+'" y="'+(yy+4)+'" text-anchor="end">$'+num(10**i-1)+'</text>'}
 for(let i=0;i<=4;i++)svg+='<text x="'+(L+i*iw/4)+'" y="'+(H-32)+'" text-anchor="middle">'+num(xmax*i/4)+'%</text>';
 for(const a of shown){svg+='<circle data-id="'+a.id+'" cx="'+(L+iw*a.x/xmax)+'" cy="'+(T+ih*(1-Math.log10(1+a.y)/logmax))+'" r="4.4" fill="'+colors[a.r[4]]+'" opacity=".6"><title>'+esc(nameOf(a.r))+' · '+a.x.toFixed(2)+'% · '+money(a.y)+'</title></circle>'}
 $('scatter').innerHTML=shown.length?'<svg class="plot" role="img" aria-label="Campus spending by funding share" viewBox="0 0 '+W+' '+H+'">'+svg+'<text text-anchor="middle" x="'+(W/2)+'" y="'+(H-6)+'">Mean annual '+(pell?'Pell':'federal R&amp;D')+' share of budget</text></svg>':none(selectedYears()[0]===2025?'Funding shares for 2025 are pending. Include an earlier year to view this chart.':'No campuses have paired funding and spending values in this selection.');
 $('scatterinfo').textContent=num(shown.length)+' campuses shown · '+num(points.length-shown.length)+' outside the displayed range. Vertical axis shows mean annual spending in 2014 dollars on a log(1 + spending) scale.';
 const labels=['Doctoral','Land grant','HBCU','Hospital','AAU member','Medical program'];
 $('chars').innerHTML='<div class="scroll">'+table(['Characteristic','With characteristic','Without characteristic'],labels.map((label,i)=>{const a=[counters(),counters()];for(const r of selection)if(r[13+i]===0||r[13+i]===1)add(a[r[13+i]],r);return [label,...[a[1],a[0]].map(v=>v.obs?pct(v.reg/v.obs)+' ('+num(v.reg)+' / '+num(v.obs)+')':'—')]}))+'</div>';
}
function campuses(){
 const q=$('search').value.trim().toLowerCase(),found=profile.filter(c=>!q||[...c.ids].some(id=>String(id).includes(q))||[...c.aliases].some(n=>n.includes(q)));
 const limit=20, pages=Math.max(1,Math.ceil(found.length/limit));page=Math.min(page,pages-1);
 const body=found.slice(page*limit,(page+1)*limit).map(c=>['<button class="namebtn" data-id="'+c.id+'">'+esc(nameOf(c.latest))+'</button>',c.latest[0],esc(c.latest[3]),sectors[c.latest[4]],c.n,c.obs?num(c.reg)+' / '+num(c.obs):'—',c.paid?money(c.dollars/c.paid):'—']);
 $('campuslist').innerHTML=(body.length?'<div class="scroll">'+table(['Campus','UNITID','State','Latest sector','Years','Covered / selected years','Mean spending'],body)+'</div>':none('No campuses match this search.'))+'<div class="pager"><span>'+num(found.length)+(found.length===1?' campus':' campuses')+' · Page '+(page+1)+' of '+pages+'</span><button data-page="-1" '+(page===0?'disabled':'')+'>Previous</button><button data-page="1" '+(page+1>=pages?'disabled':'')+'>Next</button></div>';
}
function details(id){
 const recs=selection.filter(r=>profileId(r)===id).sort((a,b)=>a[1]-b[1]);if(!recs.length)return;
 $('detailtitle').textContent=nameOf(recs.at(-1));$('detailnote').textContent='UNITID '+[...new Set(recs.map(r=>r[0]))].join(' → ')+' · '+recs.length+' selected campus-years. Group shares are estimates. Unmatched 2023–2025 records count as zero. A dash indicates an unavailable amount.';
 $('detailtable').innerHTML=table(['Year','UNITID','Campus name','Coverage','2014 dollars','Assignment','Reporting group','Pell share','R&D share','Model or reviewed group','Camp group ID'],recs.map(r=>[yearLabel(r[1]),r[0],esc(nameOf(r)),r[21]?esc(r[21]):r[5]?'Yes':'No',r[6]===null?'—':money(r[6]),esc(r[9].replaceAll('_',' '))+(r[19]?' · zero convention':'')+(r[20]?' · source discrepancy':''),esc(r[22]||'—'),r[7]===null?'—':r[7].toFixed(2)+'%',r[8]===null?'—':r[8].toFixed(2)+'%',esc(r[23]||r[10]||'—'),esc(r[11]||'—')]));
 $('detail').showModal()
}
const periods = ['2004–2014', '2015–2025'];
const termLabels = {
 RD:'Federal R&D share (+1 percentage point)', Pell:'Pell share (+1 percentage point)',
 private:'Private nonprofit', forprofit:'For-profit', landgrant:'Land-grant institution',
 hbcu:'Historically Black college or university', carnegie:'Doctoral institution', aau:'AAU membership',
 hospital:'Hospital', medical:'Medical program', enroll1000:'Undergraduate enrollment (+1,000 FTE)',
 budget100m:'Budget (+$100 million)', Constant:'Intercept'
};
const sampleReadings = {
 All:{
  registered:'Greater federal R&D dependence was associated with higher registration odds in both periods. Greater Pell dependence was associated with lower odds. The earlier R&D result is less certain with robust standard errors.',
  spend:'Higher R&D dependence was associated with more spending in both periods. The later estimate remains significant with robust standard errors. Neither period shows a clear spending relationship for Pell dependence.'
 },
 Standalone:{
  registered:'Among standalone institutions, R&D dependence was associated with higher registration odds and Pell dependence with lower odds. The earlier R&D result is less certain with robust standard errors.',
  spend:'Standalone institutions with higher R&D dependence spent more in both periods. The Pell estimates remain inconclusive.'
 },
 System:{
  registered:'For systems, the conventional confidence intervals for both funding shares include an odds ratio of 1 in both periods. The earlier Pell result is sensitive to the choice of standard errors.',
  spend:'For systems, the later R&D estimate is positive. Its conventional p-value is 0.0051 and its robust p-value is 0.0514. The Pell estimates remain inconclusive.'
 }
};
function pLabel(v){return Number(v)<.001?'&lt; 0.001':'= '+Number(v).toFixed(4)}
function highlights(coeffs,registration){
 const body=['RD','Pell'].map(term=>[term==='RD'?'Federal R&D':'Pell grants',...periods.map(period=>{
   const row=coeffs.find(r=>r.period===period&&r.term===term),change=(Number(row.effect)-1)*100;
   const value=registration?(change>0?'+':'')+change.toFixed(1)+'%':displayEstimate(row.effect,'spend');
   return '<strong>'+value+'</strong>';
 })]);
 return comparisonTable(registration?'Change in registration odds per percentage point':'Change in annual spending per percentage point, in 2014 dollars',['Budget share',...periods],body);
}
function displayEstimate(value, outcome) {
 const n = Number(value);
 if (outcome === 'spend') return new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', maximumFractionDigits:0}).format(n);
 return n > 0 && n < 0.001 ? n.toExponential(1) : n.toFixed(n!==1&&Math.abs(1-n)<0.0005?5:3);
}
function estimateCell(row) {
 if (row.effect === '') return '<em>Omitted</em>';
 const format = x => displayEstimate(x, row.outcome);
 return '<strong>'+format(row.effect)+'</strong><small>95% CI '+format(row.low95)+' to '+format(row.high95)+'</small><small>p '+pLabel(row.p)+'</small><small>Robust p '+pLabel(row.robust_p)+'</small>';
}
function comparisonTable(title, headings, body) {
 return '<table class="model-table"><caption>'+esc(title)+'</caption><thead><tr>'+headings.map(h=>'<th scope="col">'+esc(h)+(h===periods[1]?'<span class="provisional-label">Provisional</span>':'')+'</th>').join('')+
  '</tr></thead><tbody>'+body.map(([label,...cells])=>'<tr><th scope="row">'+esc(label)+'</th>'+cells.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
function sectorTable() {
 const lines = [];
 for (const [sector, share] of [['Nonprofit','R&D'], ['For-profit','Pell']]) {
  for (const outcome of ['registered','spend']) {
   const label = sector + ' ' + share + ' · ' + (outcome === 'spend' ? 'annual spending' : 'registration odds ratio');
   const cells = periods.map(period => estimateCell(OBS.sectorTests.find(r => r.period === period && r.sector === sector && r.outcome === outcome)));
   lines.push([label,...cells]);
  }
 }
 return comparisonTable('Adjusted sector-specific estimates', ['Sector and outcome', ...periods], lines);
}
function modelView() {
 const sample = $('sample').value, outcome = $('outcome').value;
 const registration = outcome === 'registered';
 const fitRows = periods.map(period => fits.find(f => f.sample === sample && f.outcome === outcome && f.period === period));
 const coeffs = models.filter(r => r.sample === sample && r.outcome === outcome);
 const fitLabel = registration ? 'McFadden pseudo-R²' : 'R²';
 const lines = [
  ['Analysis units', ...fitRows.map(r=>num(+r.n))],
  [fitLabel, ...fitRows.map(r=>(+r.fit).toFixed(3))]
 ];
 for (const [term, label] of Object.entries(termLabels)) {
  lines.push([label, ...periods.map(period => estimateCell(coeffs.find(r => r.period === period && r.term === term)))]);
 }
 const units = registration
  ? 'Odds ratios above 1 indicate higher odds of registering at least once during the period. An odds ratio of 1 indicates equal odds.'
  : 'Estimates show the difference in average annual lobbying spending in 2014 dollars, including institutions with zero spending. The chart’s 49% adjustment is excluded from all regressions.';
 const laterFit=fitRows[1];
 const systemNote=registration?'<p class="caption">'+(sample==='System'?'In 2004–2014, all 36 systems with AAU membership or a medical program registered. The original fit used 94 of 130 systems and omitted those two predictors. ':'')+'In 2015–2025, all '+num(laterFit.candidate_n-laterFit.n)+' units in this sample flagged as AAU members had coverage. The registration model used '+num(+laterFit.n)+' of '+num(+laterFit.candidate_n)+' units and omitted the AAU term because it perfectly predicted registration.</p>':'';
 const title = $('sample').selectedOptions[0].textContent+' · '+(registration ? 'registration odds ratios' : 'annual spending in 2014 dollars');
 $('comparison-summary').innerHTML=highlights(coeffs,registration);
 $('modelreading').textContent = sampleReadings[sample][outcome];
 $('modeldata').innerHTML = '<p class="caption">'+units+' Intervals use conventional standard errors. Robust p-values provide a separate check. Other predictors are held constant.</p><div class="scroll">'+comparisonTable(title, ['Predictor or model statistic', ...periods], lines)+'</div>'+systemNote;
 if (!$('sectorresults').hasChildNodes()) $('sectorresults').innerHTML = sectorTable();
}
function exportRows(){
 const header=['unit_id','year','campus','state','sector','registered','spending_2014usd','pell_dependence_pct','rd_dependence_pct','assignment','corrected_group','reconstructed_camp_group','reviewed_groups','doctoral','landgrant','hbcu','hospital','aau','medical','zero_by_convention','old_amount_conflict','coverage_basis_2023_25','filing_groups_2023_25','model_group_2023_25','reconciled_nominal_2023_25','status'];
 const cell=x=>'"'+String(x??'').replace(/"/g,'""')+'"',lines=[header,...selection.map(r=>[r[0],r[1],nameOf(r),r[3],sectors[r[4]],...r.slice(5,21),r[21],r[22],r[23],r[24],r[1]===2025?'Provisional':'Historical'])].map(r=>r.map(cell).join(','));
 const u=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download='campus-selection-'+$('from').value+'-'+$('to').value+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)
}
for(const id of ['from','to'])$(id).innerHTML=years.map(y=>opt(y,yearLabel(y))).join('');
$('to').value='2025';$('sector').innerHTML=opt('','All sectors')+sectors.map((s,i)=>opt(i,s)).join('');
$('state').innerHTML=opt('','All locations')+[...new Set(rows.map(r=>r[3]))].sort().map(s=>opt(s,s)).join('');
for(const id of ['from','to','sector','state'])$(id).onchange=()=>{if(+$('from').value>+$('to').value){if(id==='from')$('to').value=$('from').value;else $('from').value=$('to').value}recalc()};
$('reset').onclick=()=>{$('from').value=2004;$('to').value=2025;$('state').value='';$('sector').value='';$('search').value='';$('scenario').checked=true;recalc()};
$('export').onclick=exportRows;$('metric').onchange=trends;$('scenario').onchange=trends;$('fund').onchange=funding;$('cap').onchange=funding;$('sample').onchange=modelView;$('outcome').onchange=modelView;$('close').onclick=()=>$('detail').close();$('search').oninput=()=>{page=0;campuses()};
document.addEventListener('click',evt=>{const e=evt.target.closest('[data-view],[data-id],[data-page]');if(!e)return;if(e.dataset.view){view=e.dataset.view;if(linkedView()!==view)window.history.pushState(null,'','#'+view);render()}else if(e.dataset.id)details(+e.dataset.id);else{page+=+e.dataset.page;campuses()}});
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(render,120)});
window.addEventListener('hashchange',()=>{
 const target = linkedView() || (window.location.hash === '' ? 'trends' : null);
 if (target && target !== view) { view=target; render(); }
});
showHeat();recalc();
