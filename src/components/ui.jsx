import {useEffect,useRef,useState} from 'react';import {X,TrendingUp,TrendingDown,Minus} from 'lucide-react';
export const cx=(...a)=>a.filter(Boolean).join(' ');
export const Card=({className,children})=><div className={cx('rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,.03)]',className)}>{children}</div>;
const T={Normal:'emerald',Warning:'orange',Critical:'red',Low:'sky',Open:'red',Acknowledged:'amber',Resolved:'emerald'};
const C={emerald:'bg-emerald-50 text-emerald-700 ring-emerald-200',orange:'bg-orange-50 text-orange-700 ring-orange-200',red:'bg-red-50 text-red-700 ring-red-200',sky:'bg-sky-50 text-sky-700 ring-sky-200',amber:'bg-amber-50 text-amber-700 ring-amber-200',slate:'bg-slate-100 text-slate-600 ring-slate-200'};
export const Badge=({v,tone,children})=><span className={cx('inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ring-1 whitespace-nowrap',C[tone||T[v]||'slate'])}>{children||v}</span>;
export const Tip=({text,children})=><span title={text} className="underline decoration-dotted decoration-slate-400 cursor-help">{children}</span>;
export const Btn=({v='primary',className,...p})=><button {...p} className={cx('inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition duration-150 disabled:cursor-not-allowed disabled:opacity-40',
 v==='primary'?'bg-teal-700 text-white shadow-sm shadow-teal-900/10 hover:bg-teal-800 active:bg-teal-900':v==='danger'?'bg-red-600 text-white shadow-sm hover:bg-red-700':'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50',className)}/>;
export const Empty=({text})=><div className="py-10 text-center text-sm text-slate-500">{text}</div>;
export const Skeleton=()=><div className="space-y-4 animate-pulse">{[1,2,3].map(i=><div key={i} className="h-32 bg-slate-200/70 rounded-2xl"/>)}</div>;
export function useReady(ms=450){const [r,s]=useState(false);useEffect(()=>{const t=setTimeout(()=>s(true),ms);return()=>clearTimeout(t)},[]);return r}
export const SimTag=()=><Badge tone="slate">Simulated data</Badge>;
export function Modal({title,onClose,children}){
 const dialogRef=useRef(null),closeRef=useRef(onClose);
 closeRef.current=onClose;
 useEffect(()=>{
  const previous=document.activeElement,dialog=dialogRef.current;
  const focusable=()=>Array.from(dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'));
  dialog.querySelector('[data-modal-close]')?.focus();
  const onKeyDown=e=>{
   if(e.key==='Escape'){e.preventDefault();closeRef.current();return}
   if(e.key!=='Tab')return;
   const items=focusable();if(!items.length){e.preventDefault();dialog.focus();return}
   const first=items[0],last=items[items.length-1];
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  };
  addEventListener('keydown',onKeyDown);
  return ()=>{removeEventListener('keydown',onKeyDown);previous?.focus?.()};
 },[]);
 const titleId='modal-title';
 return <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/50 p-0 sm:items-center sm:p-4" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="max-h-[92dvh] w-full max-w-xl overflow-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl" onMouseDown={e=>e.stopPropagation()}>
   <div className="sticky top-0 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4"><h3 id={titleId} className="font-semibold text-navy-900">{title}</h3><button type="button" data-modal-close onClick={onClose} aria-label="Close"><X size={18}/></button></div>
   <div className="p-5">{children}</div></div></div>}
export function StatCard({icon:I,label,tip,value,unit,status,trend,sub}){
 const Tr=trend>0?TrendingUp:trend<0?TrendingDown:Minus;
 return <Card className="min-h-[152px] p-4 transition-shadow hover:shadow-md sm:p-5"><div className="flex items-start justify-between gap-2"><div className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-800 ring-1 ring-teal-700/5"><I size={19}/></div><Badge v={status}/></div>
  <p className="mt-4 text-xs font-medium text-slate-500">{tip?<Tip text={tip}>{label}</Tip>:label}</p>
  <p className="mt-0.5 text-[26px] font-semibold leading-tight tracking-tight text-navy-900">{value}<span className="ml-1 text-sm font-medium text-slate-500">{unit}</span></p>
  <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">{trend!==undefined&&<Tr size={13} className="text-slate-400"/>}{sub}</p></Card>}
