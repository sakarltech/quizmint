'use client';
export const AGE_THEMES=[
 {value:'early-years',label:'Early Years',ages:'Ages 3–5',note:'Playful, very big text and tiles'},
 {value:'primary',label:'Primary',ages:'Ages 5–11',note:'Bright and friendly'},
 {value:'secondary',label:'Secondary',ages:'Ages 11–16',note:'Bold and energetic'},
 {value:'adult',label:'Sixth Form / Adult',ages:'16+ · Professional',note:'Clean and calm'},
 {value:'accessible',label:'Accessible',ages:'Any age',note:'High contrast, large text'},
] as const;
/** Prominent creation step: who the quiz is for, with a live play preview. */
export default function AgeThemePicker({value,onChange,title,disabled=false}:{value:string;onChange:(theme:string)=>void;title?:string;disabled?:boolean}){
 const selected=AGE_THEMES.some(t=>t.value===value)?value:'secondary';
 return <fieldset className="qm-age-picker">
  <legend><span className="eyebrow">STEP 1 · AGE GROUP</span><strong>Who is this quiz for?</strong></legend>
  <p className="fine">Choose the age group first — it sets the fonts, colours and answer-tile size learners see when they play, see their results, and join Arena. You can change it later in quiz settings.</p>
  <div className="qm-age-cards" role="radiogroup" aria-label="Who is this quiz for?">
   {AGE_THEMES.map(t=><label key={t.value} className={'qm-age-card qm-theme-'+t.value+(selected===t.value?' selected':'')}>
    <input type="radio" name="quiz-age-theme" value={t.value} checked={selected===t.value} disabled={disabled} onChange={()=>onChange(t.value)}/>
    <strong>{t.label}</strong><span>{t.ages}</span><small>{t.note}</small>
   </label>)}
  </div>
  <div className={'qm-theme-preview qm-theme-'+selected} aria-label="Preview of how learners will see this quiz">
   <strong>{title||'Your quiz title'}</strong>
   <span className="answer"><span className="letter">A</span><span>Example answer</span></span>
  </div>
 </fieldset>;
}
