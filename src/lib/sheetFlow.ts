import type {Profile} from "../app/sheet";

type Batch = NonNullable<Profile["sheetBatch"]>;
type Shots = Record<string,string>;
const faces = (shots:Shots = {}) => Object.fromEntries(Object.entries(shots).filter(([id])=>id.startsWith("face-")));
const bodies = ["body-front","body-side","body-back"];

// Until all three replacements are accepted, the scene generator sees the original sheet.
export function approvedForReview(profile:Profile):Shots {
  const change = profile.sheetBatch?.replacement;
  return change ? {...faces(profile.visualSheet), ...faces(change.drafts), ...change.accepted} : profile.visualSheet ?? {};
}

export function resumeBatch(profile:Profile, defaults:Pick<Batch,"engine"|"quality">):Batch {
  const last=profile.sheetBatch;
  const drafts = Object.fromEntries(Object.entries(last?.drafts ?? {}).filter(([id])=>last?.replacement || !profile.visualSheet?.[id]));
  return {
    ...defaults, ...last, paused:false, body:last?.body ?? profile.body,
    drafts, rejected:(last?.rejected ?? []).filter(id=>drafts[id]), revision:crypto.randomUUID(),
  };
}

export function startReplacement(state:Batch):Batch {
  if (state.replacement) throw Error("Ya hay un ajuste pendiente.");
  return {...state, paused:false, drafts:{}, rejected:[],coveredViews:undefined,
    replacement:{drafts:state.drafts,rejected:state.rejected,body:state.body,accepted:{}}};
}

export function cancelReplacement(profile:Profile):Profile {
  const state=profile.sheetBatch!;
  const old=state.replacement!;
  return {...profile,sheetBatch:Object.keys(old.drafts).length ? {
    ...state,body:old.body,drafts:old.drafts,rejected:old.rejected,replacement:undefined,
    blockedStep:undefined,cooldown:undefined,
  } : undefined};
}

export function reviewShot(profile:Profile,id:string,accept:boolean) {
  const batch=profile.sheetBatch!;
  const drafts={...batch.drafts};
  const path=drafts[id];
  if (!path || batch.rejected.includes(id)) throw Error("Esta toma ya se revisó.");
  const rejected=[...batch.rejected];
  const visualSheet={...profile.visualSheet};
  const change=batch.replacement;
  const accepted={...change?.accepted};
  if (accept) {
    if (change) accepted[id]=path;
    else visualSheet[id]=path;
    delete drafts[id];
  } else rejected.push(id);
  const pending=Object.keys(drafts).some(key=>!rejected.includes(key));
  // Review can begin before the final generation. Never close or retry an incomplete batch.
  const complete = change
    ? bodies.every(key=>accepted[key] || drafts[key])
    : ["face-front","face-left-three-quarter","face-right-three-quarter","face-left-profile","face-right-profile",...bodies]
      .every(key=>visualSheet[key] || drafts[key]);
  const done=complete && !pending && !rejected.length;
  let next:Profile={...profile,visualSheet,sheetBatch:{...batch,drafts,rejected,
    replacement:change ? {...change,accepted} : undefined}};
  const retired:string[]=[];
  if (done) {
    next.body=batch.body ?? profile.body;
    next.sheetBatch=undefined;
    if (change) {
      if (!bodies.every(key=>accepted[key])) throw Error("Faltan tomas de cuerpo.");
      for (const key of bodies) {
        if (visualSheet[key]) retired.push(visualSheet[key]);
        if (change.drafts[key]) retired.push(change.drafts[key]);
        visualSheet[key]=accepted[key];
      }
      const portraits=faces(change.drafts);
      if (Object.keys(portraits).length) next.sheetBatch={...batch,replacement:undefined,
        drafts:portraits,rejected:change.rejected.filter(key=>portraits[key])};
    }
  }
  return {next,retry:complete && !pending && !done,retired};
}
