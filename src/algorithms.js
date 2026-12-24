// Pure algorithms; the browser UI and tests share these implementations.
export class MinHeap {
  constructor(compare=(a,b)=>a.priority-b.priority){this.items=[];this.compare=compare}
  get size(){return this.items.length}
  push(value){const a=this.items;a.push(value);let i=a.length-1;while(i){let p=(i-1)>>1;if(this.compare(a[p],a[i])<=0)break;[a[p],a[i]]=[a[i],a[p]];i=p}}
  pop(){const a=this.items;if(!a.length)return null;const top=a[0],tail=a.pop();if(a.length){a[0]=tail;let i=0;while(true){let l=2*i+1,r=l+1,b=i;if(l<a.length&&this.compare(a[l],a[b])<0)b=l;if(r<a.length&&this.compare(a[r],a[b])<0)b=r;if(b===i)break;[a[b],a[i]]=[a[i],a[b]];i=b}}return top}
}
class FibNode {constructor(value,key,order){this.value=value;this.key=key;this.order=order;this.degree=0;this.parent=null;this.child=null;this.mark=false;this.left=this;this.right=this}}
export class FibonacciHeap {
  constructor(){this.min=null;this.size=0;this.order=0}
  less(a,b){return a.key<b.key||a.key===b.key&&a.order<b.order}
  ring(n){if(!n)return [];const a=[];let x=n;do{a.push(x);x=x.right}while(x!==n);return a}
  isolate(x){x.left.right=x.right;x.right.left=x.left;x.left=x.right=x}
  join(a,b){if(!a)return b;const ar=a.right,bl=b.left;a.right=b;b.left=a;ar.left=bl;bl.right=ar;return a}
  addRoot(x){x.parent=null;x.mark=false;this.min=this.join(this.min,x);if(this.less(x,this.min))this.min=x}
  insert(value,key){if(!Number.isFinite(key))throw Error('Invalid priority');const x=new FibNode(value,key,this.order++);this.addRoot(x);this.size++;return x}
  peek(){return this.min?.value??null}
  link(child,parent){this.isolate(child);child.parent=parent;child.mark=false;parent.child=this.join(parent.child,child);parent.degree++}
  consolidate(){const roots=this.ring(this.min),degrees=[];for(let x of roots){if(x.parent)continue;let d=x.degree;while(degrees[d]){let y=degrees[d];if(this.less(y,x))[x,y]=[y,x];this.link(y,x);degrees[d]=null;d++}degrees[d]=x}this.min=null;for(const x of degrees){if(!x)continue;x.left=x.right=x;this.addRoot(x)}}
  extractMin(){const z=this.min;if(!z)return null;for(const c of this.ring(z.child)){this.isolate(c);this.addRoot(c)}const next=z.right===z?null:z.right;this.isolate(z);this.min=next;this.size--;z.child=null;z.degree=0;z.removed=true;if(this.min)this.consolidate();return z.value}
  cut(x,p){if(p.child===x)p.child=x.right===x?null:x.right;this.isolate(x);p.degree--;this.addRoot(x)}
  cascadingCut(x){const p=x.parent;if(!p)return;if(!x.mark)x.mark=true;else{this.cut(x,p);this.cascadingCut(p)}}
  decreaseKey(x,key){if(!x||x.removed||!Number.isFinite(key)||key>x.key)throw Error('Priority must decrease');x.key=key;const p=x.parent;if(p&&this.less(x,p)){this.cut(x,p);this.cascadingCut(p)}if(this.less(x,this.min))this.min=x}
}
export const cellKey=(x,y)=>x+','+y;
export function dijkstra({cols,rows,blocked=new Set()},start,end) {
  const valid=p=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.x<cols&&p.y>=0&&p.y<rows&&!blocked.has(cellKey(p.x,p.y));
  if(!valid(start)||!valid(end))return {path:[],distance:Infinity,visited:0};
  const a=cellKey(start.x,start.y),b=cellKey(end.x,end.y),dist=new Map([[a,0]]),prev=new Map(),q=new MinHeap(),seen=new Set();q.push({key:a,priority:0});
  while(q.size){const u=q.pop();if(seen.has(u.key))continue;seen.add(u.key);if(u.key===b){let path=[],k=b;while(k!==undefined){const [x,y]=k.split(',').map(Number);path.unshift({x,y});k=prev.get(k)}return {path,distance:u.priority,visited:seen.size}}
    const [x,y]=u.key.split(',').map(Number);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const v={x:x+dx,y:y+dy};if(!valid(v))continue;const k=cellKey(v.x,v.y),next=u.priority+1;if(next<(dist.get(k)??Infinity)){dist.set(k,next);prev.set(k,u.key);q.push({key:k,priority:next})}}
  }return {path:[],distance:Infinity,visited:seen.size};
}
export function knapsack(items,capacity) {
  if(!Number.isInteger(capacity)||capacity<0||capacity>10000||items.some(i=>!Number.isInteger(i.weight)||i.weight<=0||!Number.isFinite(i.value)||i.value<0))throw Error('Invalid cargo or capacity');
  const n=items.length,dp=Array.from({length:n+1},()=>Array(capacity+1).fill(0));for(let i=1;i<=n;i++){const {weight,value}=items[i-1];for(let w=0;w<=capacity;w++)dp[i][w]=weight<=w?Math.max(dp[i-1][w],dp[i-1][w-weight]+value):dp[i-1][w]}
  let w=capacity,selected=[];for(let i=n;i>0;i--)if(dp[i][w]!==dp[i-1][w]){selected.unshift(items[i-1]);w-=items[i-1].weight}
  return {selected,weight:capacity-w,value:dp[n][capacity]};
}
// Exact branch-and-bound over an undirected distance matrix. Lower bound uses the
// cheapest entry/exit edges plus a minimum spanning tree of remaining vertices.
export function tspBranchBound(matrix,start=0) {
  const n=matrix.length;if(!Number.isInteger(start)||start<0||start>=n||n>10||matrix.some((r,i)=>r.length!==n||r.some((w,j)=>typeof w!=='number'||w<0||Number.isNaN(w)||w!==matrix[j][i])))throw Error('Expected symmetric nonnegative matrix (max 10 vertices)');
  if(n===1)return {tour:[start,start],distance:0,expanded:1,pruned:0,completed:1};
  let best=Infinity,tour=[],expanded=0,pruned=0,completed=0;
  function mst(nodes){if(nodes.length<2)return 0;const connected=new Set([nodes[0]]);let total=0;while(connected.size<nodes.length){let cost=Infinity,next=null;for(const i of connected)for(const j of nodes)if(!connected.has(j)&&matrix[i][j]<cost){cost=matrix[i][j];next=j}if(next===null)return Infinity;connected.add(next);total+=cost}return total}
  function dfs(last,left,cost,path){expanded++;if(!left.length){completed++;const c=cost+matrix[last][start];if(c<best){best=c;tour=[...path,start]}return}
    const bound=cost+Math.min(...left.map(i=>matrix[last][i]))+mst(left)+Math.min(...left.map(i=>matrix[i][start]));
    if(!Number.isFinite(bound)||bound>=best){pruned++;return}
    for(const v of [...left].sort((a,b)=>matrix[last][a]-matrix[last][b])){const c=cost+matrix[last][v];if(!Number.isFinite(c)||c>=best){pruned++;continue}dfs(v,left.filter(i=>i!==v),c,[...path,v])}
  }
  dfs(start,Array.from({length:n},(_,i)=>i).filter(i=>i!==start),0,[start]);return {tour,distance:best,expanded,pruned,completed};
}
class BNode {constructor(leaf=true){this.leaf=leaf;this.keys=[];this.values=[];this.children=[];this.next=null}}
export class BPlusTree {
  constructor(order=4){if(!Number.isInteger(order)||order<3)throw Error('Order must be at least 3');this.order=order;this.root=new BNode()}
  upper(keys,key){let i=0;while(i<keys.length&&key>=keys[i])i++;return i}
  leaf(key){let n=this.root;while(!n.leaf)n=n.children[this.upper(n.keys,key)];return n}
  insert(key,value){if(typeof key!=='string')throw Error('Keys must be strings');const split=this.put(this.root,key,value);if(split){const r=new BNode(false);r.keys=[split.key];r.children=[this.root,split.right];this.root=r}}
  put(n,key,value){if(n.leaf){let i=0;while(i<n.keys.length&&n.keys[i]<key)i++;if(n.keys[i]===key){n.values[i]=value;return null}n.keys.splice(i,0,key);n.values.splice(i,0,value);if(n.keys.length<this.order)return null;const mid=Math.ceil(n.keys.length/2),right=new BNode();right.keys=n.keys.splice(mid);right.values=n.values.splice(mid);right.next=n.next;n.next=right;return {key:right.keys[0],right}}
    const i=this.upper(n.keys,key),s=this.put(n.children[i],key,value);if(!s)return null;n.keys.splice(i,0,s.key);n.children.splice(i+1,0,s.right);if(n.keys.length<this.order)return null;const mid=Math.floor(n.keys.length/2),right=new BNode(false),promote=n.keys[mid];right.keys=n.keys.splice(mid+1);n.keys.splice(mid);right.children=n.children.splice(mid+1);return {key:promote,right}
  }
  get(key){const n=this.leaf(key),i=n.keys.indexOf(key);return i<0?undefined:n.values[i]}
  range(from='',to='\uffff'){if(from>to)return [];const out=[];let n=this.leaf(from);while(n){for(let i=0;i<n.keys.length;i++){if(n.keys[i]>to)return out;if(n.keys[i]>=from)out.push(n.values[i])}n=n.next}return out}
}
