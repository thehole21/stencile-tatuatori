// Recover short interruptions only when both ends face each other and
// the source image supports a contour inside the gap.
function connectEnds(ink, gray, magnitude, w, h, weak){
 const limit=Math.max(4,Math.min(10,Math.round(Math.min(w,h)/125)));
 const offsets=[-w-1,-w,-w+1,-1,1,w-1,w,w+1];
 const ends=new Map();
 for(let i=w+1;i<ink.length-w-1;i++){
  if(!ink[i])continue;
  let count=0,previous=i,tail=i;
  for(const d of offsets)if(ink[i+d]){tail=i+d;count++;}
  if(count!==1)continue;
  for(let k=0;k<3;k++){
   let next=-1;
   for(const d of offsets){const j=tail+d;if(!ink[j]||j===previous)continue;
    if(next!==-1){next=-1;break;} next=j;
   }
   if(next===-1)break;
   previous=tail;tail=next;
  }
  const x=i%w-tail%w,y=Math.floor(i/w)-Math.floor(tail/w),len=Math.hypot(x,y);
  if(len>=2)ends.set(i,[x/len,y/len]);
 }
 for(const [i,[tx,ty]] of ends){
  const x=i%w,y=Math.floor(i/w);
  let best=Infinity,target=-1;
  for(let dy=-limit;dy<=limit;dy++)for(let dx=-limit;dx<=limit;dx++){
   const distance=Math.hypot(dx,dy);
   if(distance<2||distance>limit||distance>=best||(dx*tx+dy*ty)<.84*distance)continue;
   const j=i+dy*w+dx,other=ends.get(j);
   if(!other||dx*other[0]+dy*other[1]>-.84*distance||x+dx<1||x+dx>=w-1)continue;
   const steps=Math.max(Math.abs(dx),Math.abs(dy));
   let supported=0;
   for(let k=1;k<steps;k++){
    const p=(y+Math.round(dy*k/steps))*w+x+Math.round(dx*k/steps);
    const normal=Math.round(dx/distance)*w-Math.round(dy/distance);
    if(magnitude[p]>=weak*.35||Math.min(gray[p+2*normal],gray[p-2*normal])-gray[p]>2)supported++;
   }
   if(supported>=(steps-1)*.65){target=j;best=distance;}
  }
  if(target===-1)continue;
  const dx=target%w-x,dy=Math.floor(target/w)-y,steps=Math.max(Math.abs(dx),Math.abs(dy));
  for(let k=1;k<steps;k++)ink[(y+Math.round(dy*k/steps))*w+x+Math.round(dx*k/steps)]=1;
  ends.delete(i);ends.delete(target);
 }
}
// Separable binomial smoothing, Sobel gradients, non-maximum suppression
// and hysteresis keep thin, connected marks at different contrast levels.
export function stencil(rgba,w,h,{mode='line',detail=55,weight=1}={}){
 const n=w*h;
 let gray=new Float32Array(n),tmp=new Float32Array(n);
 for(let i=0;i<n;i++){const p=i*4;gray[i]=.2126*rgba[p]+.7152*rgba[p+1]+.0722*rgba[p+2];}
 // Edge-stopping diffusion smooths low-contrast grain inside tonal regions.
 const conductance=20+(100-detail)*.36;
 const conduct=Float32Array.from({length:256},(_,v)=>Math.exp(-((v/conductance)**2)));
 for(let pass=0;pass<Math.round(2+(100-detail)/14);pass++){
  tmp.set(gray);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=y*w+x,v=gray[i],a=gray[i-1]-v,b=gray[i+1]-v,c=gray[i-w]-v,d=gray[i+w]-v;
   tmp[i]=v+.23*(a*conduct[Math.round(Math.abs(a))]+b*conduct[Math.round(Math.abs(b))]+c*conduct[Math.round(Math.abs(c))]+d*conduct[Math.round(Math.abs(d))]);
  }
  [gray,tmp]=[tmp,gray];
 }
 const rounds=1+Math.round((100-detail)/24);
 for(let pass=0;pass<rounds;pass++){
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x;tmp[i]=(gray[i-(x>0)]+2*gray[i]+gray[i+(x<w-1)])/4;
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x;gray[i]=(tmp[i-(y>0?w:0)]+2*tmp[i]+tmp[i+(y<h-1?w:0)])/4;
  }
 }
 const mag=new Float32Array(n),step=new Int32Array(n);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,a=gray[i-w-1],b=gray[i-w+1],c=gray[i+w-1],d=gray[i+w+1];
  const gx=b+d-a-c+2*(gray[i+1]-gray[i-1]),gy=c+d-a-b+2*(gray[i+w]-gray[i-w]);
  const localLight=(a+b+c+d+4*gray[i])/8;
  mag[i]=Math.hypot(gx,gy)*(1+3*Math.exp(-localLight/52));
  const ax=Math.abs(gx),ay=Math.abs(gy);
  step[i]=ay<ax*.414?1:ax<ay*.414?w:gx*gy>0?w+1:w-1;
 }
 // A gradient that persists over a wider neighbourhood is more likely
 // to describe form than grain. Sample along its normal so that nearby
 // parallel edges contribute less than a sustained light/dark transition.
 const span=Math.max(2,Math.min(7,Math.round(Math.min(w,h)/190)));
 for(let y=span;y<h-span;y++)for(let x=span;x<w-span;x++){
  const i=y*w+x,s=step[i];
  const wider=Math.abs(gray[i+span*s]-gray[i-span*s]);
  const support=Math.min(1,wider*7/(mag[i]+1));
  mag[i]*=.62+.38*support;
 }
 const mask=new Uint8Array(n),stack=new Int32Array(n);
 let top=0;
 const strong=115-detail,weak=strong*.24;
 for(let i=w+1;i<n-w-1;i++){
  const s=step[i],m=mag[i];
  if(m>=weak&&m>mag[i-s]&&m>=mag[i+s]){
   mask[i]=m>=strong?2:1;if(mask[i]===2)stack[top++]=i;
  }
 }
 const offsets=[-w-1,-w,-w+1,-1,1,w-1,w,w+1];
 while(top){const i=stack[--top];for(const delta of offsets){const j=i+delta;if(mask[j]===1){mask[j]=2;stack[top++]=j;}}}
 const ink=new Uint8Array(n), guide=new Uint8Array(n);
 // Use a broad local average for tonal bands, keeping sharp feature edges
 // in the continuous layer. Integral sums make the radius independent of cost.
 const stride=w+1, sums=new Float64Array(stride*(h+1));
 for(let y=0;y<h;y++){
  let row=0;
  for(let x=0;x<w;x++){
   const i=y*w+x;
   row+=gray[i];
   sums[(y+1)*stride+x+1]=sums[y*stride+x+1]+row;
   ink[i]=Number(mask[i]===2);
  }
 }
 const radius=Math.max(2,Math.round(Math.min(w,h)/180));
 const bands=new Uint8Array(n);
 const spacing=(mode==='shade'?45:mode==='black'?96:70)-detail*.22;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x, left=Math.max(0,x-radius), right=Math.min(w,x+radius+1);
  const top=Math.max(0,y-radius), bottom=Math.min(h,y+radius+1);
  const mean=(sums[bottom*stride+right]-sums[bottom*stride+left]-sums[top*stride+right]+sums[top*stride+left])/((right-left)*(bottom-top));
  bands[i]=Math.floor(mean/spacing);
  if(!x||!y||x===w-1||y===h-1)continue;
  if(bands[i]===bands[i-1] && bands[i]===bands[i-w])continue;
  if((mode!=='line'||detail>75) && Math.abs(gray[i]-mean)<=5 && !ink[i])guide[i]=1;
 }
 // Pair the opposite flanks of narrow dark strokes. Keep the valley
 // centre as a single mark; broad dark areas retain their boundary.
 const normal=step;
 const ridge=new Uint8Array(n);
 for(let y=3;y<h-3;y++)for(let x=3;x<w-3;x++){
  const i=y*w+x, threshold=(17-detail*.08)/(1+2*Math.exp(-gray[i]/52));
  for(const step of [1,w,w+1,w-1]){
   if(gray[i]>=gray[i-step]||gray[i]>gray[i+step])continue;
   if(Math.min(gray[i-3*step],gray[i+3*step])-gray[i]<threshold)continue;
   ridge[i]=1;
   for(let k=-2;k<=2;k++){
    const j=i+k*step;
    if(k!==0 && normal[j]!==step)continue;
    ink[j]=0;guide[j]=0;
   }
   break;
  }
 }
 for(let i=0;i<n;i++)if(ridge[i])ink[i]=1;
 connectEnds(ink,gray,mag,w,h,weak);
 // Remove isolated fragments before adding tonal dashes or stroke weight.
 const seen=new Uint8Array(n);
 const minimum=Math.max(3,Math.round(Math.min(w,h)*(110-detail)/1700));
 for(let seed=0;seed<n;seed++){
  if(!ink[seed]||seen[seed])continue;
  let end=1;stack[0]=seed;seen[seed]=1;
  for(let head=0;head<end;head++){
   const i=stack[head];
   for(const offset of offsets){const j=i+offset;
    if(ink[j]&&!seen[j]){seen[j]=1;stack[end++]=j;}
   }
  }
  if(end<minimum)for(let k=0;k<end;k++)ink[stack[k]]=0;
 }
 // Walk each guide to measure dash length along the curve, including
 // vertical and diagonal contours. Solid feature pixels always take priority.
 const moves=[1,-1,w,-w,w-1,w+1,-w-1,-w+1];
 const dash=6+2*weight, period=dash+4+2*weight;
 for(let start=w;start<n-w;start++){
  if(!guide[start])continue;
  let i=start;
  while(guide[i]===1){
   guide[i]=2;
   const next=moves.find(delta=>guide[i+delta]===1);
   if(next===undefined)break;
   i+=next;
  }
  let distance=0;
  while(guide[i]){
   if(distance%period<dash)ink[i]=1;
   guide[i]=0;
   const next=moves.find(delta=>guide[i+delta]===2) ?? moves.find(delta=>guide[i+delta]===1);
   if(next===undefined)break;
   distance+=Math.abs(next)===1||Math.abs(next)===w?1:Math.SQRT2;
   i+=next;
  }
 }
 const out=new Uint8ClampedArray(n*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const radius=Math.max(0,weight-1);
  let coverage=ink[y*w+x]?Math.min(1,weight):0;
  const reach=Math.ceil(radius);
  for(let dy=-reach;coverage<1&&dy<=reach;dy++)for(let dx=-reach;dx<=reach;dx++){
   if(x+dx<0||x+dx>=w||y+dy<0||y+dy>=h||!ink[(y+dy)*w+x+dx])continue;
   coverage=Math.max(coverage,Math.min(1,1+radius-Math.hypot(dx,dy)));
  }
  const p=(y*w+x)*4;out[p]=out[p+1]=out[p+2]=Math.round(255*(1-coverage));out[p+3]=255;
 }
 return out;
}
