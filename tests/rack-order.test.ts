import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moveRackTile,orderedRack } from '../src/rack-order.js';

const rack=[...'CATESRO'].map((letter,index)=>({id:`tile-${index}`,letter,value:1}));
const ids=rack.map(tile=>tile.id);

test('Rack drops insert before a tile or at the end without replacing letters',()=>{
  const moved=moveRackTile(ids,ids[0],null);
  assert.deepEqual(moved,[...ids.slice(1),ids[0]]);
  const back=moveRackTile(moved,ids[0],ids[1]);assert.deepEqual(back,ids);
  assert.deepEqual(moveRackTile(ids,ids[5],ids[2]),[ids[0],ids[1],ids[5],ids[2],ids[3],ids[4],ids[6]]);
  assert.deepEqual([...moved].sort(),[...ids].sort());assert.deepEqual(ids,rack.map(tile=>tile.id),'The server rack is never mutated.');
});

test('Unknown targets, foreign tiles, and self-drops cannot lose or duplicate tiles',()=>{
  assert.deepEqual(moveRackTile(ids,'someone-else',null),ids);
  assert.deepEqual(moveRackTile(ids,ids[0],'missing-target'),ids);
  assert.deepEqual(moveRackTile(ids,ids[0],ids[0]),ids);
});

test('Personal order survives fresh sync objects and retains newly drawn tiles',()=>{
  const preferred=moveRackTile(ids,ids[0],null);
  assert.deepEqual(orderedRack(structuredClone(rack),preferred).map(tile=>tile.id),preferred);
  const refreshed=[...rack.slice(2),{id:'drawn',letter:'?',value:0}];
  const actual=orderedRack(refreshed,preferred);
  assert.deepEqual(actual.map(tile=>tile.id),[...ids.slice(2),'drawn']);
  assert.equal(actual.at(-1)?.value,0);
  assert.deepEqual(orderedRack(rack,[ids[2],ids[2],'gone']).map(tile=>tile.id),[ids[2],...ids.filter(id=>id!==ids[2])]);
  assert.deepEqual(orderedRack(rack,[]),rack,'Shuffle can reset the preference to the returned server order.');
});
