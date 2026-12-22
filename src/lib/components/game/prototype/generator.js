// @ts-nocheck
// Candidate generator. Plain JS, no deps, runs in Node and the browser.
export const BOX={2:[2,1],4:[2,2],6:[3,2],8:[4,2],9:[3,3]}; // width,height: the game's GRIDSIZE
export const TODAY={2:2,4:5,6:11,8:26,9:32};
const topo={};
export function T(n){if(topo[n])return topo[n];const[w,h]=BOX[n],N=n*n,R=new Uint8Array(N),C=new Uint8Array(N),B=new Uint8Array(N);
 for(let i=0;i<N;i++){R[i]=i/n|0;C[i]=i%n;B[i]=((R[i]/h)|0)*(n/w)+((C[i]/w)|0)}
 const units=[];for(const A of[R,C,B])for(let u=0;u<n;u++){const l=[];for(let i=0;i<N;i++)if(A[i]===u)l.push(i);units.push(l)}
 return topo[n]={n,N,R,C,B,units,ALL:((1<<n)-1)<<1}}
export const pop=x=>{let c=0;while(x){x&=x-1;c++}return c};
export const shuf=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;const t=a[i];a[i]=a[j];a[j]=t}return a};
export const stats={nodes:0,guesses:0};
// Backtracking on the cell with fewest candidates. Returns up to `limit` solutions. banCell/banVal forbids one value in one cell.
export function solve(n,g,limit,{rand=false,banCell=-1,banVal=0}={}){
 const t=T(n),{R,C,B,ALL}=t,r=new Int32Array(n),c=new Int32Array(n),b=new Int32Array(n),e=[],cur=g.slice(),out=[];
 for(let i=0;i<t.N;i++){const v=g[i];if(v){const m=1<<v;if((r[R[i]]|c[C[i]]|b[B[i]])&m)return out;r[R[i]]|=m;c[C[i]]|=m;b[B[i]]|=m}else e.push(i)}
 if(rand)shuf(e);
 let len=e.length;
 const f=()=>{stats.nodes++;if(!len){out.push(cur.slice());return out.length>=limit}
  let bk=-1,bc=99,bm=0;for(let k=0;k<len;k++){const i=e[k];let m=ALL&~(r[R[i]]|c[C[i]]|b[B[i]]);if(i===banCell)m&=~(1<<banVal);const p=pop(m);if(p<bc){bc=p;bk=k;bm=m;if(p<2)break}}
  if(!bc)return false; if(bc>1)stats.guesses++;
  const i=e[bk];len--;e[bk]=e[len];e[len]=i;
  let vs=[];for(let m=bm;m;m&=m-1)vs.push(31-Math.clz32(m&-m));if(rand)shuf(vs);
  let stop=false;for(const v of vs){const m=1<<v;r[R[i]]|=m;c[C[i]]|=m;b[B[i]]|=m;cur[i]=v;stop=f();r[R[i]]^=m;c[C[i]]^=m;b[B[i]]^=m;cur[i]=0;if(stop)break}
  e[len]=e[bk];e[bk]=i;len++;return stop};
 f();return out}
export const fullGrid=n=>solve(n,Array(n*n).fill(0),1,{rand:true})[0];
export const givens=g=>{let k=0;for(const v of g)if(v)k++;return k};
// A. remove givens in random order; keep a removal only if no solution exists with another value in that cell
export function dig(n,target=0){const sol=fullGrid(n),g=sol.slice();let k=n*n;
 for(const i of shuf([...sol.keys()])){if(k<=target)break;const v=g[i];g[i]=0;if(solve(n,g,1,{banCell:i,banVal:v}).length)g[i]=v;else k--}
 return{sol,giv:g}}
// today's generator (same rules as generateSudoku), then
export function today(n,sol=fullGrid(n)){const N=n*n,p=n>6?.4:n>2?.3:.2,min=Math.max(Math.floor(N*.3),n>2?n:2),max=Math.floor(N*.7);
 const fx=sol.map(()=>Math.random()<p);let k=fx.filter(Boolean).length;
 const a=shuf([...fx.keys()].filter(i=>fx[i]===(k>max)));
 while(k>max){fx[a.pop()]=false;k--}while(k<min){fx[a.pop()]=true;k++}
 if(n>6)for(let v=1;v<=n;v++)if(!sol.some((s,i)=>fx[i]&&s===v))fx[sol.findIndex((s,i)=>!fx[i]&&s===v)]=true;
 return{sol,giv:sol.map((v,i)=>fx[i]?v:0)}}
// B. add a given wherever a second solution differs, until no second solution is left
export function repair(n,bd=today(n)){const{sol}=bd,g=bd.giv.slice();let added=0;
 for(;;){const s=solve(n,g,2);if(s.length<2)break;const alt=s.find(q=>q.some((v,i)=>v!==sol[i]));
  const d=[];for(let i=0;i<g.length;i++)if(alt[i]!==sol[i])d.push(i);const i=d[Math.random()*d.length|0];g[i]=sol[i];added++}
 return{sol,giv:g,added}}
// Technique grader: 1 naked/hidden singles, 2 + locked candidates and naked/hidden pairs, 3 = more is needed
export function grade(n,g){const t=T(n),{R,C,B,N,units,ALL}=t,cand=new Int32Array(N),val=g.slice();let left=0;
 const peers=t.peers??=Array.from({length:N},(_,i)=>{const o=[];for(let j=0;j<N;j++)if(j!==i&&(R[i]===R[j]||C[i]===C[j]||B[i]===B[j]))o.push(j);return o});
 for(let i=0;i<N;i++)if(!val[i]){left++;let u=0;for(const j of peers[i])if(val[j])u|=1<<val[j];cand[i]=ALL&~u}
 const put=(i,m)=>{val[i]=31-Math.clz32(m);cand[i]=0;left--;for(const j of peers[i])cand[j]&=~m};
 const single=()=>{for(let i=0;i<N;i++)if(!val[i]&&pop(cand[i])===1){put(i,cand[i]);return true}
  for(const u of units){let once=0,more=0;for(const i of u){more|=once&cand[i];once|=cand[i]}once&=~more;if(once){const m=once&-once;for(const i of u)if(cand[i]&m){put(i,m);return true}}}return false};
 const drop=(i,m)=>{if(cand[i]&m){cand[i]&=~m;return true}return false};
 const mid=()=>{let ch=false;
  for(const a of units)for(const b of units){if(a===b)continue;const inter=a.filter(i=>b.includes(i));if(inter.length<2)continue;let mi=0,mo=0;for(const i of a)if(inter.includes(i))mi|=cand[i];else mo|=cand[i];const m=mi&~mo;if(m)for(const i of b)if(!inter.includes(i))ch=drop(i,m)||ch}
  for(const u of units){for(const i of u)if(pop(cand[i])===2)for(const j of u)if(j>i&&cand[j]===cand[i])for(const k of u)if(k!==i&&k!==j)ch=drop(k,cand[i])||ch;
   const pos={};for(let v=1;v<=n;v++){let p=0;u.forEach((i,q)=>{if(cand[i]&(1<<v))p|=1<<q});if(pop(p)===2){if(pos[p]){const m=(1<<v)|pos[p];u.forEach((i,q)=>{if(p&(1<<q))ch=drop(i,~m)||ch})}else pos[p]=1<<v}}}
  return ch};
 let lvl=1;while(left){if(single())continue;if(mid()){lvl=2;continue}return 3}return lvl}
