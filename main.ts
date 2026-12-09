import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';
const here=fileURLToPath(new URL('.',import.meta.url));
function arg(name:string,fallback:string){const i=process.argv.indexOf(`--${name}`);if(i>=0&&process.argv[i+1])return process.argv[i+1]!;const e=process.argv.find(x=>x.startsWith(`--${name}=`));return e?e.slice(name.length+3):fallback;}
const inputArg=arg('input',existsSync('/input/snapshot.json')?'/input':join(here,'../token-radar-01-kit/input'));
const inputFile=inputArg.endsWith('.json')?inputArg:join(inputArg,'snapshot.json');
if(!existsSync(inputFile)){process.stderr.write(`token radar: no snapshot at ${inputFile}\n`);process.exit(2);}
const out=arg('output',process.env.MAKEFUN_OUTPUT_DIR??here);
const snapshot=parseSnapshot(readFileSync(inputFile,'utf8'));
const {rows,factors}=buildRadar(snapshot);const issue=boardIssue(rows,snapshot);
if(issue){process.stderr.write(`token radar: ${issue}\n`);process.exit(1);}
mkdirSync(out,{recursive:true});writeFileSync(join(out,'board.json'),JSON.stringify({rows}));
const radar={as_of:snapshot.as_of,source:snapshot.source,floor_usd:snapshot.floor_usd,watchlist_size:snapshot.watchlist.length,board_size:rows.length,early_size:rows.filter(r=>r.early_candidate).length,model:factors,rows};
writeFileSync(join(out,'data.js'),dataScript(radar));
function copyFiles(from:string,to:string){mkdirSync(to,{recursive:true});const names:string[]=[];for(const n of readdirSync(from)){if(n.startsWith('.'))continue;const p=join(from,n);if(statSync(p).isFile()){copyFileSync(p,join(to,n));names.push(n);}}return names;}
copyFiles(join(here,'dashboard'),join(out,'dashboard'));const shots=copyFiles(join(here,'screenshots'),join(out,'screenshots'));
if(shots.length<3)throw new Error(`screenshots/ needs three images; found ${shots.length}`);
writeFileSync(join(out,'dossier.json'),buildDossier(out,{text_max_bytes:65536,screenshots:{max:4,max_bytes:524288},dashboard:{max_files:400,max_bytes:4194304}}));
process.stdout.write(`token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} watchlist, ${rows.length} ranked (${radar.early_size} early)\n`);
process.stdout.write(`fit: ${factors.fit.usable_peers} usable peers; factor mismatches ${JSON.stringify(factors.fit.mismatch)}\n`);
process.stdout.write(`wrote ${join(out,'board.json')}, data.js, dashboard/, screenshots/ (${shots.length}), dossier.json\n`);
