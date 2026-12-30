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
