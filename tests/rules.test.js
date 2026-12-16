import test from 'node:test';
import assert from 'node:assert/strict';
import { initialGameState, evaluateShot, getRemainingGroupBallIds } from '../src/rules.js';

test('remaining group ball IDs are ordered and exclude pocketed balls',()=>{
  const balls=[
    {id:7,kind:'solid',active:true},
    {id:2,kind:'solid',active:false},
    {id:10,kind:'stripe',active:true},
    {id:1,kind:'solid',active:true},
    {id:8,kind:'eight',active:true}
  ];
  assert.deepEqual(getRemainingGroupBallIds(balls,'solids'),[1,7]);
  assert.deepEqual(getRemainingGroupBallIds(balls,'stripes'),[10]);
  assert.deepEqual(getRemainingGroupBallIds(balls,null),[]);
});

test('break pot retains breaker and keeps table open',()=>{
  const s=initialGameState();
  const next=evaluateShot(s,{pocketed:[{id:1,kind:'solid'}],railHits:0,firstObject:'solid'},{solids:6,stripes:7});
  assert.equal(next.currentPlayer,0);
  assert.equal(next.tableOpen,true);
  assert.equal(next.breakShot,false);
});
test('first legal group pot assigns solids and stripes',()=>{
  const s={...initialGameState(),breakShot:false};
  const next=evaluateShot(s,{pocketed:[{id:3,kind:'solid'}],railHits:1,firstObject:'solid'},{solids:6,stripes:7});
  assert.equal(next.groups[0],'solids');
  assert.equal(next.groups[1],'stripes');
  assert.equal(next.currentPlayer,0);
});
test('cue scratch gives opponent ball in hand',()=>{
  const s={...initialGameState(),breakShot:false,groups:['solids','stripes'],tableOpen:false};
  const next=evaluateShot(s,{pocketed:[{id:0,kind:'cue'}],railHits:1,firstObject:'solid'},{solids:6,stripes:7});
  assert.equal(next.currentPlayer,1);
  assert.equal(next.ballInHand,true);
  assert.equal(next.ballInHandPlaced,false);
});
test('ball in hand stays repositionable until the next shot is resolved',()=>{
  const s={...initialGameState(),breakShot:false,groups:['solids','stripes'],tableOpen:false};
  const foul=evaluateShot(s,{pocketed:[{id:0,kind:'cue'}],railHits:1,firstObject:'solid'},{solids:6,stripes:7});
  const placed={...foul,ballInHandPlaced:true};
  assert.equal(placed.ballInHand,true);
  assert.equal(placed.ballInHandPlaced,true);
  const afterShot=evaluateShot(placed,{pocketed:[],railHits:1,firstObject:'stripe'},{solids:6,stripes:7});
  assert.equal(afterShot.ballInHand,false);
  assert.equal(afterShot.ballInHandPlaced,false);
});
test('early eight ball ends match for opponent',()=>{
  const s={...initialGameState(),breakShot:false,groups:['solids','stripes'],tableOpen:false};
  const next=evaluateShot(s,{pocketed:[{id:8,kind:'eight'}],railHits:1,firstObject:'solid'},{solids:4,stripes:7});
  assert.equal(next.gameOver,true);
  assert.equal(next.winner,1);
});
test('legal eight ball after group clearance wins',()=>{
  const s={...initialGameState(),breakShot:false,groups:['solids','stripes'],tableOpen:false};
  const next=evaluateShot(s,{pocketed:[{id:8,kind:'eight'}],railHits:1,firstObject:'eight'},{solids:0,stripes:7});
  assert.equal(next.gameOver,true);
  assert.equal(next.winner,0);
});

test('hitting the eight ball first before clearing group is a foul',()=>{
  const s={...initialGameState(),breakShot:false,groups:['solids','stripes'],tableOpen:false};
  const next=evaluateShot(s,{pocketed:[],railHits:1,firstObject:'eight'},{solids:2,stripes:5},{solids:2,stripes:5});
  assert.equal(next.lastFoul,'Wrong first contact');
  assert.equal(next.ballInHand,true);
});

test('group is assigned only after a legal pot following the break',()=>{
  const afterBreak={...initialGameState(),breakShot:false};
  const next=evaluateShot(afterBreak,{pocketed:[{id:10,kind:'stripe'}],railHits:0,firstObject:'stripe'},{solids:7,stripes:6});
  assert.equal(next.groups[0],'stripes');
  assert.equal(next.groups[1],'solids');
  assert.equal(next.currentPlayer,0);
});
test('potting only the opponent group does not retain the turn',()=>{
  const s={...initialGameState(),breakShot:false,groups:['solids','stripes'],tableOpen:false};
  const next=evaluateShot(s,{pocketed:[{id:9,kind:'stripe'}],railHits:0,firstObject:'solid'},{solids:7,stripes:6});
  assert.equal(next.currentPlayer,1);
  assert.equal(next.ballInHand,false);
});
