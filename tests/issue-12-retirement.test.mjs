import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {KEY,empty,cellKeys,options,dispositions,normalizeState,restoreState,persistState,setMatrixChoice,setExplanation,assessState,exportRecord} from '../app/learning/decision-desk/issue-12/continuation-retirement-logic.ts';
const storage=()=>{const entries=new Map();return {getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)}};
const complete=()=>cellKeys.reduce((s,key)=>setMatrixChoice(s,key,options[0]),empty());
test('a cleared or stored blank cell never counts as addressed',()=>{
 let state=complete();assert.equal(assessState(state).filled,42);
 state=setMatrixChoice(state,cellKeys[0],'');
 assert.equal(assessState(state).filled,41);assert.match(assessState(state).floor,/Do not presume/);
 const legacy={...state,matrix:{...state.matrix,[cellKeys[0]]:'',fake:'Current and supported'}};
 assert.equal(assessState(normalizeState(legacy)).filled,41);
 assert.equal(assessState(normalizeState({matrix:Object.fromEntries(cellKeys.map(k=>[k,'unexpected']))})).filled,0);
});
test('not applicable only counts with a nonblank explanation and export shows the unmet gate',()=>{
 let state=setMatrixChoice(complete(),cellKeys[6],options[3]);
 assert.equal(assessState(state).filled,41);assert.match(exportRecord(state,'2026-12-20T12:00:00Z'),/without an explanation/);
 state=setExplanation(state,cellKeys[6],'   ');assert.equal(assessState(state).filled,41);
 state=setExplanation(state,cellKeys[6],'Fictional test: no customer-facing route');
 assert.equal(assessState(state).filled,42);assert.match(exportRecord(state,'test'),/Fictional test: no customer-facing route/);
 state=setMatrixChoice(state,cellKeys[6],options[0]);assert.equal(state.explanations[cellKeys[6]],undefined);
});
test('concerns and missing evidence override proposed continuation at all completion levels',()=>{
 let state={...complete(),disposition:dispositions[0]};
 assert.match(assessState(state).floor,/may be considered only/);
 state=setMatrixChoice(state,cellKeys[0],options[2]);assert.equal(assessState(state).filled,42);assert.match(assessState(state).floor,/Do not presume/);
 state=setMatrixChoice(state,cellKeys[1],options[1]);assert.match(assessState(state).floor,/Pause expansion/);
 const exported=exportRecord(state,'test');assert.match(exported,/Pause expansion/);assert.match(exported,/Selected bounded disposition[\s\S]*Continue this exact use/);
});
test('actual restore, save, re-open and export logic preserve fictional record and explanation',()=>{
 const memory=storage(),legacy={matrix:{[cellKeys[0]]:options[0],[cellKeys[1]]:'',[cellKeys[2]]:options[3]},records:{system:'Fictional library catalog recommendation',exit:'Fictional manual catalog fallback'},disposition:dispositions[1]};
 memory.setItem(KEY,JSON.stringify(legacy));let state=restoreState(memory);
 assert.equal(assessState(state).filled,1);assert.equal(state.records.system,legacy.records.system);
 state=setExplanation(state,cellKeys[2],'Fictional explanation');persistState(memory,state);
 assert.deepEqual(restoreState(memory),normalizeState(state));assert.equal(assessState(restoreState(memory)).filled,2);
 const out=exportRecord(restoreState(memory),'2026-12-20T12:00:00Z');
 for(const phrase of ['Fictional library catalog recommendation','Fictional manual catalog fallback','Fictional explanation',dispositions[1],'Do not presume continuation','Unresolved'])assert.ok(out.includes(phrase),phrase);
 persistState(memory,empty());assert.equal(memory.getItem(KEY),null);
 assert.deepEqual(restoreState(memory),empty());
});
test('malformed saved JSON is not overwritten by restore, and component guards persistence',()=>{
 const memory=storage();memory.setItem(KEY,'{invalid');assert.throws(()=>restoreState(memory));assert.equal(memory.getItem(KEY),'{invalid');
 const component=fs.readFileSync(new URL('../app/learning/decision-desk/issue-12/continuation-retirement-record.tsx',import.meta.url),'utf8');
 assert.ok(component.includes('if(ready&&canPersist)try{persistState'));assert.ok(component.includes('exportRecord(state,'));
 assert.ok(component.includes('setMatrixChoice(s,'));assert.ok(component.includes('setExplanation(s,'));
});

test('persistence effect writes immediately, defers failed-storage warning, and cancels stale warning',()=>{
 const component=fs.readFileSync(new URL('../app/learning/decision-desk/issue-12/continuation-retirement-record.tsx',import.meta.url),'utf8');
 const line=component.split('\n').find(value=>value.includes('},[ready,canPersist,state]);'));
 assert.ok(line,'exact persistence effect found');
 const body=line.trim().slice('useEffect(()=>{'.length,-'},[ready,canPersist,state]);'.length).replace('let warning: ReturnType<typeof setTimeout>|undefined','let warning');
 const effect=(ready,canPersist,localStorage,state)=>{
  const pending=new Map(),messages=[];let next=0;
  const cleanup=vm.runInNewContext('(()=>{'+body+'})()',{
   ready,canPersist,localStorage,state,persistState,
   setMessage:message=>messages.push(message),
   setTimeout:callback=>{const id=++next;pending.set(id,callback);return id;},
   clearTimeout:id=>pending.delete(id)
  });
  return {messages,pending,cleanup,flush:()=>{for(const [id,cb] of pending){pending.delete(id);cb();}}};
 };
 const memory=storage(),state={...empty(),records:{system:'Fictional immediate persistence'}};
 const success=effect(true,true,memory,state);
 assert.deepEqual(restoreState(memory),normalizeState(state));
 assert.equal(success.pending.size,0);
 const blocked=effect(false,true,memory,empty());blocked.flush();assert.deepEqual(restoreState(memory),normalizeState(state));
 const notAllowed=effect(true,false,memory,empty());notAllowed.flush();assert.deepEqual(restoreState(memory),normalizeState(state));
 const failureStorage={...memory,setItem:()=>{throw Error('quota')}};
 const failure=effect(true,true,failureStorage,state);
 assert.equal(failure.messages.length,0);assert.equal(failure.pending.size,1);failure.flush();
 assert.deepEqual(failure.messages,['Browser storage is unavailable. Export the record before leaving.']);
 assert.equal(restoreState(memory).records.system,state.records.system);
 const stale=effect(true,true,failureStorage,state);stale.cleanup();stale.flush();assert.equal(stale.messages.length,0);
});
