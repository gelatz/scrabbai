export const playerColors=['#d3c330','#854ebf','#3eb0b4','#cc4390'] as const;
export type PlayerColor=typeof playerColors[number];

export function playerColorInk(color:PlayerColor):'#000000'|'#ffffff' {
  const rgb=[1,3,5].map(offset=>parseInt(color.slice(offset,offset+2),16)/255)
    .map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
  const luminance=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
  return 1.05/(luminance+.05)>=4.5?'#ffffff':'#000000';
}
