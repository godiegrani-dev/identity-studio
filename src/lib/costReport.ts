export type Provider = "openai" | "fal" | "xai";
export type Row = {
  day:string; provider:Provider; model:string; operation:string; quality:string|null;
  people:number; calls:number; unverified:number; images:number; failed:number;
  uncertain:number; pending:number; cost:number;
};
export type Report = {
  attempts?:Record<Provider,Array<{operation:string;quality:string|null;id:string;at:string;model:string;refs:number;people:number;
    category:string|null;outcome:string|null;status:number|null;ms:number|null;
    cost:number|null;ticks:number|null}>|null>;
  today:string; start:string; rows:Row[];
  funds:Partial<Record<Provider,{at:string; balance:number; pending:number; live?:boolean}>>;
};

export function totals(rows:Row[]) {
  const sum = {cost:0,images:0,failed:0,uncertain:0,pending:0,unverified:0,calls:0};
  for (const row of rows) {
    sum.cost+=row.cost;
    sum.pending+=row.pending;
    sum.calls+=row.calls;
    sum.unverified+=row.unverified;
    if (row.operation==="analysis" || row.operation==="preview_text") continue;
    sum.images+=row.images;
    sum.failed+=row.failed;
    sum.uncertain+=row.uncertain;
  }
  return sum;
}

export function sceneCosts(rows:Row[], provider:Provider, balance?:number) {
  const groups = new Map<string,Row[]>();
  for (const row of rows) {
    if (row.operation!=="scene" || row.provider!==provider) continue;
    const key = [row.model,row.quality,row.people].join("|");
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(row);
  }
  return Array.from(groups.values()).map(group=>{
    const {images,cost,pending,calls,failed,uncertain} = totals(group);
    const mean = images && !pending ? cost/images : null;
    const remaining = mean && balance!==undefined ? Math.max(0,Math.floor(balance/mean + 1e-9)) : null;
    const {model,quality,people} = group[0];
    return {model,quality,people,images,mean,remaining,calls,failed,uncertain,pending,cost};
  });
}
