export default function PassTurnButton({disabled,onPass,className=''}:{disabled:boolean;onPass:()=>void;className?:string}) {
  return <button type="button" disabled={disabled} onClick={onPass} className={`items-center justify-center rounded-md border border-[#d1e4ca] bg-[#fff9e4] px-3 py-1 text-[10px] font-extrabold text-[#15512b] disabled:opacity-35 dark:border-[#6c9470] dark:bg-[#233b29] dark:text-[#e2f5d6] sm:text-xs ${className}`}>Pass</button>;
}
