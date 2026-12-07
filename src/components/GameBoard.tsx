const bonuses: Record<number, string> = { 1: 'TW', 6: 'TW', 16: 'TL', 23: 'TL', 33: 'TW', 36: 'TL', 38: 'TW' };
const letters: Record<number, [string, number]> = { 18: ['P', 3], 19: ['L', 1], 20: ['A', 1], 21: ['Y', 4] };

export default function GameBoard({ mini = false }: { mini?: boolean }) {
  return <div role="img" aria-label="A word-game board with centered letter tiles spelling PLAY"
    className={`mx-auto min-w-0 perspective-[850px] ${mini ? 'h-[116px] w-full max-w-[240px] py-2' : 'mt-6 h-[clamp(180px,14vw,220px)] w-full pt-3'}`}>
    <div className={`grid h-full w-full rotate-x-[26deg] grid-cols-8 grid-rows-[repeat(5,minmax(0,1fr))] gap-px border-2 border-[#fbf9d9] bg-[#839768] p-px ${mini ? 'rounded-xl shadow-[0_5px_0_#899956,0_10px_10px_#00200a60]' : 'rounded-[22px] shadow-[0_10px_0_#899956,0_18px_16px_#00200a80]'}`}>
      {Array.from({ length: 40 }, (_, index) => <div key={index}
        className={`relative grid min-h-0 min-w-0 place-items-center font-black first:rounded-tl-lg nth-8:rounded-tr-lg nth-33:rounded-bl-lg last:rounded-br-lg ${mini ? 'text-[7px]' : 'text-[clamp(12px,1.15vw,18px)]'} ${bonuses[index] === 'TW' ? 'rounded-sm bg-linear-to-br from-[#ffb6ca] to-[#ef8ead] text-[#481829]' : bonuses[index] === 'TL' ? 'rounded-sm bg-linear-to-br from-[#a9e5f8] to-[#87c3ec] text-[#093a49]' : 'bg-linear-to-br from-[#e6efcf] to-[#dbe9bc]'}`}>
        {letters[index] ? <span className={`absolute inset-0 z-1 grid place-items-center border border-[#fffee3] bg-linear-to-br from-[#fffce6] to-[#ffedb9] leading-none font-black text-[#063c18] shadow-[inset_-1px_-2px_1px_#e7ca89,0_2px_0_#c6ab60] ${mini ? 'rounded-[4px] text-base' : 'rounded-[10px] text-[clamp(28px,3vw,46px)]'}`}>
          <span className="-translate-y-px">{letters[index][0]}</span><small className="absolute right-[7%] bottom-[7%] text-[25%]">{letters[index][1]}</small>
        </span> : bonuses[index]}
      </div>)}
    </div>
  </div>;
}
