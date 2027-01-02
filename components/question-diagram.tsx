import {useId} from 'react';
import type {Diagram} from '../lib/diagrams';
import {basicDiagramSvg} from '../lib/diagram-svg';
export default function QuestionDiagram({diagram}:{diagram?:Diagram}){
 const id=useId();if(!diagram)return null;
 if(diagram.type==='illustration'){const paint={none:'none',white:'#ffffff',mint:'#9ee5c1',purple:'#c4b5fd',amber:'#fde68a',coral:'#fdba74',blue:'#93c5fd',ink:'#233340'};return <figure className="question-visual ai-diagram educational-illustration"><strong>{diagram.title}</strong><svg viewBox="0 0 600 400" role="img" aria-labelledby={id+'-title '+id+'-desc'}><title id={id+'-title'}>{diagram.title}</title><desc id={id+'-desc'}>{diagram.description}</desc><rect width={600} height={400} fill="#fff"/>{diagram.elements.map((e,i)=>{const style={fill:paint[e.fill],stroke:paint[e.stroke],strokeWidth:2.5,strokeLinecap:'round' as const,strokeLinejoin:'round' as const};if(e.kind==='path')return <path key={i} d={e.d} {...style}/>;if(e.kind==='ellipse')return <ellipse key={i} cx={e.x+e.width/2} cy={e.y+e.height/2} rx={e.width/2} ry={e.height/2} {...style}/>;if(e.kind==='rect')return <rect key={i} x={e.x} y={e.y} width={e.width} height={e.height} rx={6} {...style}/>;if(e.kind==='line')return <line key={i} x1={e.x} y1={e.y} x2={e.x+e.width} y2={e.y+e.height} {...style}/>;return <text key={i} x={e.x} y={e.y} fontSize={18} fontWeight={600} fill={e.fill==='none'?paint.ink:paint[e.fill]}>{e.text}</text>;})}</svg></figure>;}
 if(diagram.type==='image')return <figure className="question-visual ai-diagram"><strong>{diagram.title}</strong><img src={diagram.src} alt={diagram.description} loading="lazy" decoding="async"/></figure>;
 // Basic types use the branded template renderer. Its output is generated
 // from validated data with all text XML-escaped in lib/diagram-svg.ts, so
 // inlining it is safe; the wrapper carries the accessible name.
 return <figure className="question-visual ai-diagram"><div role="img" aria-label={diagram.title+'. '+diagram.description} dangerouslySetInnerHTML={{__html:basicDiagramSvg(diagram)}}/></figure>;
}
