// Issue 12 record logic. Educational aid only; a selected outcome never grants approval.
// Keep the established storage key and restore legacy records with no explanation field.
export const KEY="aloha-ai:decision-desk:continuation-retirement-record:v1";
export const evidenceAreas=["Purpose and accountable owner","Outcome and quality evidence","Harm, incident, and complaint record","Authority, data, and affected-party conditions","Exact provider, model, and configuration","Human capability and operational dependence","Rollback, replacement, and exit readiness"];
export const gates=["Current evidence","Still authorized","Benefit persists","Harm controlled","Challenge works","Exit is executable"];
export const options=["Current and supported","Concern or degradation","Missing or stale","Not applicable—explain"];
export const dispositions=[
 "Continue this exact use with conditions, monitoring, and a dated review",
 "Pause expansion and repair before any continuation decision",
 "Roll back or replace the exact use under a controlled transition",
 "Retire the exact use, preserve required records, and verify exit"
];
export type State={matrix:Record<string,string>;explanations:Record<string,string>;records:Record<string,string>;disposition:string};
type StorageLike={getItem(key:string):string|null;setItem(key:string,value:string):void;removeItem(key:string):void};
export const empty=():State=>({matrix:{},explanations:{},records:{},disposition:""});
export const cellKeys=evidenceAreas.flatMap(area=>gates.map(g=>`${area}::${g}`));
const recordKeys=["system","evidence","change","exit","control"];
const na=options[3];
const object=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
export function normalizeState(value:unknown):State{
 const input=object(value),matrix=object(input.matrix),explanations=object(input.explanations),records=object(input.records),out=empty();
 for(const key of cellKeys){
  const choice=matrix[key],explanation=explanations[key];
  if(typeof choice==="string"&&options.includes(choice)){
   out.matrix[key]=choice;
   if(choice===na&&typeof explanation==="string")out.explanations[key]=explanation;
  }
 }
 for(const key of recordKeys)if(typeof records[key]==="string")out.records[key]=records[key] as string;
 if(typeof input.disposition==="string"&&dispositions.includes(input.disposition))out.disposition=input.disposition;
 return out;
}
export function restoreState(storage:StorageLike):State{
 const raw=storage.getItem(KEY);return raw===null?empty():normalizeState(JSON.parse(raw));
}
export function persistState(storage:StorageLike,state:State){
 const clean=normalizeState(state);
 if(Object.keys(clean.matrix).length===0&&Object.values(clean.records).every(v=>v.trim()==="")&&!clean.disposition)storage.removeItem(KEY);
 else storage.setItem(KEY,JSON.stringify(clean));
}
export function setMatrixChoice(state:State,key:string,choice:string):State{
 const matrix={...state.matrix},explanations={...state.explanations};
 if(!cellKeys.includes(key))return state;
 if(options.includes(choice))matrix[key]=choice;else delete matrix[key];
 if(choice!==na)delete explanations[key];
 return {...state,matrix,explanations};
}
export function setExplanation(state:State,key:string,value:string):State{
 return cellKeys.includes(key)&&state.matrix[key]===na?{...state,explanations:{...state.explanations,[key]:value}}:state;
}
export function assessState(input:State){
 const state=normalizeState(input),values=cellKeys.map(key=>state.matrix[key]);
 const filled=cellKeys.filter(key=>!!state.matrix[key]&&(state.matrix[key]!==na||!!state.explanations[key]?.trim())).length,total=cellKeys.length;
 const floor=values.includes("Concern or degradation")?"Pause expansion and begin controlled repair, rollback, replacement, or retirement review.":values.includes("Missing or stale")||filled<total?"Do not presume continuation. Freeze expansion and resolve missing or stale evidence.":"All matrix cells are addressed. Continuation may be considered only with current authority, named owners, monitoring, exit readiness, and organizational approval.";
 return {filled,total,floor};
}
export function exportRecord(input:State,exportedAt:string){
 const state=normalizeState(input),{floor}=assessState(state);
 const cell=(key:string)=>{
  const value=state.matrix[key];
  if(!value)return "Unresolved";
  if(value===na)return state.explanations[key]?.trim()?`${value}: ${state.explanations[key].trim()}`:"Unresolved — not applicable selected without an explanation";
  return value;
 };
 return `# AI Continuation and Retirement Decision Record

Exported: ${exportedAt}

Educational decision aid only. Not legal, privacy, security, procurement, employment, accessibility, records, financial, safety, or organizational approval.

## Provisional decision floor
${floor}

${evidenceAreas.map(area=>`## ${area}
${gates.map(g=>`- ${g}: ${cell(`${area}::${g}`)}`).join("\n")}`).join("\n\n")}

## Exact AI use, purpose, people, owner, and authoritative record
${state.records.system||"Not recorded"}

## Current outcome, quality, harm, incident, complaint, and override evidence
${state.records.evidence||"Not recorded"}

## Authority, data, provider, model, configuration, and dependency changes
${state.records.change||"Not recorded"}

## Rollback, replacement, data return/deletion, continuity, and archive plan
${state.records.exit||"Not recorded"}

## Notice, challenge, support, monitoring, stop owner, and next review
${state.records.control||"Not recorded"}

## Selected bounded disposition
${state.disposition||"Not selected"}`;
}
