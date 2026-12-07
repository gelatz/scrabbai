export default function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap ${compact ? 'gap-2' : 'gap-3'}`} aria-label="Scrabbai">
      <span aria-hidden="true" className={`relative block shrink-0 ${compact ? 'h-11 w-11' : 'h-[clamp(120px,12vw,185px)] w-[clamp(120px,12vw,185px)]'}`}>
        <span className={`absolute top-0 left-0 block -rotate-12 border-2 border-[#7ed36b] bg-linear-to-br from-[#38b13d] to-[#07551b] shadow-[inset_2px_2px_3px_#cfff9170,0_5px_9px_#00261577] ${compact ? 'h-8 w-8 rounded-[9px]' : 'h-[75%] w-[75%] rounded-[27px]'}`}>
          <span className={`absolute top-[5%] left-[15%] leading-none text-[#fffce1] ${compact ? 'text-lg' : 'text-[clamp(35px,3.7vw,58px)]'}`}>✦</span>
        </span>
        <span className={`absolute right-0 bottom-0 grid rotate-8 place-items-center border-2 border-[#fffde7] bg-linear-to-br from-[#fffde6] to-[#ffedb7] pb-1 leading-none font-black text-[#00511b] ${compact ? 'h-8 w-8 rounded-[8px] text-[27px] shadow-[0_3px_0_#bba257,0_5px_5px_#001a1040]' : 'h-[75%] w-[75%] rounded-[27px] text-[clamp(74px,7.2vw,112px)] shadow-[inset_-3px_-4px_3px_#e0c77a90,0_7px_0_#bba257,0_12px_10px_#001a1099]'}`}>S</span>
      </span>
      <span className={`leading-tight font-black ${compact ? 'text-[28px] tracking-[-1px] text-forest' : 'text-[clamp(49px,6.5vw,104px)] tracking-[-4px] text-[#fff9e4]'}`}>Scrabbai</span>
    </span>
  );
}
