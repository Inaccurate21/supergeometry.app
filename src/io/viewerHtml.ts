// A model to share as one web page: a single .html file with the bodies in it and a small 3D viewer of its own
// (plain WebGL, no library, nothing fetched from the internet). Opened in any browser - by e-mail, a chat, a USB
// stick - it turns with a drag, zooms with the wheel or two fingers, and lists the bodies with a switch for each.

export interface ViewerMesh {
  name: string;
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
  color?: string;
}

const b64 = (bytes: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Triangles of each mesh unrolled (three corners each), as float32 - what the viewer draws. */
export function unrolled(m: ViewerMesh): Float32Array {
  const out = new Float32Array(m.indices.length * 3);
  for (let i = 0; i < m.indices.length; i++) {
    const v = m.indices[i] * 3;
    out[i * 3] = m.positions[v];
    out[i * 3 + 1] = m.positions[v + 1];
    out[i * 3 + 2] = m.positions[v + 2];
  }
  return out;
}

export function viewerHtml(title: string, meshes: ViewerMesh[], labels: { bodies: string; hint: string } = { bodies: "Bodies", hint: "Drag to turn · wheel or two fingers to zoom · right drag to move" }): string {
  const data = meshes.map((m) => ({ name: m.name, color: m.color ?? "#9aa4b2", tris: b64(new Uint8Array(unrolled(m).buffer)) }));
  return `<!DOCTYPE html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
html,body{margin:0;height:100%;background:#2b2d31;color:#e8e8ea;font:14px system-ui,sans-serif;overflow:hidden}
canvas{display:block;width:100%;height:100%;touch-action:none}
#side{position:fixed;left:10px;top:10px;background:rgba(30,31,34,.85);border-radius:8px;padding:8px 10px;max-height:70vh;overflow:auto}
#side h1{font-size:15px;margin:0 0 6px}#side label{display:block;margin:2px 0;cursor:pointer}
#hint{position:fixed;bottom:10px;left:50%;transform:translateX(-50%);opacity:.7;font-size:12px}
</style></head><body>
<canvas id="c"></canvas>
<div id="side"><h1>${esc(title)}</h1><div>${esc(labels.bodies)}</div><div id="list"></div></div>
<div id="hint">${esc(labels.hint)}</div>
<script id="model" type="application/json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script>
(function(){
const model=JSON.parse(document.getElementById("model").textContent);
const cv=document.getElementById("c"),gl=cv.getContext("webgl",{antialias:true,preserveDrawingBuffer:true});
if(!gl){document.body.append("WebGL is off in this browser.");return;}
const vs="attribute vec3 p;uniform mat4 m;varying vec3 w;void main(){w=p;gl_Position=m*vec4(p,1.0);}";
const fs="#extension GL_OES_standard_derivatives : enable\\nprecision mediump float;varying vec3 w;uniform vec3 col;uniform vec3 eye;void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w)));float l=abs(dot(n,normalize(eye-w)));gl_FragColor=vec4(col*(0.35+0.65*l),1.0);}";
gl.getExtension("OES_standard_derivatives");
function sh(t,s){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o;}
const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,vs));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);gl.useProgram(pr);
const aP=gl.getAttribLocation(pr,"p"),uM=gl.getUniformLocation(pr,"m"),uC=gl.getUniformLocation(pr,"col"),uE=gl.getUniformLocation(pr,"eye");
const lo=[1e30,1e30,1e30],hi=[-1e30,-1e30,-1e30];
const bodies=model.map(function(b){const bin=atob(b.tris),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);const f=new Float32Array(u.buffer);
for(let i=0;i<f.length;i+=3)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],f[i+k]);hi[k]=Math.max(hi[k],f[i+k]);}
const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,f,gl.STATIC_DRAW);
const c=parseInt(b.color.slice(1),16);return{name:b.name,buf:buf,n:f.length/3,col:[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255],on:true};});
const list=document.getElementById("list");
bodies.forEach(function(b){const l=document.createElement("label"),x=document.createElement("input");x.type="checkbox";x.checked=true;x.onchange=function(){b.on=x.checked;draw();};l.append(x," "+b.name);list.append(l);});
const mid=[(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2],size=Math.max(1,Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]));
let az=-0.8,el=0.6,dist=size*1.6,tgt=mid.slice();
function mul(a,b){const o=new Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s;}return o;}
function eyePos(){return[tgt[0]+dist*Math.cos(el)*Math.cos(az),tgt[1]+dist*Math.cos(el)*Math.sin(az),tgt[2]+dist*Math.sin(el)];}
function draw(){const w=cv.clientWidth*devicePixelRatio,h=cv.clientHeight*devicePixelRatio;if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}
gl.viewport(0,0,w,h);gl.clearColor(0.17,0.18,0.19,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
const e=eyePos(),f=[tgt[0]-e[0],tgt[1]-e[1],tgt[2]-e[2]],fl=Math.hypot(f[0],f[1],f[2]);f[0]/=fl;f[1]/=fl;f[2]/=fl;
let r=[f[1],-f[0],0];const rl=Math.hypot(r[0],r[1],r[2])||1;r=[r[0]/rl,r[1]/rl,r[2]/rl];const u=[r[1]*f[2]-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]-r[1]*f[0]];
const v=[r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-(r[0]*e[0]+r[1]*e[1]+r[2]*e[2]),-(u[0]*e[0]+u[1]*e[1]+u[2]*e[2]),f[0]*e[0]+f[1]*e[1]+f[2]*e[2],1];
const near=dist/100,far=dist*10+size*4,t=1/Math.tan(0.4),a=w/h;const p=[t/a,0,0,0,0,t,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0];
gl.uniformMatrix4fv(uM,false,new Float32Array(mul(p,v)));gl.uniform3fv(uE,e);
bodies.forEach(function(b){if(!b.on)return;gl.bindBuffer(gl.ARRAY_BUFFER,b.buf);gl.enableVertexAttribArray(aP);gl.vertexAttribPointer(aP,3,gl.FLOAT,false,0,0);gl.uniform3fv(uC,b.col);gl.drawArrays(gl.TRIANGLES,0,b.n);});}
const pts=new Map();let last=null,pinch=0;
cv.addEventListener("pointerdown",function(e){cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY,e.button]);});
cv.addEventListener("pointermove",function(e){const q=pts.get(e.pointerId);if(!q)return;const dx=e.clientX-q[0],dy=e.clientY-q[1];
if(pts.size===2){const o=[...pts.values()],d0=Math.hypot(o[0][0]-o[1][0],o[0][1]-o[1][1]);q[0]=e.clientX;q[1]=e.clientY;const o2=[...pts.values()],d1=Math.hypot(o2[0][0]-o2[1][0],o2[0][1]-o2[1][1]);if(d0>0)dist*=d0/d1;}
else if(q[2]===2||e.shiftKey){const k=dist/cv.clientHeight;const right=[-Math.sin(az),Math.cos(az),0];const up=[-Math.cos(az)*Math.sin(el),-Math.sin(az)*Math.sin(el),Math.cos(el)];for(let i=0;i<3;i++)tgt[i]+=(-dx*right[i]+dy*up[i])*k*0.9;q[0]=e.clientX;q[1]=e.clientY;}
else{az-=dx*0.01;el=Math.max(-1.55,Math.min(1.55,el+dy*0.01));q[0]=e.clientX;q[1]=e.clientY;}draw();});
function lift(e){pts.delete(e.pointerId);}cv.addEventListener("pointerup",lift);cv.addEventListener("pointercancel",lift);
cv.addEventListener("contextmenu",function(e){e.preventDefault();});
cv.addEventListener("wheel",function(e){e.preventDefault();dist*=Math.exp(e.deltaY*0.001);draw();},{passive:false});
addEventListener("resize",draw);draw();
})();
</script></body></html>
`;
}
