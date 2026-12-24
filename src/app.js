import {FibonacciHeap,BPlusTree,dijkstra,knapsack,tspBranchBound,cellKey} from './algorithms.js';
const $=id=>document.getElementById(id), stations=[{id:'depot',name:'Depot',x:1,y:1,tag:'D'},{id:'a1',name:'Assembly Line A-1',x:11,y:1,tag:'A1'},{id:'b2',name:'Welding Station B-2',x:12,y:4,tag:'B2'},{id:'lab',name:'Quality Control Lab',x:2,y:7,tag:'QL'},{id:'pack',name:'Packaging Bay C-1',x:11,y:7,tag:'P'},{id:'maint',name:'Maintenance Depot',x:5,y:5,tag:'M'}],station=id=>stations.find(s=>s.id===id),cols=14,rows=9,stockBlocks=['4,2','4,3','4,4','7,4','7,5','7,6','10,2','10,3'];
const initialQueue=[{id:'SHP-101',dest:'a1',urgency:3,payload:'CNC spindle'},{id:'SHP-102',dest:'b2',urgency:7,payload:'Actuator'},{id:'SHP-103',dest:'lab',urgency:14,payload:'Calibration kit'},{id:'SHP-104',dest:'pack',urgency:22,payload:'Aluminum stock'},{id:'SHP-105',dest:'maint',urgency:31,payload:'Fluid drum'}];
const cargo=[{name:'CNC Spindle',weight:18,value:95},{name:'Hydraulic Valve',weight:12,value:70},{name:'Control Board',weight:8,value:50},{name:'Sensor Array',weight:6,value:40},{name:'Steel Bracket',weight:20,value:65}];
const STORAGE='itcs-v2-local',validShipment=q=>q&&typeof q.id==='string'&&q.id.trim()&&q.id.length<=30&&station(q.dest)&&Number.isInteger(q.urgency)&&q.urgency>=1&&q.urgency<=100&&typeof q.payload==='string'&&q.payload.trim()&&q.payload.length<=100;
let data;try{data=JSON.parse(localStorage.getItem(STORAGE)||'null')}catch{data=null}
let queue=Array.isArray(data?.queue)?data.queue.filter(validShipment).filter((q,i,a)=>a.findIndex(x=>x.id===q.id)===i):initialQueue.map(q=>({...q}));
if(validShipment(data?.active)&&!queue.some(q=>q.id===data.active.id))queue.unshift(data.active);
let logs=Array.isArray(data?.logs)?data.logs.filter(l=>l&&typeof l.key==='string'&&typeof l.at==='string'&&Number.isFinite(Date.parse(l.at))&&['vehicle','shipment','event','detail'].every(k=>typeof l[k]==='string')).slice(-500):[];
let blocked=new Set(stockBlocks),agv={x:1,y:1,target:null,path:[],running:false,paused:false,shipment:null,steps:0,planned:0},completed=Number.isInteger(data?.completed)&&data.completed>=0?data.completed:0,totalDistance=Number.isFinite(data?.totalDistance)&&data.totalDistance>=0?data.totalDistance:0,heap,handles,tree,timer=null,focusIndex=0,noticeTimer;
const prefersQuiet=matchMedia('(prefers-reduced-motion: reduce)');let autoRun=!prefersQuiet.matches, autoTimer=null,demoLeg=false,demoIndex=0;try{const saved=localStorage.getItem('itcs-autopilot');if(saved!==null)autoRun=saved==='on'&&!prefersQuiet.matches}catch{}
function persist(){try{localStorage.setItem(STORAGE,JSON.stringify({queue,logs,completed,totalDistance,active:agv.running?agv.shipment:null}))}catch{/* The simulator works without storage. */}}
function notify(m){const e=$('message');e.textContent=m;e.hidden=false;e.classList.remove('toast');void e.offsetWidth;e.classList.add('toast');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>e.hidden=true,4000)}
function node(tag,txt,cls){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e}
function record(event,detail,shipment=agv.shipment?.id||'—'){const at=new Date().toISOString(),key=at+'|'+(globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2));const entry={key,at,vehicle:'AGV-01',shipment,event,detail};logs.push(entry);if(logs.length>500){logs=logs.slice(-500);rebuildLogs()}else tree.insert(key,entry);persist();renderLogs()}
function rebuildLogs(){tree=new BPlusTree(5);logs.forEach(l=>tree.insert(l.key,l))}
function rebuildHeap(){heap=new FibonacciHeap();handles=new Map();for(const q of queue)handles.set(q.id,heap.insert(q,q.urgency))}
function metric(id,value){const e=$(id),next=String(value);if(e.textContent===next)return;e.textContent=next;e.classList.remove('metric-pulse');void e.offsetWidth;e.classList.add('metric-pulse')}
function updateMetrics(){metric('active-agv',(agv.running&&!agv.paused&&agv.path.length?'1':'0')+' / 1');metric('queued-count',queue.length);metric('completed-count',completed);metric('avg-route',completed?(totalDistance/completed).toFixed(1)+' cells':'—');const status=$('sim-status');status.dataset.mode=status.textContent;const total=agv.steps+agv.path.length,pct=agv.running?(total?Math.round(100*agv.steps/total):0):status.textContent==='Delivered'?100:0;$('trip-fill').style.width=pct+'%';$('trip-fill').parentElement.setAttribute('aria-valuenow',String(pct))}
function renderQueue(){const body=$('queue-rows');body.replaceChildren();const next=heap.peek();
  for(const q of [...queue].sort((a,b)=>a.urgency-b.urgency||queue.indexOf(a)-queue.indexOf(b))){let tr=node('tr');for(const v of [q.id,station(q.dest).name,q.urgency,q.payload,next===q?'Next to dispatch':'Queued'])tr.append(node('td',String(v)));const td=node('td'),b=node('button','Boost','secondary');b.disabled=q.urgency<=1;b.setAttribute('aria-label','Boost '+q.id);b.addEventListener('click',()=>{const key=q.urgency-1;heap.decreaseKey(handles.get(q.id),key);q.urgency=key;record('Priority updated','Urgency changed to '+key,q.id);persist();renderQueue()});td.append(b);tr.append(td);body.append(tr)}
  if(!queue.length){const row=node('tr'),cell=node('td','No shipments queued.');cell.colSpan=6;row.append(cell);body.append(row)}$('dispatch-next').disabled=!queue.length||(agv.running&&!demoLeg);$('dispatch').disabled=agv.running&&!demoLeg;updateMetrics()
}
function addOptions(id,excludeDepot=false){for(const s of stations.filter(s=>!excludeDepot||s.id!=='depot')){const option=node('option',s.name);option.value=s.id;$(id).append(option)}}
addOptions('destination');$('destination').value='a1';addOptions('ship-dest',true);
$('shipment-form').addEventListener('submit',e=>{e.preventDefault();const q={id:$('ship-id').value.trim(),dest:$('ship-dest').value,urgency:Number($('ship-urgency').value),payload:$('ship-payload').value.trim()};if(!validShipment(q)){notify('Enter a nonempty shipment ID, payload, destination and integer urgency 1–100.');return}if(queue.some(x=>x.id.toLowerCase()===q.id.toLowerCase())||agv.shipment?.id.toLowerCase()===q.id.toLowerCase()){notify('This shipment ID is already active.');return}queue.push(q);handles.set(q.id,heap.insert(q,q.urgency));record('Queued','Destination: '+station(q.dest).name,q.id);persist();renderQueue();$('ship-id').value='';$('ship-payload').value='';notify('Shipment added to the queue.')});
const map=$('warehouse'),cells=[];
for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const b=node('button','','cell'),idx=y*cols+x;b.type='button';b.tabIndex=idx===focusIndex?0:-1;b.dataset.x=x;b.dataset.y=y;b.addEventListener('click',()=>{focusIndex=idx;toggle(x,y)});b.addEventListener('keydown',e=>{const moves={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols};if(e.key in moves){e.preventDefault();let next=idx+moves[e.key];if(next>=0&&next<cells.length){cells[focusIndex].tabIndex=-1;focusIndex=next;cells[next].tabIndex=0;cells[next].focus()}}});cells.push(b);map.append(b)}
const marker=node('span','AGV','agv-marker');marker.setAttribute('aria-hidden','true');map.append(marker);
function positionMarker(){const c=cells[agv.y*cols+agv.x];if(!c)return;marker.style.left=(c.offsetLeft+2)+'px';marker.style.top=(c.offsetTop+2)+'px';marker.style.width=Math.max(0,c.offsetWidth-4)+'px';marker.style.height=Math.max(0,c.offsetHeight-4)+'px';marker.style.setProperty('--step-time',Math.max(60,Number($('speed').value)*.82)+'ms')}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(positionMarker).observe(map);else window.addEventListener('resize',positionMarker);
function renderMap(){const route=new Set(agv.path.map(p=>cellKey(p.x,p.y)));for(let i=0;i<cells.length;i++){const b=cells[i],x=i%cols,y=Math.floor(i/cols),k=cellKey(x,y),s=stations.find(v=>cellKey(v.x,v.y)===k),isAgv=agv.x===x&&agv.y===y;b.className='cell'+(route.has(k)?' route':'')+(blocked.has(k)?' blocked':'')+(s?' station':'')+(isAgv?' agv':'');b.textContent=isAgv?'AGV':s?.tag|| (blocked.has(k)?'×':'');b.tabIndex=i===focusIndex?0:-1;b.setAttribute('aria-label',(s?.name||'Cell '+(x+1)+', '+(y+1))+(blocked.has(k)?', blocked':'')+(isAgv?', vehicle':'')+(route.has(k)?', route':''));b.setAttribute('aria-pressed',String(blocked.has(k)))}positionMarker();updateMetrics()}
function toggle(x,y){const key=cellKey(x,y);if(stations.some(s=>s.x===x&&s.y===y)||agv.x===x&&agv.y===y){notify('Station and current AGV cells cannot be blocked.');return}if(blocked.has(key)){blocked.delete(key);record('Obstacle removed','Cell '+key)}else{blocked.add(key);record('Obstacle added','Cell '+key)}if(agv.running)replan();$('tsp-tour').textContent='Map changed. Recompute the round trip.';$('tsp-distance').textContent='Distance: —';$('tsp-stats').textContent='Expanded and pruned nodes: —';renderMap()}
function replan(){if(!agv.target)return;const result=dijkstra({cols,rows,blocked},agv,agv.target);agv.path=result.path.slice(1);agv.planned=result.distance;$('route-distance').textContent=Number.isFinite(result.distance)?'Remaining route: '+result.distance+' cells':'No route available';$('route-detail').textContent=Number.isFinite(result.distance)?'Visited '+result.visited+' grid cells; shortest reachable route shown.':'Blocked aisles prevent access. Remove an obstacle to resume.';$('sim-status').textContent=!Number.isFinite(result.distance)?'Waiting for a route':agv.paused?'Paused':'In transit';renderMap()}
function startMove(dest,q=null,isDemo=false){if(agv.running){notify('AGV is busy. Pause, finish, or reset before a new dispatch.');return false}const target=station(dest);if(!target)return false;const r=dijkstra({cols,rows,blocked},agv,target);if(!r.path.length){notify('Destination unreachable. Remove obstacles first.');return false}demoLeg=isDemo;agv.target=target;agv.shipment=q;agv.running=true;agv.paused=false;agv.steps=0;agv.path=r.path.slice(1);agv.planned=r.distance;record(isDemo?'Demo dispatched':'Dispatched','Destination '+target.name+'; '+r.distance+' planned cells');replan();$('pause').textContent='Pause';$('dispatch').disabled=true;renderQueue();if(!r.distance)finish();else loop();return true}
function finish(){const wasDemo=demoLeg;demoLeg=false;agv.running=false;agv.paused=false;agv.path=[];completed++;totalDistance+=agv.steps;record(wasDemo?'Demo delivered':'Delivered','Completed '+agv.target.name+' in '+agv.steps+' cells');$('sim-status').textContent='Delivered';$('route-distance').textContent='Completed route: '+agv.steps+' cells';$('route-detail').textContent='Vehicle is ready for another dispatch.';agv.shipment=null;agv.target=null;persist();$('dispatch').disabled=false;renderMap();renderQueue();if(!wasDemo)notify('Nice! Delivery completed.');scheduleAuto(1100)}
function loop(){clearTimeout(timer);if(!agv.running)return;timer=setTimeout(()=>{if(agv.running&&!agv.paused&&!document.hidden&&agv.path.length){const next=agv.path.shift();if(blocked.has(cellKey(next.x,next.y))){replan()}else{agv.x=next.x;agv.y=next.y;agv.steps++;$('route-distance').textContent='Remaining route: '+agv.path.length+' cells';renderMap();if(agv.x===agv.target.x&&agv.y===agv.target.y){finish();return}}}loop()},Number($('speed').value))}
$('dispatch').onclick=()=>{takeOver();startMove($('destination').value)};
$('dispatch-next').onclick=()=>{if(agv.running&&!demoLeg)return;takeOver();const q=heap.peek();if(!q||agv.running)return;const target=station(q.dest);if(!dijkstra({cols,rows,blocked},agv,target).path.length){notify('Highest-priority destination is unreachable; shipment remains queued.');return}heap.extractMin();handles.delete(q.id);queue=queue.filter(x=>x!==q);startMove(q.dest,q);renderQueue()};
$('pause').onclick=()=>{if(!agv.running){if(autoRun){setAuto(false);notify('Autopilot paused. Start it whenever you’re ready.')}else notify('No active delivery yet.');return}agv.paused=!agv.paused;$('pause').textContent=agv.paused?'Resume':'Pause';record(agv.paused?'Paused':'Resumed','Vehicle movement '+(agv.paused?'paused':'resumed'));replan()};
$('reset').onclick=()=>{setAuto(false);demoLeg=false;clearTimeout(timer);if(agv.shipment){queue.push(agv.shipment);rebuildHeap();record('Requeued','Active shipment returned to queue on map reset.',agv.shipment.id)}else if(agv.running)record('Cancelled','Manual dispatch cancelled by map reset.');agv={x:1,y:1,target:null,path:[],running:false,paused:false,shipment:null,steps:0,planned:0};blocked=new Set(stockBlocks);$('dispatch').disabled=false;$('pause').textContent='Pause';$('sim-status').textContent='Ready';$('route-distance').textContent='Route: not dispatched';$('route-detail').textContent='Click a free map cell to add or remove an obstacle.';$('tsp-tour').textContent='Map reset. Recompute the round trip.';$('tsp-distance').textContent='Distance: —';$('tsp-stats').textContent='Expanded and pruned nodes: —';persist();renderMap();renderQueue()};
function pack(){const cap=Number($('capacity').value),r=knapsack(cargo,cap);$('capacity-label').textContent=cap+' kg';$('packed-weight').textContent=r.weight+' / '+cap+' kg';$('packed-value').textContent=r.value+' pts';const list=$('cargo-items');list.replaceChildren();for(const item of cargo){const selected=r.selected.includes(item),li=node('li',undefined,selected?'selected':'');li.append(node('span',item.name+' · '+item.weight+' kg'),node('span',(selected?'Selected · ':'')+item.value+' pts'));list.append(li)}}
$('capacity').addEventListener('input',pack);$('pack').onclick=pack;
for(const s of stations.slice(1)){const label=node('label'),c=node('input');c.type='checkbox';c.value=s.id;c.checked=true;label.append(c,document.createTextNode(s.name));$('tsp-stops').append(label)}
$('tsp-stops').addEventListener('change',()=>{$('tsp-tour').textContent='Stops changed. Recompute the round trip.';$('tsp-distance').textContent='Distance: —';$('tsp-stats').textContent='Expanded and pruned nodes: —'});
$('tsp-run').onclick=()=>{const selected=[stations[0],...[...$('tsp-stops').querySelectorAll('input:checked')].map(c=>station(c.value))];if(selected.length<2){notify('Select at least one delivery station.');return}const matrix=selected.map(a=>selected.map(b=>dijkstra({cols,rows,blocked},a,b).distance));const r=tspBranchBound(matrix);$('tsp-tour').textContent=r.tour.length?r.tour.map(i=>selected[i].name).join(' → '):'No closed tour reaches all selected stations.';$('tsp-distance').textContent='Distance: '+(Number.isFinite(r.distance)?r.distance+' grid cells':'unreachable');$('tsp-stats').textContent='Expanded: '+r.expanded+' · Pruned: '+r.pruned+' · Complete tours: '+r.completed;record('Tour calculated',Number.isFinite(r.distance)?r.distance+' cells':'Unreachable selected stops','—')};
function filteredLogs(){const from=$('from').value,to=$('to').value;if((from&&!Number.isFinite(Date.parse(from)))||(to&&!Number.isFinite(Date.parse(to))))return [];const lo=from?new Date(from).toISOString():'',hi=to?new Date(new Date(to).getTime()+59999).toISOString()+'|\uffff':'\uffff',q=$('search').value.trim().toLowerCase();return tree.range(lo,hi).filter(l=>!q||[l.vehicle,l.shipment,l.event,l.detail].some(v=>v.toLowerCase().includes(q))).reverse()}
function renderLogs(){const body=$('log-rows');body.replaceChildren();for(const l of filteredLogs()){const tr=node('tr');for(const val of [new Date(l.at).toLocaleString(),l.vehicle,l.shipment,l.event,l.detail])tr.append(node('td',val));body.append(tr)}if(!body.children.length){const tr=node('tr'),td=node('td','No matching simulation events.');td.colSpan=5;tr.append(td);body.append(tr)}}
for(const id of ['search','from','to'])$(id).addEventListener('input',renderLogs);
$('clear-filter').onclick=()=>{for(const id of ['search','from','to'])$(id).value='';renderLogs()};
function csvValue(v){v=String(v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'}
$('csv').onclick=()=>{const rows=[['Timestamp','Vehicle','Shipment','Event','Details'],...filteredLogs().map(l=>[l.at,l.vehicle,l.shipment,l.event,l.detail])];const blob=new Blob([rows.map(r=>r.map(csvValue).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=node('a');a.href=url;a.download='itcs-simulation-logs.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('clear-data').onclick=()=>{if(!confirm('Clear the local queue, logs and metrics for this browser?'))return;clearTimeout(timer);agv.shipment=null;agv.running=false;queue=initialQueue.map(q=>({...q}));logs=[];completed=totalDistance=0;rebuildHeap();rebuildLogs();try{localStorage.removeItem(STORAGE)}catch{}$('reset').click();renderLogs();persist();notify('Local simulation data reset.')};
rebuildHeap();rebuildLogs();renderMap();renderQueue();renderLogs();pack();refreshAuto();scheduleAuto(1200);

/* Automatic sample trips are independent of the user's dispatch queue. */
function refreshAuto(){
  const btn=$('auto-toggle');btn.setAttribute('aria-pressed',String(autoRun));btn.textContent=autoRun?'Stop':'Start';
  $('auto-label').textContent=autoRun?'Demo is on':'Manual mode';
}
function setAuto(on){
  autoRun=on;clearTimeout(autoTimer);
  try{localStorage.setItem('itcs-autopilot',on?'on':'off')}catch{}
  refreshAuto();if(on){if(agv.running&&demoLeg&&agv.paused){agv.paused=false;$('pause').textContent='Pause';replan()}scheduleAuto(200)}
}
function scheduleAuto(delay=1100){
  clearTimeout(autoTimer);if(!autoRun||agv.running||document.hidden)return;
  autoTimer=setTimeout(runDemo,delay);
}
function runDemo(){
  if(!autoRun||agv.running||document.hidden)return;
  for(let i=0;i<stations.length;i++){
    const dest=stations[demoIndex++%stations.length];
    if(dest.x===agv.x&&dest.y===agv.y)continue;
    if(dijkstra({cols,rows,blocked},agv,dest).path.length){refreshAuto();startMove(dest.id,null,true);return}
  }
  $('auto-label').textContent='Waiting for a clear path';scheduleAuto(2500)
}
function takeOver(){
  setAuto(false);
  if(!demoLeg||!agv.running)return;
  clearTimeout(timer);demoLeg=false;agv.running=false;agv.paused=false;
  agv.target=null;agv.path=[];agv.shipment=null;
  $('pause').textContent='Pause';$('sim-status').textContent='Ready';
  $('route-distance').textContent='Ready for your route';$('route-detail').textContent='Pick a station and send the robot.';
  renderMap();renderQueue();persist()
}
$('auto-toggle').onclick=()=>{
  if(autoRun){takeOver();notify('Autopilot off. You’re in control.')}
  else{setAuto(true);notify('Autopilot on. Watch the robot pick sample routes.')}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(autoTimer);else scheduleAuto(250)});
prefersQuiet.addEventListener?.('change',event=>{if(event.matches&&autoRun)takeOver()});
/* Motion never blocks interaction or replaces the actual simulation state. */
document.addEventListener('click',e=>{
  const b=e.target.closest('button:not(.cell),a.button');if(!b||b.disabled||prefersQuiet.matches)return;
  const box=b.getBoundingClientRect(),r=node('span','','ripple');r.setAttribute('aria-hidden','true');
  if(e.detail){r.style.setProperty('--rx',(e.clientX-box.left)+'px');r.style.setProperty('--ry',(e.clientY-box.top)+'px')}
  b.append(r);setTimeout(()=>r.remove(),650)
},true);
if('IntersectionObserver' in window&&!prefersQuiet.matches){
  const obs=new IntersectionObserver(entries=>{entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('reveal-in');obs.unobserve(e.target)}})},{threshold:.12});
  document.querySelectorAll('.hero>*,.panel').forEach(el=>obs.observe(el))
}
const links=[...document.querySelectorAll('nav a')];
let scrollScheduled=false;
function highlightNav(){
  scrollScheduled=false;let current=null;
  for(const a of links){const section=document.querySelector(a.hash);if(section&&section.getBoundingClientRect().top<175)current=a}
  links.forEach(a=>{a.classList.toggle('current',a===current);if(a===current)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')})
}
window.addEventListener('scroll',()=>{if(!scrollScheduled){scrollScheduled=true;requestAnimationFrame(highlightNav)}},{passive:true});highlightNav();
