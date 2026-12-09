export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number;
  change_7d: number | null; mcap_usd: number | null; listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot { as_of: string; source: string; floor_usd: number; protocols: SnapshotProtocol[]; watchlist: string[] }
export interface Factors { global: number; category: Record<string, { factor: number; peers: number }>; size: number[]; breadth: number[]; cuts: { size: number[]; breadth: number[] }; fit: { usable_peers: number; expected: Record<string, number>; mismatch: Record<string, number> } }
export interface BoardRow extends SnapshotProtocol {
  rank: number; early_candidate: boolean; early_label: string | null; age_days: number | null; chain_count: number;
  peer_support: number; factors: { B: number; S: number; G: number; A: number; H: number };
  implied_fdv_usd: number; implied_value_usd: number; scenario: { allocation_pct: number; launch_weight: number; multiplier: number };
  farm_steps: string[];
}
export class SnapshotError extends Error {}
const EXCLUDED = new Set(['Bridge','Canonical Bridge','Liquid Staking','Liquid Restaking','Restaked BTC','CEX']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCHANGES = ['Binance','Coinbase','Bybit','Kraken','Bitget','OKX','Bitfinex','Gemini'];
const DAY = 86400000;
const median = (xs: number[]) => { const a = [...xs].sort((x,y)=>x-y), n=a.length; return n ? (n%2 ? a[(n-1)/2]! : (a[n/2-1]!+a[n/2]!)/2) : NaN; };
function quantiles(xs:number[], ps:number[]) { const a=[...xs].sort((x,y)=>x-y); return ps.map(p=>{const i=(a.length-1)*p, lo=Math.floor(i), hi=Math.ceil(i); return a[lo]!+(a[hi]!-a[lo]!)*(i-lo);}); }
export function ageDays(asOf:string, listedAt:string|null):number|null { if(!listedAt)return null; const a=Date.parse(asOf+'T00:00:00Z'),b=Date.parse(listedAt+'T00:00:00Z'); return Number.isFinite(a)&&Number.isFinite(b)?Math.max(0,Math.floor((a-b)/DAY)):null; }
function categoryKey(c:string|null){return c ?? '__GLOBAL__';}
function fit(snapshot:Snapshot):Factors {
 const peers=snapshot.protocols.filter(p=>p.gecko_id!==null&&p.symbol!==null&&p.tvl_usd>0&&p.mcap_usd!==null&&p.mcap_usd>0);
 const ys=peers.map(p=>Math.log(p.mcap_usd!/p.tvl_usd)), m=median(ys), global=Math.exp(m);
 const byCat=new Map<string,number[]>(); peers.forEach((p,i)=>{const k=categoryKey(p.category),a=byCat.get(k)??[];a.push(ys[i]!);byCat.set(k,a);});
 const category:Factors['category']={}; byCat.forEach((a,k)=>{const n=a.length;category[k]={factor:Math.exp(m+n/(n+16)*(median(a)-m)),peers:n};});
 const bases=peers.map(p=>category[categoryKey(p.category)]?.factor??global);
 const sizeCuts=quantiles(peers.map(p=>p.tvl_usd),[.25,.5,.75]);
 const sizeGroup=(v:number)=>v<=sizeCuts[0]!?0:v<=sizeCuts[1]!?1:v<=sizeCuts[2]!?2:3;
 const size=Array.from({length:4},(_,g)=>{const r=peers.map((p,i)=>({p,res:ys[i]!-Math.log(bases[i]!)})).filter(x=>sizeGroup(x.p.tvl_usd)===g).map(x=>x.res);return r.length?Math.exp(median(r)):1;});
 const bCuts=[1,2,6]; const breadthGroup=(n:number)=>n<=1?0:n===2?1:n<=6?2:3;
 const breadth=Array.from({length:4},(_,g)=>{const r=peers.map((p,i)=>({p,res:ys[i]!-Math.log(bases[i]!)-Math.log(size[sizeGroup(p.tvl_usd)]!)})).filter(x=>breadthGroup(new Set(x.p.chains).size)===g).map(x=>x.res);return r.length?Math.exp(median(r)):1;});
 const expected={global:.213618,size_1:3.715939,size_2:1.601242,size_3:.844480,size_4:.310822,breadth_1:.987083,breadth_2:1.403257,breadth_3_6:.512331,breadth_7_plus:1.468225};
 const actual={global,size_1:size[0]!,size_2:size[1]!,size_3:size[2]!,size_4:size[3]!,breadth_1:breadth[0]!,breadth_2:breadth[1]!,breadth_3_6:breadth[2]!,breadth_7_plus:breadth[3]!};
 const mismatch:Record<string,number>={}; for(const [k,v] of Object.entries(expected)) if(Math.abs(actual[k as keyof typeof actual]-v)>0.0000005)mismatch[k]=actual[k as keyof typeof actual]-v;
 return {global,category,size,breadth,cuts:{size:sizeCuts,breadth:bCuts},fit:{usable_peers:peers.length,expected,mismatch}};
}
function earlyAllowed(p:SnapshotProtocol, floor:number){return p.tvl_usd<floor&&p.gecko_id===null&&p.symbol===null&&p.mcap_usd===null&&!VERSIONED.test(p.name)&&!EXCLUDED.has(p.category??'')&&!/\b(wrapped|staked|staking)\b/i.test(p.name)&&!EXCHANGES.some(x=>p.name.toLowerCase().startsWith(x.toLowerCase()));}
function farm(p:SnapshotProtocol):string[]{const chains=p.chains.length?p.chains.join(', '):'no chain is recorded'; const c=p.category??'uncategorized'; const common=[`Review ${p.name}'s public documentation for its ${c} product and confirm which of ${chains} it currently supports.`,`Check the official interface's access requirements, costs, withdrawal or exit terms, and published eligibility criteria before interacting.`,`If you choose to use an eligible product, record the protocol address, chain, action, date, and transaction hash for later verification.`,`Monitor official documentation and governance announcements for access, eligibility, and claim checks; no public route is verified by this snapshot.`];
 if(c==='RWA') return [`Before any interaction with ${p.name}, check jurisdiction, accreditation, identity, and other access restrictions for its RWA products on ${chains}.`,...common.slice(1)];
 if(c==='Risk Curators') return [`On a listed chain, identify a vault that explicitly names ${p.name} as curator and record the vault address.`,`Read that vault's access and withdrawal terms and check whether it publishes eligibility criteria before depositing.`,`If you use an eligible vault, retain the transaction hash and compare your activity with its published criteria.`,`Monitor official materials for access, eligibility, and claim checks; this snapshot does not verify an available route.`];
 if(c==='Chain') return [`Check ${p.name}'s official documentation for supported native activity and confirm the network identity before using ${chains}.`,`Review published access, activity, fee, and eligibility requirements before making any transaction.`,...common.slice(2)]; return common; }
export function buildRadar(snapshot:Snapshot){const factors=fit(snapshot),index=new Map(snapshot.protocols.map(p=>[p.slug,p])), selected=new Map<string,{p:SnapshotProtocol;early:boolean}>();
 for(const slug of snapshot.watchlist){const p=index.get(slug);if(!p)throw new SnapshotError(`watchlist slug missing from protocols: ${slug}`);if(selected.has(slug))throw new SnapshotError(`duplicate watchlist slug: ${slug}`);selected.set(slug,{p,early:false});}
 for(const p of snapshot.protocols)if(!selected.has(p.slug)&&earlyAllowed(p,snapshot.floor_usd))selected.set(p.slug,{p,early:true});
 const rows=[...selected.values()].map(({p,early})=>{const cat=factors.category[categoryKey(p.category)],B=cat?.factor??factors.global,chains=new Set(p.chains).size,sc= p.tvl_usd<=factors.cuts.size[0]!?0:p.tvl_usd<=factors.cuts.size[1]!?1:p.tvl_usd<=factors.cuts.size[2]!?2:3,hb=chains<=1?0:chains===2?1:chains<=6?2:3,S=factors.size[sc]??1,H=factors.breadth[hb]??1,F=p.tvl_usd*B*S*1*1*H,E=F*.01*.5;return {...p,rank:0,early_candidate:early,early_label:early?'parent unverified':null,age_days:ageDays(snapshot.as_of,p.listed_at),chain_count:chains,peer_support:cat?.peers??0,factors:{B,S,G:1,A:1,H},implied_fdv_usd:F,implied_value_usd:Math.max(1,Math.floor(E+.5)),scenario:{allocation_pct:1,launch_weight:.5,multiplier:.005},farm_steps:farm(p)};});
 rows.sort((a,b)=>b.implied_value_usd-a.implied_value_usd||a.slug.localeCompare(b.slug)); rows.forEach((r,i)=>r.rank=i+1); return {rows,factors}; }
export function parseSnapshot(text:string):Snapshot { const s=JSON.parse(text); if(!s||!Array.isArray(s.protocols)||!Array.isArray(s.watchlist))throw new SnapshotError('invalid snapshot shape');return s as Snapshot; }
export function boardIssue(rows:BoardRow[],s:Snapshot):string|null { if(rows.length!==178)return `expected 178 rows, got ${rows.length}`;for(const x of s.watchlist)if(rows.filter(r=>r.slug===x).length!==1)return `watchlist coverage issue: ${x}`; for(let i=0;i<rows.length;i++){const r=rows[i]!;if(r.rank!==i+1)return `invalid rank at ${i}`;if(!Number.isSafeInteger(r.implied_value_usd)||r.implied_value_usd<=0||r.implied_value_usd>1e14)return `invalid value for ${r.slug}`;if(r.farm_steps.length<3||r.farm_steps.length>12||r.farm_steps.some(x=>x.trim()!==x||x.length<20||x.length>600))return `invalid farm steps for ${r.slug}`;if(i&&rows[i-1]!.implied_value_usd<r.implied_value_usd)return `out of order at ${r.slug}`;}return null; }
export function dataScript(data:unknown){return `window.RADAR=${JSON.stringify(data)};\n`;}
