import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reconcileDraft } from '../shared/draft.js';
import { makeMatch,reconcilePlayers,startMatch,passTurn } from '../server/match-engine.js';
import type { BoardTile,Placement } from '../shared/match.js';

test('A private draft survives turn changes and drops only occupied or unowned tiles',()=>{
  const rack=[{id:'a',letter:'A',value:1},{id:'b',letter:'?',value:0}];
  const placements:Placement[]=[{tileId:'a',row:7,col:7},{tileId:'b',row:7,col:8,letter:'T'}];
  const board:(BoardTile|null)[]=Array(225).fill(null);
  assert.equal(reconcileDraft(placements,board,rack),placements,'Unchanged drafts retain their identity across syncs.');
  board[112]={id:'other',letter:'C',value:3,blank:false,uid:2};
  const reconciled=reconcileDraft(placements,board,rack);
  assert.deepEqual(reconciled,[placements[1]]);assert.equal(reconciled[0].letter,'T');
  assert.deepEqual(reconcileDraft(reconciled,board,[]),[]);
  assert.equal(placements.length,2);assert.equal(board.filter(Boolean).length,1);assert.equal(rack.length,2);
});

test('Every seat can start a three/four-player match, followed by a fixed round robin',()=>{
  for(const count of [3,4])for(let drawn=0;drawn<count;drawn++){
    const state=makeMatch('English');const players=Array.from({length:count},(_,index)=>({uid:index+1,name:`Player ${index+1}`}));
    reconcilePlayers(state,players,1000);const before=[...state.order];
    startMatch(state,1,2000,max=>{assert.equal(max,count);return drawn;});
    const expected=[...before.slice(drawn),...before.slice(0,drawn)];
    assert.deepEqual(state.order,expected);assert.equal(state.currentUid,expected[0]);assert.equal(state.moves[0].uid,1,'The host starts the match even if another seat wins the draw.');
    for(let turn=1;turn<=count;turn++){passTurn(state,2000+turn);assert.equal(state.currentUid,expected[turn%count]);}
    assert.equal(state.phase,'playing');
  }
});

test('Two-player matches retain their existing start; an invalid draw cannot start play',()=>{
  const state=makeMatch('English');reconcilePlayers(state,[{uid:10,name:'Host'},{uid:20,name:'Friend'}],1000);
  startMatch(state,10,2000,()=>{throw new Error('A two-player match needs no draw.');});assert.equal(state.currentUid,10);
  const invalid=makeMatch('English');reconcilePlayers(invalid,[{uid:1,name:'A'},{uid:2,name:'B'},{uid:3,name:'C'}],1000);
  assert.throws(()=>startMatch(invalid,1,2000,()=>99),/draw/);assert.equal(invalid.phase,'waiting');
});
