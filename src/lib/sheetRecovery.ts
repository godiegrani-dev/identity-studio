export class SheetBlocked extends Error {
  readonly step: string;
  constructor(step: string) {
    super("El filtro de contenido detuvo la ficha en «" + step + "». Revisa las fotos de referencia.");
    this.step = step;
  }
}

export function selectedRefs(originals:string[], choice?:string[]) {
  return originals.filter(path => !choice || choice.includes(path)).slice(0,4);
}

export function canContinue(current:string[], next:string[], blocked:boolean) {
  return next.length>0 && next.length<=4 && (!blocked ||
    next.length!==current.length || next.some(path=>!current.includes(path)));
}

// A change of clothing is only offered for the exact body view that was stopped.
export function coverageOption(step:string|undefined, pending:{id:string; label:string}[],
  outfit:string, covered:string[] = []) {
  const view=pending.find(v=>v.label===step && v.id.startsWith("body-"));
  return view && outfit!=="covered" && !covered.includes(view.id) ? view.id : undefined;
}
