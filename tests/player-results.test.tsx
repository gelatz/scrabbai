import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { makeMatch,reconcilePlayers,startMatch,publicMatch } from '../server/match-engine.js';
import { analyzeMove } from '../shared/match.js';
import { playerColors,playerColorInk } from '../shared/player-colors.js';
import { finalStandings } from '../shared/results.js';
import MatchBoard from '../src/components/MatchBoard.js';
import MatchResultsDialog from '../src/components/MatchResultsDialog.js';

const players=[1,2,3,4].map(uid=>({uid,name:`Player ${uid}`}));
test('Lobby colors are unique, stable through syncs/rejoins and serialized for every player',()=>{
  const state=makeMatch('English');
  for(let count=1;count<=4;count++)reconcilePlayers(state,players.slice(0,count),1000+count);
  assert.deepEqual(Object.values(state.colors).sort(),[...playerColors].sort());
  const assigned={...state.colors};const version=state.version;
  reconcilePlayers(state,players,2000);assert.deepEqual(state.colors,assigned);assert.equal(state.version,version);
  const restored=JSON.parse(JSON.stringify(state));reconcilePlayers(restored,players,3000);assert.deepEqual(restored.colors,assigned);
  const historical=JSON.parse(JSON.stringify(state));historical.colors={1:'#d3c330',2:'#854ebf',3:'#3eb0b4',4:'#cc4390'};
  reconcilePlayers(historical,players,3000);assert.deepEqual(historical.colors,{1:'#ffea24',2:'#9734ff',3:'#30f8ff',4:'#ff3aa9'},'Existing players keep their color family when the brighter palette is applied.');
  const upgradedVersion=historical.version;reconcilePlayers(historical,players,3001);assert.equal(historical.version,upgradedVersion,'Palette upgrades happen once.');
  historical.colors[4]='#ffea24';reconcilePlayers(historical,players,3002);assert.equal(new Set(Object.values(historical.colors)).size,4,'Mixed palette updates cannot leave two players with the same color.');
  for(const player of players)assert.deepEqual(publicMatch(restored,player.uid,3000).colors,assigned);
  reconcilePlayers(state,players.slice(0,3),4000);assert(!state.colors[4]);
  reconcilePlayers(state,[...players.slice(0,3),{uid:5,name:'New seat'}],5000);
  assert.equal(new Set(Object.values(state.colors)).size,4);for(const uid of [1,2,3])assert.equal(state.colors[uid],assigned[uid]);
});

test('Legacy rooms get persistent colors; played letters keep their owner when a word is extended',()=>{
  const state=makeMatch('English');reconcilePlayers(state,players.slice(0,2),1000);
  const rack=[...'CAT'].map((letter,index)=>({id:`tile-${index}`,letter,value:1}));
  const cat=analyzeMove(state.board,rack,rack.map((tile,index)=>({tileId:tile.id,row:7,col:index+6})),1,'English');
  const cats=analyzeMove(cat.board,[{id:'s',letter:'S',value:1}],[{tileId:'s',row:7,col:9}],2,'English');state.board=cats.board;
  const legacy=JSON.parse(JSON.stringify(state));delete legacy.colors;delete legacy.participants;
  reconcilePlayers(legacy,players.slice(0,2),2000);assert.equal(Object.keys(legacy.colors).length,2);
  const markup=renderToStaticMarkup(<MatchBoard board={legacy.board} rack={[]} placements={[]} canPlace={false} invalidTileIds={[]} validTileIds={[]} playerColors={legacy.colors} playerNames={legacy.names} onPlace={()=>{}} onRecall={()=>{}}/>);
  assert.equal(markup.split(`data-player-color="${legacy.colors[1]}"`).length-1,3);
  assert.equal(markup.split(`data-player-color="${legacy.colors[2]}"`).length-1,1);
  assert(markup.includes(`border-color:${legacy.colors[1]}`));assert(markup.includes('border-width:3px'));assert(!markup.includes('background-color:'),'Player ownership colors outline the cream tiles rather than filling them.');
  assert(markup.includes('played by Player 1'));assert(markup.includes('played by Player 2'));
  assert.deepEqual(state.board.slice(111,115).map(tile=>tile?.uid),[1,1,1,2]);
  assert.deepEqual(playerColors.map(playerColorInk),['#000000','#ffffff','#000000','#000000']);
});

test('Final rankings preserve ties, negative scores, departed players, and their colors',()=>{
  const state=makeMatch('English');reconcilePlayers(state,players,1000);startMatch(state,1,2000,()=>0);
  const departedColor=state.colors[4];reconcilePlayers(state,players.slice(0,3),3000);assert.equal(state.colors[4],departedColor);
  state.scores={1:10,2:10,3:-4,4:2};state.phase='finished';state.winners=[1,2];
  const rows=finalStandings(publicMatch(state,1,4000));
  assert.deepEqual(rows.map(player=>[player.uid,player.rank,player.winner,player.left]),[[1,1,true,false],[2,1,true,false],[4,3,false,true],[3,4,false,false]]);
  assert.equal(rows[2].color,departedColor);assert.equal(rows[3].score,-4);
  const renderResult=(uid:number)=>renderToStaticMarkup(<MatchResultsDialog standings={finalStandings(publicMatch(state,uid,4000))} uid={uid} busy={false} error="" onPlayAgain={()=>{}} onHome={()=>{}} onViewBoard={()=>{}}/>);
  assert.match(renderResult(1),/>You tied for first!<\/h2>/);
  state.winners=[3];assert.equal(finalStandings(publicMatch(state,3,4000))[0].uid,3,'A forfeit winner remains first even when another player had more points.');
  assert.match(renderResult(3),/>You won!<\/h2>/);assert(!renderResult(1).includes('You won!'),'A non-winner must never receive the winner announcement.');
});
