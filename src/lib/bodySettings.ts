export const builds = {
  original:"Original", slim:"Esbelta", athletic:"Atlética", curvy:"Curvilínea", full:"Voluptuosa",
};
export const strengths = {subtle:"Sutil", moderate:"Moderada", pronounced:"Pronunciada"};
export const outfits = {swim:"Traje de baño deportivo de una pieza", sport:"Top deportivo y shorts", covered:"Camiseta de manga larga y pantalón deportivo"};
export type BodySettings = {
  build:keyof typeof builds;
  strength:keyof typeof strengths;
  outfit:keyof typeof outfits;
};
export const defaultBody:BodySettings = {build:"original", strength:"subtle", outfit:"swim"};

function option<T extends string>(values:Record<T,string>, value:unknown, fallback:T):T {
  return typeof value==="string" && Object.hasOwn(values,value) ? value as T : fallback;
}

export function readBody(input?:Partial<BodySettings>):BodySettings {
  return {
    build:option(builds,input?.build,defaultBody.build),
    strength:option(strengths,input?.strength,defaultBody.strength),
    outfit:option(outfits,input?.outfit,defaultBody.outfit),
  };
}

const targets = {
  slim:"leaner silhouette", athletic:"athletic build with muscle definition",
  curvy:"more defined natural waist-to-hip curve", full:"fuller, rounded proportions throughout",
};
export function buildDirection(input?:BodySettings) {
  const {build,strength}=readBody(input);
  if (build==="original") return "";
  return "Target build: "+targets[build]+" ("+strength+" change from originals). Preserve face, age, height and limb lengths.";
}

export function bodyViewDirection(input?:BodySettings) {
  const style=readBody(input).outfit;
  const outfit=style==="covered"
    ? "opaque high-neck long-sleeved athletic shirt and full-length straight track pants, both in navy"
    : style==="sport"
    ? "opaque navy high-neck sports top and fitted mid-thigh shorts"
    : "opaque navy one-piece athletic swimsuit with full coverage";
  return [
    "Adult studio reference, full length, barefoot, wearing an "+outfit+".",
    "Stand straight, arms slightly away from sides, feet hip-width apart. Level camera at mid-body, even light, no perspective distortion.",
    buildDirection(input) || "Match the original build.",
  ].join(" ");
}
