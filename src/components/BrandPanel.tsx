import { UsersRound } from 'lucide-react';
import Logo from './Logo';
import GameBoard from './GameBoard';

const avatarColors = ['from-[#69b548] to-[#459a33] -rotate-6', 'from-[#369fee] to-[#2481d0] rotate-4', 'from-[#c76e84] to-[#af4965] -rotate-5', 'from-[#e1ad37] to-[#c68a16] rotate-8'];

export default function BrandPanel() {
  return <aside aria-label="Play Scrabbai with friends" className="hidden min-h-svh flex-col justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_45%,#12613255,transparent_70%),linear-gradient(120deg,#0c4b29,#00391b)] px-[7%] py-12 text-[#fff9e4] md:flex">
    <div className="mx-auto w-full max-w-[650px]">
      <div className="flex justify-center"><Logo /></div>
      <div className="mt-10 text-center">
        <h2 className="whitespace-nowrap text-[clamp(30px,4.65vw,74px)] leading-tight font-black tracking-[-1.5px]">Play with friends.</h2>
        <p className="mt-1 whitespace-nowrap text-[clamp(19px,2.75vw,44px)] font-semibold tracking-tight">Word games for 2–4 players.</p>
      </div>
      <GameBoard />
      <div className="mt-9 flex justify-center gap-[clamp(12px,1.3vw,20px)]" aria-hidden="true">
        {['Y', 'A', 'M', 'S'].map((letter, index) => <span key={letter} className={`grid size-[clamp(48px,4.9vw,78px)] place-items-center rounded-full border-[5px] border-[#fff9e4] bg-linear-to-r text-[clamp(27px,2.8vw,44px)] leading-none font-extrabold shadow-[inset_2px_3px_5px_#ffffff50,0_5px_6px_#00281099] ${avatarColors[index]}`}>{letter}</span>)}
      </div>
    </div>
    <div className="mt-12 flex items-center gap-4 text-[clamp(18px,1.8vw,28px)] font-extrabold"><UsersRound size={31} strokeWidth={2.5} aria-hidden="true" /><span>2–4 players</span></div>
  </aside>;
}
