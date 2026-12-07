import { UsersRound } from 'lucide-react';
import Logo from './Logo';
import GameBoard from './GameBoard';

const avatarColors = ['from-[#69b548] to-[#459a33] -rotate-6', 'from-[#369fee] to-[#2481d0] rotate-4', 'from-[#c76e84] to-[#af4965] -rotate-5', 'from-[#e1ad37] to-[#c68a16] rotate-8', 'from-[#9671c6] to-[#7252a8] -rotate-4', 'from-[#39b79f] to-[#218b7c] rotate-5'];

export default function BrandPanel() {
  return <aside aria-label="Play Scrabbai with friends" className="hidden min-h-svh min-w-0 flex-col justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_45%,#12613255,transparent_70%),linear-gradient(120deg,#0c4b29,#00391b)] px-10 py-8 text-[#fff9e4] lg:flex">
    <div className="mx-auto w-full max-w-[440px]">
      <div className="flex justify-center"><Logo /></div>
      <div className="mt-6 text-center">
        <h2 className="text-[clamp(30px,3vw,44px)] leading-tight font-black tracking-[-.75px]">Play with friends.</h2>
        <p className="mt-1 text-[clamp(18px,1.7vw,26px)] font-semibold tracking-tight">Word games for 2–4 players.</p>
      </div>
      <GameBoard />
      <div className="mt-6 flex justify-center gap-3" aria-hidden="true">
        {[...'GELATZ'].map((letter, index) => <span key={letter} className={`grid size-12 place-items-center rounded-full border-[3px] border-[#fff9e4] bg-linear-to-r text-[26px] leading-none font-extrabold shadow-[inset_2px_3px_5px_#ffffff50,0_5px_6px_#00281099] ${avatarColors[index]}`}>{letter}</span>)}
      </div>
    </div>
    <div className="mx-auto mt-8 flex w-full max-w-[440px] items-center gap-2.5 text-base font-extrabold"><UsersRound size={22} strokeWidth={2.5} aria-hidden="true" /><span>2–4 players</span></div>
  </aside>;
}
