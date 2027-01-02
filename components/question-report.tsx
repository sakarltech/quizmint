import ProgressBar from './progress-bar';
export type QuestionInsight={prompt:string;responses:number;incorrect:number;correct?:number;percentCorrect?:number};
/** Bar chart of real submission data: % correct per question, hardest highlighted. */
export default function QuestionReport({insights}:{insights:QuestionInsight[]}){
 if(!insights.length)return null;
 const rows=insights.map(item=>{const correct=item.correct??item.responses-item.incorrect;const percent=item.percentCorrect??(item.responses?Math.round(correct/item.responses*100):0);return {...item,correct,percent};});
 const hardest=Math.min(...rows.map(r=>r.percent));
 return <div className="qm-question-report">
  {rows.map((item,index)=>{const isHardest=item.percent===hardest&&rows.length>1;return <div key={index} className={'qm-question-report-row'+(isHardest?' is-hardest':'')}>
   <div className="qm-progress-label"><span>{item.prompt}{isHardest&&<span className="qm-chip qm-hardest-chip">Hardest question</span>}</span><span><strong>{item.percent}% correct</strong> · {item.correct} of {item.responses}</span></div>
   <ProgressBar value={item.percent} max={100} label={'Percent correct: '+item.prompt} tone={item.percent>=70?'mint':item.percent>=40?'yellow':'purple'}/>
   <p className="fine">{item.incorrect} of {item.responses} incorrect</p>
  </div>;})}
 </div>;
}
