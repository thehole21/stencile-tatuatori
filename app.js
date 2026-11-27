const {createElement:h,useEffect,useState,useRef}=React;
const modes=[['line','Fine line','Contorni sottili e continui'],['shade','Mappa tonale','Guide tratteggiate fitte'],['black','Blackwork','Profili delle masse scure']];
function sample(){
 const c=document.createElement('canvas');c.width=720;c.height=780;
 const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,720,780);
 g.translate(360,285);g.strokeStyle='#282527';g.lineCap='round';g.lineWidth=4;
 function curve(points){g.beginPath();g.moveTo(...points[0]);for(const p of points.slice(1))g.bezierCurveTo(...p);g.stroke();}
 curve([[0,26],[20,140,-90,280,-80,408]]);
 for(const [x,y,k,rot] of [[-48,266,1,-.65],[-70,331,-.78,-.34],[2,115,-.65,.2]]){
  g.save();g.translate(x,y);g.scale(k,Math.abs(k));g.rotate(rot);
  curve([[0,0],[42,-89,116,-94,150,-101],[119,-45,63,2,0,0]]);
  curve([[0,0],[55,-40,98,-72,150,-101]]);
  for(let j=1;j<6;j++){const a=j*21,b=-j*15;curve([[a,b],[a+6,b-10,a+6,b-16,a+10,b-23]]);}
  g.restore();
 }
 for(let ring=0;ring<4;ring++){
  const count=9-ring,r=170-ring*35;
  for(let j=0;j<count;j++){g.save();g.rotate(j*2*Math.PI/count+ring*.35);
   g.beginPath();g.moveTo(-.25*r,-.18*r);g.bezierCurveTo(-.96*r,-.45*r,-.66*r,-1.35*r,-.18*r,-1.14*r);
   g.bezierCurveTo(.22*r,-1.41*r,.78*r,-.80*r,.22*r,-.16*r);g.fillStyle='white';g.fill();g.stroke();
   g.lineWidth=1.5;curve([[-.52*r,-.86*r],[-.5*r,-1.08*r,-.3*r,-1.1*r,-.18*r,-1.02*r]]);
   g.restore();
  }
 }
 g.beginPath();g.arc(0,0,14,0,Math.PI*2);g.fillStyle='#282527';g.fill();
 return c;
}
function App(){
 const [src,setSrc]=useState(()=>({canvas:sample(),name:'Peonia · esempio'}));
 const [mode,M]=useState('line'),[detail,D]=useState(55),[weight,W]=useState(3),[mirror,F]=useState(false);
 const [view,V]=useState('Stencil'),[result,R]=useState(null),[msg,E]=useState(''),[offline,O]=useState(false),[drag,G]=useState(false),[loading,L]=useState(false);
 const file=useRef(),display=useRef(),serial=useRef(0);
 const [regions,setRegions]=useState([]),[selecting,select]=useState(false);
 const overlay=useRef(), gesture=useRef(null);
 function trace(ctx,points){
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
  ctx.closePath();
 }
 function drawSelection(){
  const c=overlay.current;if(!c)return;
  const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);
  if(!selecting)return;
  g.save();if(mirror){g.translate(c.width,0);g.scale(-1,1);}
  g.strokeStyle='#008956';g.fillStyle='rgba(15,178,113,.17)';
  g.lineWidth=2*c.width/Math.max(1,c.getBoundingClientRect().width);
  for(const path of [...regions,gesture.current?.points].filter(Boolean)){
   trace(g,path);g.fill('evenodd');g.stroke();
  }
  g.restore();
 }
 useEffect(drawSelection,[regions,selecting,mirror,src]);
 function point(e){
  const rect=e.currentTarget.getBoundingClientRect();
  const x=Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width));
  return [(mirror?1-x:x)*src.canvas.width,Math.min(1,Math.max(0,(e.clientY-rect.top)/rect.height))*src.canvas.height];
 }
 function begin(e){
  if(gesture.current||e.button!==0)return;
  e.currentTarget.setPointerCapture(e.pointerId);
  gesture.current={id:e.pointerId,points:[point(e)]};drawSelection();
 }
 function move(e){
  if(gesture.current?.id!==e.pointerId)return;
  gesture.current.points.push(point(e));drawSelection();
 }
 function finish(e){
  if(gesture.current?.id!==e.pointerId)return;
  const path=gesture.current.points;path.push(point(e));gesture.current=null;
  if(new Set(path.map(p=>p.join(','))).size>=3)setRegions(prev=>[...prev,path]);
  drawSelection();
 }
 function cancel(e){if(gesture.current?.id===e.pointerId){gesture.current=null;drawSelection();}}
 const [erasing,erase]=useState(false),[size,brush]=useState(24),[strokes,edit]=useState([]);
 const active=useRef(null);
 function wipe(g,s){
  g.fillStyle=g.strokeStyle='white';g.lineWidth=s.width;g.lineCap=g.lineJoin='round';
  const [x,y]=s.points[0];g.beginPath();g.arc(x,y,s.width/2,0,2*Math.PI);g.fill();
  g.beginPath();g.moveTo(x,y);for(const p of s.points)g.lineTo(...p);g.stroke();
 }
 function rubber(e){
  const el=e.currentTarget;
  if(e.type==='pointerdown'){
   if(active.current||e.button!==0)return;
   el.setPointerCapture(e.pointerId);active.current={id:e.pointerId,width:size,points:[]};
  }
  const s=active.current;if(!s||s.id!==e.pointerId)return;
  const p=point(e),last=s.points.at(-1)||p;s.points.push(p);
  const g=el.getContext('2d');g.save();if(mirror){g.translate(el.width,0);g.scale(-1,1);}
  wipe(g,{width:s.width,points:[last,p]});g.restore();
  if(e.type==='pointerup'){active.current=null;edit(prev=>[...prev,s]);}
 }
 function resetBrush(){active.current=null;const c=overlay.current;if(c)c.getContext('2d').clearRect(0,0,c.width,c.height);}
 useEffect(()=>{if(erasing)resetBrush();},[strokes,erasing,mirror]);
 const masked=React.useMemo(()=>{
  if(result?.src!==src)return null;
  if(!regions.length)return result.canvas;
  const c=document.createElement('canvas');c.width=src.canvas.width;c.height=src.canvas.height;
  const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
  for(const path of regions){g.save();trace(g,path);g.clip('evenodd');g.drawImage(result.canvas,0,0);g.restore();}
  return c;
 },[result,src,regions]);
 const selected=React.useMemo(()=>{
  if(!masked||!strokes.length)return masked;
  const c=document.createElement('canvas');paint(c,masked,false);
  for(const stroke of strokes)wipe(c.getContext('2d'),stroke);
  return c;
 },[masked,strokes]);
 const settingsKey=[mode,detail,weight].join('-');
 const ready=result?.src===src&&result.key===settingsKey&&!loading;
 useEffect(()=>{if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(()=>O(true)).catch(()=>O(false));},[]);
 useEffect(()=>{
  let worker;const timer=setTimeout(()=>{
   try{worker=new Worker('/worker.js',{type:'module'});
   const c=src.canvas,pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   worker.onmessage=({data})=>{const out=document.createElement('canvas');out.width=c.width;out.height=c.height;out.getContext('2d').putImageData(new ImageData(data,c.width,c.height),0,0);R({canvas:out,key:settingsKey,src});worker.terminate();};
   worker.onerror=()=>E('Elaborazione interrotta. Prova una foto più piccola.');
   worker.postMessage({pixels,w:c.width,h:c.height,settings:{mode,detail,weight:[.35,.65,1,1.25,1.5,1.75,2,2.35,2.7,3.1,3.55,4][weight-1]}},[pixels.buffer]);}
   catch{E('Impossibile elaborare la foto in questo browser.');}
  },100);return()=>{clearTimeout(timer);worker?.terminate();};
 },[src,mode,detail,weight]);
 function paint(c,source,flip){c.width=source.width;c.height=source.height;const g=c.getContext('2d');if(flip){g.translate(c.width,0);g.scale(-1,1);}g.drawImage(source,0,0);}
 useEffect(()=>{const c=selecting||view==='Originale'?src.canvas:selected;if(c)paint(display.current,c,mirror);else display.current.width=1; if(!selecting&&view==='Overlay'&&selected){const g=display.current.getContext('2d');g.globalCompositeOperation='lighten';g.fillStyle='#008753';g.fillRect(0,0,c.width,c.height);g.globalCompositeOperation='multiply';g.save();if(mirror){g.translate(c.width,0);g.scale(-1,1);}g.drawImage(src.canvas,0,0);g.restore();g.globalCompositeOperation='source-over';}},[view,src,selected,mirror,selecting]);
 async function open(f){
  if(!f)return;const id=++serial.current;L(true);E('');const url=URL.createObjectURL(f);
  try{const im=new Image();im.src=url;await im.decode();if(id!==serial.current)return;
   const s=Math.min(1,2048/Math.max(im.width,im.height)),c=document.createElement('canvas');
   c.width=Math.max(1,Math.round(im.width*s));c.height=Math.max(1,Math.round(im.height*s));
   const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);
   resetBrush();edit([]);erase(false);gesture.current=null;setRegions([]);select(false);setSrc({canvas:c,name:f.name});V('Stencil');
  }catch{if(id===serial.current)E('Foto illeggibile. Scegli un file JPG, PNG o WebP.');}
  finally{URL.revokeObjectURL(url);if(id===serial.current)L(false);}
 }
 function save(){if(!ready)return;const c=document.createElement('canvas');paint(c,selected,mirror);c.toBlob(blob=>{if(!blob){E('Esportazione non riuscita.');return;}const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=src.name.replace(/\.[^.]+$/,'')+'-stencil.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);});}
 const btn=(label,fn,props={})=>h('button',{onClick:fn,...props},label);
 const range=(label,value,fn,min,max)=>h('label',{className:'range'},h('span',null,label,h('output',null,value)),h('input',{type:'range',min,max,value,onChange:e=>fn(+e.target.value)}));
 return h(React.Fragment,null,
 h('header',null,h('div',{className:'brand'},h('img',{src:'/mark.svg',alt:''}),'Inkline'),h('span',{className:'status'},'●  '+(offline?'Pronto offline':'Studio locale'))),
 h('main',null,h('div',{className:'intro'},h('div',null,h('h1',null,'Studio stencil'),h('p',null,'Dalla fotografia al disegno da trasferire.')),btn('↑  Importa foto',()=>file.current.click(),{className:'dark'})),
 h('input',{ref:file,type:'file',accept:'image/*',hidden:true,onChange:e=>{open(e.target.files[0]);e.target.value='';}}),
 h('div',{className:'layout'},h('section',{className:'preview',onDragOver:e=>{e.preventDefault();G(true);},onDragLeave:()=>G(false),onDrop:e=>{e.preventDefault();G(false);open(e.dataTransfer.files[0]);}},
 h('div',{className:'bar'},h('b',null,'Anteprima'),h('div',{className:'tabs'},...['Originale','Overlay','Stencil'].map(t=>btn(t,()=>{erase(false);select(false);V(t)},{key:t,'aria-pressed':!selecting&&view===t})))),
 h('div',{className:'board'+(drag?' dragging':'')},h('canvas',{ref:display,'aria-label':'Anteprima '+view}),selecting&&h('canvas',{ref:overlay,width:src.canvas.width,height:src.canvas.height,className:'lasso',onPointerDown:begin,onPointerMove:move,onPointerUp:finish,onPointerCancel:cancel,onLostPointerCapture:cancel,'aria-label':'Disegna una zona sulla foto'}),erasing&&h('canvas',{key:'rubber',ref:overlay,width:src.canvas.width,height:src.canvas.height,className:'lasso',onPointerDown:rubber,onPointerMove:rubber,onPointerUp:rubber,onPointerCancel:resetBrush,onLostPointerCapture:()=>{if(active.current)resetBrush()},'aria-label':'Cancella tratti dello stencil'}),drag&&h('strong',null,'Rilascia la foto')),
 h('div',{className:'region-tools'},btn(erasing?'Fine gomma':'Gomma',()=>{select(false);V('Stencil');erase(!erasing)},{disabled:!ready,'aria-pressed':erasing}),erasing&&range('Diametro gomma (px)',size,brush,2,120),strokes.length>0&&btn('Annulla gomma',()=>edit(strokes.slice(0,-1))),btn(selecting?'Fine selezione':'Seleziona a mano libera',()=>{erase(false);gesture.current=null;select(!selecting);V('Stencil')},{'aria-pressed':selecting}),regions.length>0&&btn('Annulla ultima zona',()=>setRegions(regions.slice(0,-1))),regions.length>0&&btn('Immagine intera',()=>setRegions([])),selecting&&h('small',null,'Traccia il contorno con penna, dito o mouse. Puoi aggiungere più zone.')),
 h('footer',null,h('span',null,src.name),h('span',null,src.canvas.width+' × '+src.canvas.height+' px'))),
 h('aside',null,h('h2',null,'Impostazioni'),h('h3',null,'Metodo di generazione'),
 ...modes.map(([id,title,sub],i)=>btn(h(React.Fragment,null,h('i',null,['〰','≋','◐'][i]),h('span',null,h('b',null,title),h('small',null,sub)),h('em',null,mode===id?'●':'○')),()=>M(id),{key:id,className:'mode','aria-pressed':mode===id})),
 range('Livello di dettaglio',detail,D,0,100),range('Spessore del tratto',weight,W,1,12),
 h('label',{className:'flip'},'Specchia per il transfer',h('input',{type:'checkbox',checked:mirror,onChange:e=>F(e.target.checked)})),
 btn(ready?'↓  Esporta PNG':'Elaborazione…',save,{className:'export',disabled:!ready}),msg&&h('p',{role:'alert'},msg)))));
}
ReactDOM.createRoot(document.getElementById('root')).render(h(App));
