const palettes=[['#7c3aed','#c4b5fd'],['#0f766e','#6ee7b7'],['#b45309','#fcd34d'],['#123c4c','#67e8f9'],['#be185d','#f9a8d4'],['#1d4ed8','#93c5fd']];
export function coverPalette(seed=''){let h=0;for(const c of seed)h=(h*31+c.charCodeAt(0))>>>0;return palettes[h%palettes.length];}
export default function QuizCover({subject,title}:{subject?:string;title?:string}){
 const [a,b]=coverPalette((subject||'')+(title||''));
 return <div className="qm-quiz-cover" aria-hidden="true" style={{background:`linear-gradient(135deg,${a},${b})`}}><span>{(subject||'QuizMint').slice(0,24)}</span><i>?</i></div>;
}
