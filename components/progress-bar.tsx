export default function ProgressBar({value,max=100,label,tone='purple'}:{value:number;max?:number;label:string;tone?:string}){
 const pct=max>0?Math.min(100,Math.max(0,Math.round(value/max*100))):0;
 return <div className="qm-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value,max)}><span className={'qm-progress-fill qm-progress-'+tone} style={{width:pct+'%'}}/></div>;
}
