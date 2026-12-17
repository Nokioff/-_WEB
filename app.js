const $=s=>document.querySelector(s);
const code=$('#code'), out=$('#output'), robotCanvas=$('#robotCanvas'), rctx=robotCanvas.getContext('2d'), drawCanvas=$('#drawCanvas'), dctx=drawCanvas.getContext('2d');
let robot={x:2,y:2,dir:1,painted:new Set(),walls:new Set(),size:12}, drawing={x:0,y:0,pen:true,lines:[]}, stepQueue=[], running=false, fontSize=14, undoStack=[], redoStack=[];
const sample=code.value;
function key(x,y){return `${x},${y}`}
function log(s){out.textContent+=(out.textContent?'\n':'')+s;out.scrollTop=out.scrollHeight}
function setStatus(s){$('#statusText').textContent=s;$('#runStatus').textContent=s}
function toast(s){const t=$('#toast');t.textContent=s;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),1800)}
function updateLines(){const n=code.value.split('\n').length;$('#lineNumbers').innerHTML=Array.from({length:n},(_,i)=>i+1).join('<br>')}
function renderRobot(){
 const w=robotCanvas.width,h=robotCanvas.height,cols=12,rows=9,cw=w/cols,ch=h/rows;
 rctx.clearRect(0,0,w,h);rctx.fillStyle='#d9edc9';rctx.fillRect(0,0,w,h);
 for(let x=0;x<cols;x++)for(let y=0;y<rows;y++){rctx.strokeStyle='#e3bd45';rctx.lineWidth=1;rctx.strokeRect(x*cw,y*ch,cw,ch);if(robot.painted.has(key(x,y))){rctx.fillStyle='#66a84e';rctx.fillRect(x*cw+2,y*ch+2,cw-4,ch-4)}}
 for(const wall of robot.walls){const [x,y,side]=wall.split(',').map(Number);rctx.strokeStyle='#343d46';rctx.lineWidth=5;rctx.beginPath();if(side===0){rctx.moveTo(x*cw,y*ch);rctx.lineTo((x+1)*cw,y*ch)}if(side===1){rctx.moveTo((x+1)*cw,y*ch);rctx.lineTo((x+1)*cw,(y+1)*ch)}if(side===2){rctx.moveTo(x*cw,(y+1)*ch);rctx.lineTo((x+1)*cw,(y+1)*ch)}if(side===3){rctx.moveTo(x*cw,y*ch);rctx.lineTo(x*cw,(y+1)*ch)}rctx.stroke()}
 const cx=(robot.x+.5)*cw,cy=(robot.y+.5)*ch;rctx.save();rctx.translate(cx,cy);rctx.rotate(robot.dir*Math.PI/2);rctx.fillStyle='#65717d';rctx.beginPath();rctx.moveTo(0,-ch*.34);rctx.lineTo(cw*.28,ch*.25);rctx.lineTo(-cw*.28,ch*.25);rctx.closePath();rctx.fill();rctx.strokeStyle='#26313b';rctx.lineWidth=2;rctx.stroke();rctx.restore();
}
function renderDrawing(){const w=drawCanvas.width,h=drawCanvas.height;dctx.fillStyle='#fbfcf8';dctx.fillRect(0,0,w,h);dctx.strokeStyle='#e1e6dc';dctx.lineWidth=1;for(let x=0;x<w;x+=30){dctx.beginPath();dctx.moveTo(x,0);dctx.lineTo(x,h);dctx.stroke()}for(let y=0;y<h;y+=30){dctx.beginPath();dctx.moveTo(0,y);dctx.lineTo(w,y);dctx.stroke()}dctx.strokeStyle='#8c9aaa';dctx.beginPath();dctx.moveTo(w/2,0);dctx.lineTo(w/2,h);dctx.moveTo(0,h/2);dctx.lineTo(w,h/2);dctx.stroke();dctx.strokeStyle='#1766aa';dctx.lineWidth=2;for(const l of drawing.lines){dctx.beginPath();dctx.moveTo(w/2+l[0]*12,h/2-l[1]*12);dctx.lineTo(w/2+l[2]*12,h/2-l[3]*12);dctx.stroke()}}
function resetRobot(){robot={x:2,y:2,dir:1,painted:new Set(),walls:new Set(),size:12};renderRobot();$('#robotState').textContent='Готов'}
function move(dir){let nx=robot.x,ny=robot.y;if(dir==='up')ny--;if(dir==='down')ny++;if(dir==='left')nx--;if(dir==='right')nx++;if(nx<0||ny<0||nx>=12||ny>=9){log('Ошибка: Робот вышел за границу поля.');return false}robot.x=nx;robot.y=ny;robot.dir=({up:0,right:1,down:2,left:3})[dir];renderRobot();return true}
function clean(s){return s.replace(/\\s+/g,' ').trim().toLowerCase()}
function expr(s,vars){s=s.replace(/цел\\s+/g,'').replace(/вещественное\\s+/g,'').replace(/mod/gi,'%').replace(/div/gi,'/');for(const [k,v] of Object.entries(vars))s=s.replace(new RegExp('\\b'+k+'\\b','gi'),String(v));if(!/^[\\d\\s()+\-*/%.<>=!&|]+$/.test(s))throw Error('Не удалось вычислить выражение: '+s);return Function('"use strict";return ('+s+')')()}
function compile(src){let lines=src.split(/\r?\n/).map((s,i)=>({s:s.replace(/#.*/,'').trim(),n:i+1})).filter(x=>x.s);let p=0;function block(stop=[]){let a=[];while(p<lines.length&&!stop.some(x=>clean(lines[p].s).startsWith(x))){let l=lines[p++],s=clean(l.s);if(s==='алг'||s==='нач'||s==='кон'||s.startsWith('использовать'))continue;
 if(s.startsWith('нц ')){let m=s.match(/^нц\s+(.+?)\s+раз$/);if(!m)throw Error(`Строка ${l.n}: поддерживается форма «нц N раз»`);let body=block(['кц']);if(p<lines.length)p++;a.push({t:'loop',count:m[1],body,n:l.n});continue}
 if(s.startsWith('если ')){let m=s.match(/^если\s+(.+?)\s+то$/);if(!m)throw Error(`Строка ${l.n}: ожидается «если ... то»`);let yes=block(['иначе','все']);let no=[];if(p<lines.length&&clean(lines[p].s).startsWith('иначе')){p++;no=block(['все'])}if(p<lines.length)p++;a.push({t:'if',cond:m[1],yes,no,n:l.n});continue}
 if(s==='иначе'||s==='кц'||s==='все')break;
 a.push({t:'line',s:l.s,n:l.n});
 }return a}return block()}
function execute(source,oneStep=false){let ast;try{ast=compile(source)}catch(e){log('Ошибка синтаксиса: '+e.message);return}let vars={};let steps=[];function flatten(nodes){for(const node of nodes){if(node.t==='loop'){let n=Number(expr(node.count,vars));if(!Number.isFinite(n)||n<0||n>10000)throw Error('Недопустимое число повторений');for(let i=0;i<n;i++)flatten(node.body)}else if(node.t==='if')flatten(expr(node.cond,vars)?node.yes:node.no);else steps.push(node)}}try{flatten(ast)}catch(e){log('Ошибка: '+e.message);return}stepQueue=steps.map(x=>({...x,vars:{...vars}}));if(oneStep){runOne();return}running=true;$('#robotState').textContent='Выполнение';setStatus('Выполняется');let i=0;function tick(){if(!running)return;if(i>=steps.length){running=false;$('#robotState').textContent='Готов';setStatus('Выполнено');return}try{runLine(steps[i++],vars)}catch(e){log('Строка '+(steps[i-1]?.n||'?')+': '+e.message);running=false;setStatus('Ошибка');return}setTimeout(tick,120)}tick()}
function runLine(node,vars){let s=clean(node.s);let m;if((m=s.match(/^(?:цел|вещ|лог|лит)\\s+([а-яёa-z_]\w*)\s*:=\s*(.+)$/i))){vars[m[1]]=expr(m[2],vars);return}if((m=s.match(/^([а-яёa-z_]\w*)\s*:=\s*(.+)$/i))){vars[m[1]]=expr(m[2],vars);return}
 if(s==='вверх'||s==='вниз'||s==='влево'||s==='вправо'){if(!move(({вверх:'up',вниз:'down',влево:'left',вправо:'right'})[s]))throw Error('Столкновение с границей поля');return}
 if(s==='закрасить'){robot.painted.add(key(robot.x,robot.y));renderRobot();return}if(s==='очистить'){robot.painted.delete(key(robot.x,robot.y));renderRobot();return}
 if(s.startsWith('вывод ')){let v=s.slice(6).replace(/,\\s*нс$/,'');let parts=v.split(',').map(x=>{x=x.trim();if(/^".*"$/.test(x))return x.slice(1,-1);try{return expr(x,vars)}catch{return x}});log(parts.join(''));return}
 if(s.startsWith('опустить перо')){drawing.pen=true;return}if(s.startsWith('поднять перо')){drawing.pen=false;return}
 if((m=s.match(/^сместиться на вектор\s*\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/))){let nx=drawing.x+Number(m[1]),ny=drawing.y+Number(m[2]);if(drawing.pen)drawing.lines.push([drawing.x,drawing.y,nx,ny]);drawing.x=nx;drawing.y=ny;renderDrawing();return}
 if(s==='кон'||s==='нач'||s==='алг')return;
 throw Error('Неизвестная или пока не поддерживаемая команда: '+node.s)}
function runOne(){if(!stepQueue.length){setStatus('Нет следующих команд');return}const n=stepQueue.shift();try{runLine(n,{}) ;log('Шаг: '+n.s);setStatus('Шаг выполнен')}catch(e){log('Ошибка: '+e.message);setStatus('Ошибка')}}
function start(){out.textContent='';drawing={x:0,y:0,pen:true,lines:[]};renderDrawing();execute(code.value)}
function save(){const blob=new Blob([code.value],{type:'text/plain;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='program.kum';a.click();URL.revokeObjectURL(a.href);toast('Файл program.kum сохранён')}
function openFile(file){const r=new FileReader();r.onload=()=>{code.value=r.result;updateLines();$('#windowTitle').textContent=file.name+' — КуМир Web';toast('Файл открыт')};r.readAsText(file)}
code.addEventListener('input',()=>{updateLines();$('#cursorPos').textContent=`Строка ${code.value.slice(0,code.selectionStart).split('\n').length}, столбец ${code.selectionStart-code.value.lastIndexOf('\n',code.selectionStart-1)}`});
code.addEventListener('scroll',()=>$('#lineNumbers').scrollTop=code.scrollTop);
$('#runBtn').onclick=start;$('#stepBtn').onclick=()=>execute(code.value,true);$('#stopBtn').onclick=()=>{running=false;setStatus('Остановлено');$('#robotState').textContent='Остановлен'};
$('#saveBtn').onclick=save;$('#openBtn').onclick=()=>$('#fileInput').click();$('#fileInput').onchange=e=>e.target.files[0]&&openFile(e.target.files[0]);
$('#newBtn').onclick=()=>{if(code.value.trim()&&!confirm('Создать новую программу?'))return;code.value='алг\nнач\n  \nкон';updateLines();$('#windowTitle').textContent='Новая программа — КуМир Web';out.textContent='Новая программа.'};
$('#clearOutput').onclick=()=>out.textContent='';$('#resetRobot').onclick=resetRobot;$('#clearDrawing').onclick=()=>{drawing={x:0,y:0,pen:true,lines:[]};renderDrawing()};
$('#robotTabBtn').onclick=()=>{$('#robotPanel').classList.remove('hidden');$('#drawPanel').classList.add('hidden')};$('#drawTabBtn').onclick=()=>{$('#robotPanel').classList.add('hidden');$('#drawPanel').classList.remove('hidden')};
$('#fontUp').onclick=()=>{fontSize=Math.min(22,fontSize+1);code.style.fontSize=fontSize+'px'};$('#fontDown').onclick=()=>{fontSize=Math.max(10,fontSize-1);code.style.fontSize=fontSize+'px'};
document.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{const v=b.dataset.move;if(v==='paint'){robot.painted.add(key(robot.x,robot.y));renderRobot()}else move(v)});
robotCanvas.addEventListener('click',e=>{const r=robotCanvas.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)/r.width*12),y=Math.floor((e.clientY-r.top)/r.height*9);robot.painted.has(key(x,y))?robot.painted.delete(key(x,y)):robot.painted.add(key(x,y));renderRobot()});
robotCanvas.addEventListener('dblclick',e=>{const r=robotCanvas.getBoundingClientRect();robot.x=Math.floor((e.clientX-r.left)/r.width*12);robot.y=Math.floor((e.clientY-r.top)/r.height*9);renderRobot()});
$('#editWorld').onclick=()=>toast('Редактор стен — следующий этап разработки');
document.querySelectorAll('[data-menu]').forEach(b=>b.onclick=()=>{const name=b.dataset.menu;if(name==='Выполнение')start();else if(name==='Программа')toast('Используйте кнопки создания, открытия и сохранения');else if(name==='Робот')$('#robotTabBtn').click();else if(name==='Чертёжник')$('#drawTabBtn').click();else if(name==='Инфо')alert('КуМир Web — учебная браузерная реализация. Поддержка языка пока неполная.');else toast('Раздел «'+name+'» будет расширен')});
document.addEventListener('keydown',e=>{if(e.key==='F9'){e.preventDefault();start()}if(e.key==='F8'){e.preventDefault();execute(code.value,true)}if(e.key==='Escape'){running=false;setStatus('Остановлено')}if(e.ctrlKey&&e.key.toLowerCase()==='s'){e.preventDefault();save()}if(e.ctrlKey&&e.key.toLowerCase()==='o'){e.preventDefault();$('#fileInput').click()}if(e.ctrlKey&&e.key.toLowerCase()==='n'){e.preventDefault();$('#newBtn').click()}});
updateLines();renderRobot();renderDrawing();
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
