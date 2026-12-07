const bonuses: Record<number, string> = { 1: 'TW', 5: 'TW', 14: 'TL', 20: 'TL', 29: 'TW', 32: 'TL', 34: 'TW' };
const letters: Record<number, [string, number]> = { 15: ['P', 3], 16: ['L', 1], 17: ['A', 1], 18: ['Y', 4] };

export default function GameBoard({ mini = false }: { mini?: boolean }) {
  return (
    <div role="img" aria-label="A word-game board with letter tiles spelling PLAY" className={`mx-auto perspective-[850px] ${mini ? 'h-[98px] w-[225px] py-1' : 'mt-9 h-[clamp(210px,19vw,300px)] w-full pt-3'}`}>
      <div className={`grid h-full w-full rotate-x-[30deg] grid-cols-7 grid-rows-5 gap-[2px] border-[3px] border-[#fbf9d9] bg-[#839768] p-[2px] shadow-[0_10px_0_#899956,0_18px_16px_#00200a80] ${mini ? 'rounded-xl' : 'rounded-[22px]'}`}>
        {Array.from({ length: 35 }, (_, index) => (
          <div key={index} className={`relative grid place-items-center font-black first:rounded-tl-xl nth-7:rounded-tr-xl nth-29:rounded-bl-xl last:rounded-br-xl ${mini ? 'text-[9px]' : 'text-[clamp(14px,1.75vw,27px)]'} ${bonuses[index] === 'TW' ? 'rounded-sm border border-pink-200 bg-linear-to-br from-[#ffb6ca] to-[#ef8ead] text-[#481829]' : bonuses[index] === 'TL' ? 'rounded-sm border border-sky-200 bg-linear-to-br from-[#a9e5f8] to-[#87c3ec] text-[#093a49]' : 'bg-linear-to-br from-[#e6efcf] to-[#dbe9bc]'}`}>
            {letters[index] ? <span className={`absolute bottom-0 z-1 grid h-[140%] w-[105%] rotate-2 place-items-center border-2 border-[#fffee3] bg-linear-to-br from-[#fffce6] to-[#ffedb9] pb-[8%] leading-none font-black text-[#063c18] shadow-[inset_-2px_-3px_2px_#e7ca89,0_5px_0_#c6ab60,0_8px_5px_#3c542580] ${mini ? 'rounded-md text-[26px]' : 'rounded-[14px] text-[clamp(30px,4.25vw,66px)]'}`}>
              {letters[index][0]}<small className="absolute right-[11%] bottom-[12%] text-[31%]">{letters[index][1]}</small>
            </span> : bonuses[index]}
          </div>
        ))}
      </div>
    </div>
  );
}
