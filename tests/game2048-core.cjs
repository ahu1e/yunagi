const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../game2048-core.js');
const state = (cells, extras = {}) => core.normalize({ board: [...cells, ...Array(16).fill(0)].slice(0,16), ...extras });
const constant = () => 0;
const unspawned = result => { const cells = [...result.state.board]; if(result.spawned)cells[result.spawned.index]=0; return cells; };

{
  const first=core.defaultState(), second=core.defaultState();first.board[0]=2;
  assert.equal(second.board[0],0);assert.equal(core.EMPTY.board[0],0);
  assert.ok(Object.isFrozen(core.EMPTY)&&Object.isFrozen(core.EMPTY.board));
  let calls=0;const values=[0,0,.999,.99];
  const game=core.newGame(100,()=>{calls++;return values.shift();});
  assert.equal(calls,4);assert.equal(game.board[0],2);assert.equal(game.board[15],4);
  assert.equal(game.board.filter(Boolean).length,2);assert.equal(game.best,100);assert.equal(game.score,0);assert.equal(game.undo,null);
}
for (const [direction,input,expected,mergeIndex] of [
  ['left',[2,2,0,0],[4,0,0,0],0],
  ['right',[2,2,0,0],[0,0,0,4],3],
  ['up',[2,0,0,0,2],[4,0,0,0,0],0],
  ['down',[2,0,0,0,2],[0,0,0,0,0,0,0,0,0,0,0,0,4],12],
]) {
  const original=state(input), before=structuredClone(original);
  const result=core.move(original,direction,constant);
  assert.equal(result.moved,true,direction);assert.deepEqual(unspawned(result),state(expected).board,direction);
  assert.equal(result.state.score,4);assert.equal(result.state.best,4);assert.deepEqual(result.merged,[mergeIndex]);
  assert.equal(result.motions.length,2);assert.ok(result.motions.every(m=>m.to===mergeIndex&&m.value===2));
  assert.deepEqual(original,before,'moves do not mutate source');
}
for(const [input,expected,gained] of [
  [[2,2,2,2],[4,4,0,0],8],[[2,2,4,0],[4,4,0,0],4],[[4,4,8,8],[8,16,0,0],24],
  [[2,0,2,2],[4,2,0,0],4],[[4,2,2,4],[4,4,4,0],4],[[2,2,4,4],[4,8,0,0],12]
]){
  const result=core.move(state(input),'left',constant);
  assert.deepEqual(unspawned(result),state(expected).board);
  assert.equal(result.state.score,gained);assert.equal(result.motions.length,input.filter(Boolean).length);
  assert.equal(new Set(result.motions.map(m=>m.from)).size,result.motions.length,'every original tile moves once');
}
{
  let calls=0;const random=()=>{calls++;return 0;};
  const initial=state([2,4,8,16],{score:80,best:100,undo:{board:state([4]).board,score:20,continued:true}});
  const result=core.move(initial,'left',random);
  assert.equal(result.moved,false);assert.equal(calls,0);assert.deepEqual(result.state,initial);assert.equal(result.spawned,null);assert.deepEqual(result.merged,[]);
  assert.equal(result.motions.length,4);assert.ok(result.motions.every(m=>m.from===m.to));
  const moved=core.move(initial,'down',random);
  assert.equal(calls,2,'a successful move spawns exactly one tile');
  assert.equal(moved.state.board.filter(Boolean).length,5);assert.ok(moved.spawned);
  assert.deepEqual(moved.state.undo,{board:initial.board,score:80,continued:false});
  const reverted=core.undo(moved.state);assert.deepEqual(reverted.board,initial.board);assert.equal(reverted.score,80);assert.equal(reverted.best,100);assert.equal(reverted.undo,null);
  assert.deepEqual(core.undo(reverted),reverted,'undo is one-step only');
  assert.equal(core.move(initial,'diagonal',random).moved,false);assert.equal(calls,2,'invalid directions consume no randomness');
}
{
  const win=core.move(state([1024,1024],{score:80}),'left',constant);
  assert.equal(win.won,true);assert.equal(win.state.score,2128);assert.equal(win.state.best,2128);
  const continued=core.continueGame(win.state);assert.equal(continued.continued,true);assert.equal(win.state.continued,false);
  assert.equal(core.move(continued,'down',constant).won,false);
  assert.equal(core.undo(win.state).best,2128,'undo keeps earned best score');
  assert.equal(core.undo(win.state).score,80);assert.equal(core.undo(win.state).continued,false);
  const blocked=state([2,4,2,4,4,2,4,2,2,4,2,4,4,2,4,2]);
  assert.equal(core.canMove(blocked),false);assert.equal(core.canMove(blocked.board),false);
  const over=core.move(blocked,'left',()=>{throw Error('gameover consumed RNG');});
  assert.equal(over.over,true);assert.equal(over.moved,false);
  blocked.board[0]=0;assert.equal(core.canMove(blocked),true);
  blocked.board[0]=4;assert.equal(core.canMove(blocked),true,'adjacent matching tiles permit a move');
  const max=state(Array(16).fill(2**30));assert.equal(core.canMove(max),false);
  assert.equal(core.move(max,'left',()=>{throw Error('max tiles consumed RNG');}).over,true);
  assert.equal(core.move(state([2,2],{score:Number.MAX_SAFE_INTEGER-1}),'left',constant).state.score,Number.MAX_SAFE_INTEGER);
}
{
  const dirty={version:99,board:[2,3,-2,Infinity,NaN,1,1.5,'4',null,2**30,2**31,4,8,16,32,64,128],score:-5,best:NaN,continued:'true',extra:'discard',undo:{board:Array(16).fill(2),score:30.9,continued:true,undo:{evil:true}}};
  const clean=core.normalize(dirty);
  assert.deepEqual(clean.board,[2,0,0,0,0,0,0,0,0,2**30,0,4,8,16,32,64]);
  assert.equal(clean.version,1);assert.equal(clean.score,0);assert.equal(clean.best,30);assert.equal(clean.continued,false);assert.equal(clean.undo.score,30);
  assert.equal(Object.hasOwn(clean,'extra'),false);assert.equal(Object.hasOwn(clean.undo,'undo'),false);
  clean.board[0]=64;clean.undo.board[0]=64;assert.equal(dirty.board[0],2);assert.equal(dirty.undo.board[0],2,'normalization detaches source arrays');
  assert.deepEqual(core.normalize(null),core.defaultState());assert.deepEqual(core.normalize([]),core.defaultState());
  assert.equal(core.normalize({undo:{board:[2]}}).undo,null);
  const cycle={board:Array(16).fill(0)};cycle.undo=cycle;
  assert.equal(core.normalize(cycle).undo.board.length,16,'nested/cyclic undo is flattened without recursion');
  for(const random of [()=>NaN,()=>Infinity,()=>-10,()=>1,()=>9000])assert.equal(core.newGame(0,random).board.filter(Boolean).length,2,'bad random values remain bounded');
  const source=fs.readFileSync('game2048-core.js','utf8'), browser={};vm.createContext(browser);vm.runInContext(source,browser);
  assert.equal(typeof browser.Yunagi2048Core.move,'function','UMD attaches browser API');
}
{
  let seed=84204;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const sum=cells=>cells.reduce((total,value)=>total+value,0);
  for(let example=0;example<500;example++){
    const input=state(Array.from({length:16},()=>random()<.3?0:2**(1+Math.floor(random()*6))),{score:Math.floor(random()*10000)});
    const before=structuredClone(input);
    for(const direction of ['left','right','up','down']){
      let calls=0;const result=core.move(input,direction,()=>{calls++;return random();});
      assert.equal(calls,result.moved?2:0,'a move has bounded, predictable randomness');
      assert.equal(sum(result.state.board),sum(input.board)+(result.spawned?.value||0),'moves conserve tile value before spawning');
      assert.deepEqual(input,before);
      assert.equal(result.motions.length,input.board.filter(Boolean).length);
      const totals=Array(16).fill(0), counts=Array(16).fill(0);
      for(const motion of result.motions){
        assert.equal(motion.value,input.board[motion.from]);
        assert.ok(motion.to>=0&&motion.to<16);
        if(direction==='left'||direction==='right')assert.equal(Math.floor(motion.from/4),Math.floor(motion.to/4));
        else assert.equal(motion.from%4,motion.to%4);
        assert.ok(direction==='left'||direction==='up'?motion.to<=motion.from:motion.to>=motion.from);
        totals[motion.to]+=motion.value;counts[motion.to]++;
      }
      assert.deepEqual(totals,unspawned(result),'motion destinations fully explain the resulting board');
      assert.ok(counts.every(count=>count<=2),'a destination merges at most two original tiles');
      assert.deepEqual([...result.merged].sort((a,b)=>a-b),counts.flatMap((count,index)=>count===2?[index]:[]));
      if(result.moved)assert.deepEqual(core.undo(result.state).board,input.board);
    }
  }
}
console.log('PASS: 2048 four-direction moves, single merges, motion mapping, spawn/RNG, win/gameover, undo, score bounds, sanitization, purity and UMD');
