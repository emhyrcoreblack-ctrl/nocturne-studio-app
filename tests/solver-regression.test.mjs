// solver-regression.test.mjs · Pruebas de regresión del solver de restricciones 2D.
// Extrae el solver directamente de index.html (entre `const dsSeg` y `/*DS-END*/`), así que
// siempre prueba el código real de la app. Usa los mismos parámetros que la app (600 iteraciones).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const dsSeg'), b = html.indexOf('/*DS-END*/');
assert.ok(a > 0 && b > a, 'no se encontró el solver en index.html');
const src = html.slice(a, b);
const api=new Function(src+';return {dsSolve,dsErr,dsStep,dsPos,dsClone,dsSR,dsRad,dsLineD,dsStatus,dsMinSegs,dsCollapsed};')();
const {dsSolve,dsErr,dsMinSegs,dsCollapsed}=api;
const rnd=(()=>{let s=12345;return()=>{s=(s*16807)%2147483647;return s/2147483647-.5;};})();
const line=(a,b,extra={})=>({uv:[{u:a[0],v:a[1]},{u:b[0],v:b[1]}],closed:false,type:'line',fixed:false,cen:null,obj:{},...extra});
const poly=(pts,closed=true,type='rect')=>({uv:pts.map(p=>({u:p[0],v:p[1]})),closed,type,fixed:false,cen:null,obj:{}});
const circle=(c,r,n=16)=>({uv:Array.from({length:n},(_,i)=>({u:c[0]+r*Math.cos(i/n*2*Math.PI),v:c[1]+r*Math.sin(i/n*2*Math.PI)})),closed:true,type:'circle',fixed:false,cen:{u:c[0],v:c[1]},obj:{}});
const mk=(o,pins=[])=>({o,pins:new Set(pins),fx:new Set()});
const len=(o,i=0,j=1)=>Math.hypot(o.uv[j].u-o.uv[i].u,o.uv[j].v-o.uv[i].v);
function T(name,S,cons,extra=()=>true){
  test(name,()=>{
    const ok=dsSolve(S,cons);
    const err=Math.max(0,...cons.map(c=>dsErr(S,c)));
    const nan=Object.values(S.o).some(o=>o.uv.some(p=>!Number.isFinite(p.u)||!Number.isFinite(p.v))||(o.cen&&(!Number.isFinite(o.cen.u)||!Number.isFinite(o.cen.v))));
    assert.ok(!nan,'aparecieron NaN');
    assert.ok(ok,'dsSolve no convergió (la app mostraría «Conflicto»); error residual '+err.toExponential(1));
    assert.ok(err<1e-6,'error residual alto: '+err.toExponential(1));
    const e=extra(S);
    assert.ok(e===true,String(e));
  });
}
// Restricciones simples
T('Horizontal',mk({A:line([0,0],[5,1.3])}),[{k:'h',o:'A',s:0}]);
T('Vertical',mk({A:line([0,0],[1.1,5])}),[{k:'v',o:'A',s:0}]);
T('Paralelo',mk({A:line([0,0],[5,0]),B:line([0,2],[4,3.3])},['A:0','A:1']),[{k:'par',a:{o:'A',s:0},b:{o:'B',s:0}}],S=>Math.abs(len(S.o.B)-Math.hypot(4,1.3))<1e-6||'B cambió de longitud');
T('Perpendicular',mk({A:line([0,0],[5,0]),B:line([2,1],[3,5])},['A:0','A:1']),[{k:'perp',a:{o:'A',s:0},b:{o:'B',s:0}}]);
T('Igual longitud',mk({A:line([0,0],[5,0]),B:line([0,2],[2,2])}),[{k:'eq',a:{o:'A',s:0},b:{o:'B',s:0}}],S=>Math.abs(len(S.o.A)-len(S.o.B))<1e-7||'no igualó');
T('Coincidente',mk({A:line([0,0],[5,0]),B:line([5.7,.4],[9,3])},['A:1']),[{k:'coin',ra:{o:'A',p:1},rb:{o:'B',p:0}}]);
T('Punto medio',mk({A:line([0,0],[6,0]),B:line([2,2],[4,5])},['A:0','A:1']),[{k:'mid',s:{o:'A',s:0},p:{o:'B',p:0}}]);
T('Simétrico',mk({A:line([0,-3],[0,3]),B:line([2,1],[4,1.4])},['A:0','A:1']),[{k:'sym',s:{o:'A',s:0},ra:{o:'B',p:0},rb:{o:'B',p:1}}]);
// Colineal (la que añadimos: paralelo + punto sobre línea)
T('Colineal (nuevo)',mk({A:line([0,0],[6,0.5]),B:line([8,3],[11,4])},['A:0','A:1']),[{k:'par',a:{o:'A',s:0},b:{o:'B',s:0}},{k:'ll',sa:{o:'A',s:0},sb:{o:'B',s:0},sign:1,value:0}],S=>{const q=api.dsLineD(S,api.dsSR(S,{o:'A',s:0}),api.dsPos(S,{o:'B',p:1}));return Math.abs(q.d)<1e-6&&Math.abs(len(S.o.B)-Math.hypot(3,1))<1e-6||'B: dist='+q.d.toExponential(1)+' long='+len(S.o.B).toFixed(4)+' (esperada 3.1623)';});
// Círculos
T('Punto sobre círculo',mk({C:circle([0,0],3),A:line([5,0],[7,0])},['C:c']),[{k:'poc',o:'C',p:{o:'A',p:0}}]);
T('Tangente línea-círculo',mk({C:circle([0,0],3),A:line([-6,3.6],[6,3.4])},['C:c']),[{k:'tanlc',o:'C',s:{o:'A',s:0}}]);
T('Tangente círculo-círculo (ext)',mk({C:circle([0,0],3),D:circle([7,0],2)},['C:c']),[{k:'tancc',a:{o:'C',p:'c'},b:{o:'D',p:'c'},ext:true}]);
T('Radios iguales',mk({C:circle([0,0],3),D:circle([9,0],2)}),[{k:'eqr',a:{o:'C',p:'c'},b:{o:'D',p:'c'}}]);
// Cotas
T('Cota radio',mk({C:circle([0,0],3)}),[{k:'rad',o:'C',value:4.5}]);
T('Cota distancia alineada',mk({A:line([0,0],[3,0]),B:line([6,1],[8,2])},['A:0']),[{k:'dist',ra:{o:'A',p:0},rb:{o:'B',p:0},mode:'aligned',value:10,sign:1}]);
T('Cota distancia horizontal',mk({A:line([0,0],[3,0]),B:line([6,1],[8,2])},['A:0']),[{k:'dist',ra:{o:'A',p:0},rb:{o:'B',p:0},mode:'horizontal',value:10,sign:1}]);
// Rectángulo por 3 puntos: 3 perpendiculares propias + una cota de longitud
const quad=()=>mk({R:poly([[0,0],[8.1,0.7],[7.5,5.9],[-0.4,5.1]])});
T('Rect 3 pts · solo perpendiculares',quad(),[{k:'perp',a:{o:'R',s:0},b:{o:'R',s:1}},{k:'perp',a:{o:'R',s:1},b:{o:'R',s:2}},{k:'perp',a:{o:'R',s:2},b:{o:'R',s:3}},{k:'par',a:{o:'R',s:0},b:{o:'R',s:2}},{k:'par',a:{o:'R',s:1},b:{o:'R',s:3}}],S=>{const R=S.o.R;const area=Math.abs(R.uv.reduce((s,p,i)=>{const q=R.uv[(i+1)%4];return s+p.u*q.v-q.u*p.v;},0))/2;return area>10||'se colapsó (área '+area.toFixed(2)+')';});
T('Rect 3 pts · + cota 10 en un lado',mk({R:poly([[0,0],[8.1,0.7],[7.5,5.9],[-0.4,5.1]])},['R:0']),[{k:'perp',a:{o:'R',s:0},b:{o:'R',s:1}},{k:'perp',a:{o:'R',s:1},b:{o:'R',s:2}},{k:'perp',a:{o:'R',s:2},b:{o:'R',s:3}},{k:'par',a:{o:'R',s:0},b:{o:'R',s:2}},{k:'par',a:{o:'R',s:1},b:{o:'R',s:3}},{k:'dist',ra:{o:'R',p:0},rb:{o:'R',p:1},mode:'aligned',value:10,sign:1}],S=>{const R=S.o.R;return (Math.abs(len(R,0,1)-10)<1e-6&&Math.abs(len(R,2,3)-10)<1e-4)||'lados opuestos no coinciden: '+len(R,0,1).toFixed(3)+' / '+len(R,2,3).toFixed(3);});
T('Rect normal (h/v) · + cota 12',mk({R:poly([[0,0],[8.1,0.2],[8,5.1],[0.1,5]])},['R:0']),[{k:'h',o:'R',s:0},{k:'v',o:'R',s:1},{k:'h',o:'R',s:2},{k:'v',o:'R',s:3},{k:'dist',ra:{o:'R',p:0},rb:{o:'R',p:1},mode:'aligned',value:12,sign:1}]);

