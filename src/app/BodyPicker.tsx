import {builds, strengths, outfits, type BodySettings} from "@/lib/bodySettings";

type Props = {value:BodySettings; onChange:(value:BodySettings)=>void; disabled:boolean; editing?:boolean; expanded?:boolean};

export default function BodyPicker({value,onChange,disabled,editing,expanded}:Props) {
  function field(key:keyof BodySettings,label:string,choices:Record<string,string>) {
    return <label>{label}
      <select disabled={disabled} value={value[key]} onChange={e=>onChange({...value,[key]:e.target.value})}>
        {Object.entries(choices).map(([id,text])=><option key={id} value={id}>{text}</option>)}
      </select>
    </label>;
  }
  return <details className="body-picker" open={expanded}>
    <summary>Personalizar complexión · {builds[value.build]}</summary>
    {field("build","Complexión",builds)}
    {value.build!=="original" && field("strength","Intensidad",strengths)}
    {field("outfit","Vestuario para las tres tomas de cuerpo",outfits)}
    <p className="description">Para identidades adultas. La complexión se usa también en escenas. El vestuario deportivo se limita a la ficha.
      {editing && " Los cambios se aplican a las próximas generaciones. Las fotos guardadas se conservan."}</p>
  </details>;
}