// Prueba de estrés: 30 rectángulos (h/v) con 10 cotas entre esquinas
{
  const o={};const cons=[];
  for(let i=0;i<30;i++){const x=(i%6)*14,y=Math.floor(i/6)*11;o['R'+i]=poly([[x,y],[x+9+rnd(),y+.2*rnd()],[x+9+rnd(),y+6+rnd()],[x+.2*rnd(),y+6]]);
    cons.push({k:'h',o:'R'+i,s:0},{k:'v',o:'R'+i,s:1},{k:'h',o:'R'+i,s:2},{k:'v',o:'R'+i,s:3});}
  for(let i=0;i<10;i++)cons.push({k:'dist',ra:{o:'R'+i,p:0},rb:{o:'R'+(i+1),p:0},mode:'aligned',value:14.5+i*0.1,sign:1});
  const S=mk(o,['R0:0']);
  T('ESTRÉS: 30 rectángulos + 10 cotas',S,cons,()=>true);
}
// Arcos: radio y tangencia línea-arco
{
  const n=9,arc=(r,a0,a1)=>({uv:Array.from({length:n},(_,i)=>{const a=a0+(a1-a0)*i/(n-1);return {u:r*Math.cos(a),v:r*Math.sin(a)};}),closed:false,type:'arc',fixed:false,cen:{u:0,v:0},obj:{}});
  T('Arco · cota de radio',mk({A:arc(5,0.2,2.2)},['A:c']),[{k:'rad',o:'A',value:7}],S=>{const a=S.o.A;const r0=Math.hypot(a.uv[0].u-a.cen.u,a.uv[0].v-a.cen.v);return Math.abs(r0-7)<1e-5||'radio '+r0.toFixed(4);});
  T('Arco · extremos equidistantes (arcEq)',mk({A:arc(5,0.2,2.2)},['A:c']),[{k:'arcEq',o:'A'}]);
}

// Conflicto real: dos cotas distintas entre los mismos puntos. Debe devolver false y no colgarse.
test('Dos cotas contradictorias entre los mismos puntos no se resuelven y no se cuelga',()=>{
  const S=mk({A:line([0,0],[4,3])},['A:0']);const t=Date.now();
  const ok=dsSolve(S,[{k:'dist',ra:{o:'A',p:0},rb:{o:'A',p:1},mode:'aligned',value:10,sign:1},{k:'dist',ra:{o:'A',p:0},rb:{o:'A',p:1},mode:'aligned',value:12,sign:1}]);
  assert.equal(ok,false);assert.ok(Date.now()-t<5000);
});

// Horizontal + Vertical sobre la misma línea la colapsa a un punto: ahora se detecta.
test('Horizontal + Vertical sobre la misma línea se detecta como colapso a longitud cero',()=>{
  const S=mk({A:line([0,0],[4,3])},['A:0']);const before=dsMinSegs(S);
  dsSolve(S,[{k:'h',o:'A',s:0},{k:'v',o:'A',s:0}]);
  assert.equal(dsCollapsed(S,before),'A');
});
test('Una restricción normal NO se marca como colapso',()=>{
  const S=mk({R:poly([[0,0],[8.1,0.2],[8,5.1],[0.1,5]])},['R:0']);const before=dsMinSegs(S);
  dsSolve(S,[{k:'h',o:'R',s:0},{k:'v',o:'R',s:1},{k:'h',o:'R',s:2},{k:'v',o:'R',s:3},{k:'dist',ra:{o:'R',p:0},rb:{o:'R',p:1},mode:'aligned',value:12,sign:1}]);
  assert.equal(dsCollapsed(S,before),null);
});
