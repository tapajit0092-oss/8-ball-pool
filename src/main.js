import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BALL_R, TABLE_X, TABLE_Z, TABLE_EDGE_X, TABLE_EDGE_Z, BREAK_LINE_X, POCKET_R, POCKET_OUTER_R, POCKET_X, POCKET_Z, CUSHION_THICKNESS, POCKET_JAW_CLEARANCE, CORNER_POCKET_JAW_CLEARANCE, POCKET_JAW_REACH, POCKETS, FIXED_DT, createBall, stepPhysics, applyShot, allStopped, legalCuePosition, calculatePullPower, isInBreakKitchen, pocketJawCurvePoints } from './physics.js';
import { initialGameState, evaluateShot, getRemainingGroupBallIds } from './rules.js';
import { continueTouchAimPoint, getTouchAimDirection } from './touchAim.js';
import './style.css';

// Accept both element IDs and CSS selectors. The spin control uses `.spin-ball`.
const $ = selector => selector.startsWith('.') || selector.startsWith('#')
  ? document.querySelector(selector)
  : document.getElementById(selector);
const app=document.querySelector('#app');
const coarsePointerMedia=window.matchMedia('(pointer: coarse)');
const compactViewportMedia=window.matchMedia('(max-width: 760px)');
const detectTouchPlayMode=()=>navigator.maxTouchPoints>0||coarsePointerMedia.matches||compactViewportMedia.matches;
let touchPlayMode=detectTouchPlayMode();
app.innerHTML=`
<div id="shell">
  <header class="topbar compact-header">
    <div class="brand"><span class="brand-mark">8</span><div>ROYAL <b>POOL</b><small>3D EIGHT BALL</small></div></div>
    <div class="match-info"><span class="live-dot"></span><span id="turn-label">PLAYER 1'S TURN</span><small id="group-label">OPEN TABLE</small></div>
    <div class="top-actions"><button id="online-btn" class="small-btn online-btn">ONLINE PLAY</button><button id="new-game" class="small-btn">NEW RACK</button><button id="help-btn" class="icon-btn" aria-label="Help">?</button></div>
  </header>
  <main class="game-layout">
    <section class="stage">
      <div id="viewport"></div>
      <div class="stage-vignette"></div>
      
      <div class="table-hint" id="table-hint">Drag backwards from the cue ball to aim and set power</div>
      <div class="power-wrap"><span>POWER</span><div class="power-track"><div id="power-fill"></div></div><b id="power-value">0%</b></div>
      <div class="touch-shot-control" id="touch-shot-control" role="group" aria-label="Shot power. Drag right to set power and release to shoot.">
        <div class="touch-shot-heading"><span>SHOT POWER</span><b id="touch-shot-value">0%</b></div>
        <div class="touch-shot-track"><div class="touch-shot-fill" id="touch-shot-fill"></div><span class="touch-shot-thumb" id="touch-shot-thumb"></span></div>
        <small>DRAG RIGHT · RELEASE TO SHOOT</small>
      </div>
      <div class="stage-actions">
        <div class="power-big"><div class="power-big-fill" id="side-power"></div></div>
        <button id="shoot-btn" class="shoot-btn" disabled>TAKE SHOT <span>↗</span></button>
        <button id="pause-btn" class="text-btn">Ⅱ &nbsp; Pause</button>
      </div>
      <div class="side-note" id="side-note" aria-live="polite">Hold and pull back to set your shot.</div>
      <div id="toast"></div>
    </section>
    <div class="match-hud">
      <div class="player-card active" id="p1-card"><div class="avatar">P1</div><div class="player-meta"><b>PLAYER 1</b><small id="p1-group">Not assigned</small><div class="ball-progress" id="p1-progress" aria-label="Player 1 balls remaining"></div></div><span class="turn-dot"></span></div>
      <div class="versus"><span>PLAYER 1</span><b>VS</b><span>PLAYER 2</span></div>
      <div class="player-card" id="p2-card"><div class="avatar blue">P2</div><div class="player-meta"><b>PLAYER 2</b><small id="p2-group">Not assigned</small><div class="ball-progress" id="p2-progress" aria-label="Player 2 balls remaining"></div></div><span class="turn-dot"></span></div>
    </div>
    <button id="spin-open" class="spin-open" aria-label="Cue spin settings"><span class="spin-open-ball">●</span><small>SPIN</small></button>
    <div id="spin-modal" class="spin-modal hidden">
      <div class="spin-modal-card">
        <button id="spin-close" class="spin-close" aria-label="Close">×</button>
        <div class="spin-modal-title">CUE CONTROL</div>
        <div class="spin-card">
          <div class="spin-head"><b>ENGLISH / SPIN</b><button id="reset-spin">RESET</button></div>
          <div class="spin-area"><div class="spin-ball"><div class="spin-cross"></div><div id="spin-dot"></div></div><small>Drag the red dot to select top, back or side spin.</small></div>
        </div>
        <div class="sensitivity-control">
          <label for="cue-sensitivity">CUE SENSITIVITY <b id="sensitivity-value">1.00×</b></label>
          <input id="cue-sensitivity" type="range" min="0.50" max="1.50" step="0.05" value="1.00">
        </div>
      </div>
    </div>
  </main>
  <footer class="footer"><span id="network-mode">LOCAL / ONLINE ROOMS</span><span>FIXED-STEP PHYSICS</span><span>R TO RESET · P TO PAUSE</span></footer>
  <div id="modal" class="modal hidden"><div class="modal-card"><div class="modal-kicker">ROYAL POOL CLUB</div><h1 id="modal-title">YOUR TURN</h1><p id="modal-text"></p><button id="modal-action" class="shoot-btn">CONTINUE</button></div></div>
  <div id="online-modal" class="modal hidden"><div class="modal-card"><button id="online-close" class="close">×</button><div class="modal-kicker">PLAY WITH A FRIEND</div><h1>ONLINE MATCH</h1><p>Create a private room and share its code, or join a friend using their room code. Each room supports two players.</p><div class="online-controls"><button id="create-room" class="shoot-btn">CREATE ROOM</button><div class="join-row"><input id="room-code" maxlength="8" placeholder="ROOM CODE" autocomplete="off"><button id="join-room" class="shoot-btn">JOIN</button></div><div id="online-status">Not connected</div></div></div></div>
  <div id="help-modal" class="modal hidden"><div class="modal-card help-card"><button id="close-help" class="close">×</button><div class="modal-kicker">HOW TO PLAY</div><h1>MASTER THE TABLE</h1><p id="aiming-help">Move your pointer around the cue ball to aim. Hold the mouse and pull away from the cue ball to build power. Release to shoot. Use the spin control to add top, back or side spin.</p><p>Player 1 breaks. The first legal numbered-ball pot after the break assigns solids or stripes. Pot your group to keep your turn. Clear your group before attempting the 8-ball. Scratch, wrong first contact or failing to contact a rail/ball after contact is a foul.</p><button id="close-help-2" class="shoot-btn">GOT IT</button></div></div>
</div>`;
document.documentElement.classList.toggle('touch-play',touchPlayMode);
if(touchPlayMode)$('aiming-help').textContent='Touch and move on the table to aim. Drag the shot-power bar at the bottom, then release to shoot. Use the spin control to add top, back or side spin.';

function getWelcomeInstructions(){
  return touchPlayMode
    ?'Two-player local 8-ball. Touch the table to aim, then drag the shot-power bar at the bottom and release to shoot.'
    :'Two-player local 8-ball. Player 1 breaks. Point in front of the cue ball, pull backwards to build power, then release to shoot.';
}
function syncTouchPlayMode(){
  const next=detectTouchPlayMode();
  if(next===touchPlayMode)return;
  touchPlayMode=next;
  document.documentElement.classList.toggle('touch-play',touchPlayMode);
  $('aiming-help').textContent=touchPlayMode
    ?'Touch and move on the table to aim. Drag the shot-power bar at the bottom, then release to shoot. Use the spin control to add top, back or side spin.'
    :'Move your pointer around the cue ball to aim. Hold the mouse and pull away from the cue ball to build power. Release to shoot. Use the spin control to add top, back or side spin.';
  if(!$('modal').classList.contains('hidden')&&$('modal-title').textContent==='WELCOME TO ROYAL POOL'){
    $('modal-text').textContent=getWelcomeInstructions();
  }
  updatePlayerUI();
}
window.addEventListener('resize',syncTouchPlayMode);
coarsePointerMedia.addEventListener?.('change',syncTouchPlayMode);

const scene=new THREE.Scene();
scene.background=new THREE.Color(0x101b22);
const camera=new THREE.OrthographicCamera(-1.8,1.8,1.8,-1.8,.1,100);
let cameraViewHeight=2.05;
camera.position.set(0,7.2,1.45); camera.lookAt(0,.48,0);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
} catch (error) {
  $('viewport').innerHTML = '<div class="webgl-error">3D graphics could not start. Please enable hardware acceleration or try Chrome/Edge.</div>';
  throw error;
}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.15;
$('viewport').appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xd8f5ff,0x142333,2.35));
const rimLight=new THREE.DirectionalLight(0x5ce3ef,1.15);rimLight.position.set(4,5,-4);scene.add(rimLight);
const keyLight=new THREE.DirectionalLight(0xffe7c4,2.8); keyLight.position.set(-2,9,2); keyLight.castShadow=true; keyLight.shadow.mapSize.set(1024,1024); scene.add(keyLight);
const fill=new THREE.PointLight(0x78d6a7,48,16); fill.position.set(3,3,-2); scene.add(fill);
const mat=(color,roughness=.7,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const wood=mat(0x54251f,.28,.08), woodDark=mat(0x160e14,.34,.04), felt=mat(0xffffff,.96), cushion=mat(0x0e5b34,.76,.02), gold=mat(0xcaa65c,.28,.5), pocketMat=mat(0x020409,1), pocketInner=mat(0x050b12,1);
const sphereGeo=new THREE.SphereGeometry(BALL_R,32,24);
const ballMeshes=new Map();
const balls=[];
const groupHighlightRings=new Map();
let game=initialGameState();
let aiming=false, pointerDown=false, touchAimActive=false, touchAimStartPoint=null, touchAimStartTablePoint=null, touchAimResumePoint=null, touchAimLastPoint=null, touchAimSensitivityBasePoint=null, touchAimStartDirection=null, touchAimMoved=false, aimDirection={x:1,z:0}, lockedAimDirection={x:1,z:0}, shotPower=0, spin={x:0,y:0};
let cueSensitivity=1.0, pullStartPoint={x:0,z:0};
let aimTargetDirection={x:1,z:0};
const pocketAnimations=new Map();
let breakPlacement=true, breakGuideGroup=null;
let cueBallPlacement=false, pendingShot=null, shotEvents=null, firstObject=null, anyContact=false, railCount=0, lastPointer=null;
let accumulator=0, lastTime=performance.now(), paused=false, shotRemainingStart={solids:7,stripes:7};
let onlinePeer=null, onlineConn=null, onlineRole='offline', onlineRoom='', lastNetworkSend=0, lastAimSend=0;
let remoteSnapshotAt=0;
let remoteCueTarget=null;
let groupHighlightKey='', groupHighlightStartedAt=0;
let remoteWinnerShown=false;
const onlineStatus = msg => { const el=$('online-status'); if(el) el.textContent=msg; };
function setOnlineRole(role, room, notification){
  onlineRole=role;onlineRoom=room;
  $('online-btn').textContent=role==='host'?'ROOM '+room:role==='guest'?'CONNECTED':'ONLINE PLAY';
  onlineStatus(role==='host'
    ?onlineConn?.open?`A player joined room ${room}.`:`Room ${room} created. Share this code with your friend.`
    :`You joined room ${room}.`);
  $('online-modal').classList.add('hidden');
  showToast(notification||(role==='host'?`Room code: ${room}`:`You joined room ${room}`));
  updatePlayerUI();
}
function createRoomCode(){return Math.random().toString(36).slice(2,7).toUpperCase();}
async function createOnlineRoom(){
  try{
    const {Peer}=await import('peerjs');
    const code=createRoomCode();
    onlineStatus('Creating private room…');
    onlinePeer=new Peer('royalpool-'+code.toLowerCase(),{debug:0});
    onlinePeer.on('open',()=>{setOnlineRole('host',code);});
    onlinePeer.on('connection',conn=>{
      if(onlineConn){
        conn.on('open',()=>{
          conn.send({type:'room-full'});
          onlineStatus('Room full: only two players can join.');
          showToast('Room is full. A third player was blocked.');
          setTimeout(()=>conn.close(),500);
        });
        return;
      }
      onlineConn=conn;
      conn.on('open',()=>{
        conn.send({type:'welcome',room:code});
        setOnlineRole('host',code,`A player joined room ${code}`);
      });
      conn.on('data',handleNetworkMessage);
      conn.on('close',()=>{
        if(onlineConn!==conn)return;
        onlineConn=null;onlineRole='host';onlineRoom=code;
        onlineStatus(`Room ${code} is open. Waiting for a player.`);
        $('online-btn').textContent='ROOM '+code;
        showToast('Player disconnected. Room is open.');
        updatePlayerUI();
      });
    });
    onlinePeer.on('error',err=>onlineStatus('Connection error: '+err.type+'. Try another room code.'));
  }catch(e){onlineStatus('Could not start online service. Check your connection and reload.');}
}
async function joinOnlineRoom(){
  const code=$('room-code').value.trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(code.length<4){onlineStatus('Enter the 5-character room code.');return;}
  try{
    const {Peer}=await import('peerjs');
    onlineStatus('Connecting to room '+code+'…');
    onlinePeer=new Peer(undefined,{debug:0});
    onlinePeer.on('open',()=>{
      onlineConn=onlinePeer.connect('royalpool-'+code.toLowerCase(),{reliable:true});
      onlineRoom=code;
      onlineConn.on('open',()=>onlineStatus(`Connected. Waiting to join room ${code}…`));
      onlineConn.on('data',handleNetworkMessage);
      onlineConn.on('error',()=>onlineStatus('Could not connect. Check the room code.'));
      const connection=onlineConn;
      connection.on('close',()=>{
        if(onlineConn!==connection)return;
        onlineConn=null;
        if(onlineRole==='offline')return;
        onlineStatus('Host disconnected');showToast('Host disconnected');
        onlineRole='offline';$('online-btn').textContent='ONLINE PLAY';
      });
    });
    onlinePeer.on('error',err=>onlineStatus('Connection error: '+err.type));
  }catch(e){onlineStatus('Could not connect to online service.');}
}
function sendNetwork(payload){if(onlineConn&&onlineConn.open)onlineConn.send(payload);}
function sendAimState(force=false){
  if(onlineRole!=='guest'||!canControlTurn()||game.gameOver||(game.ballInHand&&!game.ballInHandPlaced))return;
  const now=performance.now();
  if(!force&&now-lastAimSend<33)return;
  lastAimSend=now;
  sendNetwork({type:'aim',direction:{x:aimDirection.x,z:aimDirection.z},power:shotPower,aiming});
}
function setRemoteCueTarget(data){
  const d=data?.direction;
  if(!d)return;
  const x=Number(d.x),z=Number(d.z),length=Math.hypot(x,z);
  if(!Number.isFinite(x)||!Number.isFinite(z)||length<=.0001)return;
  remoteCueTarget={
    direction:{x:x/length,z:z/length},
    power:Math.max(0,Math.min(1,Number(data.power)||0)),
    aiming:Boolean(data.aiming)
  };
}
function serialiseGame(){
  return {game,balls:balls.map(b=>({...b})),shotEvents,firstObject,shotRemainingStart,
    cueState:{direction:{x:aimDirection.x,z:aimDirection.z},power:shotPower,aiming}};
}
function applyNetworkSnapshot(data){
  if(onlineRole!=='guest'||!data)return;
  game=data.game;
  breakPlacement=game.breakShot&&game.shotNumber===0&&!data.shotEvents;
  if(breakGuideGroup)breakGuideGroup.visible=breakPlacement;
  const incoming=data.balls||[];
  for(const b of incoming){
    let local=balls.find(x=>x.id===b.id);
    if(!local){local=createBall(b.id,b.x,b.z,b.kind);balls.push(local);createBallMesh(local);}
    Object.assign(local,b);
    const mesh=ballMeshes.get(b.id);if(mesh){mesh.visible=b.active;mesh.position.set(b.x,.666,b.z);}
  }
  shotEvents=data.shotEvents||null;firstObject=data.firstObject||null;shotRemainingStart=data.shotRemainingStart||shotRemainingStart;
  // Only preview the host's cue while the host is aiming; never overwrite the
  // guest's local pointer state during the guest's turn.
  if(game.currentPlayer===0&&data.cueState?.direction){
    setRemoteCueTarget(data.cueState);
  }else{
    remoteCueTarget=null;
  }
  updatePlayerUI();
  if(!game.gameOver)remoteWinnerShown=false;
  if(game.gameOver&&!remoteWinnerShown){
    remoteWinnerShown=true;
    showModal(game.winner===null?'GAME OVER':`PLAYER ${game.winner+1} WINS`,game.message,'CONTINUE');
    $('modal-action').onclick=hideModal;
  }
}
function handleNetworkMessage(msg){
  if(!msg)return;
  if(msg.type==='welcome'&&onlineRole==='offline'){
    const room=msg.room||onlineRoom;
    setOnlineRole('guest',room,`You joined room ${room}`);
    return;
  }
  if(msg.type==='room-full'&&onlineRole==='offline'){
    onlineStatus('Room is full. Only two players can join.');
    showToast('Room is full. Try another room.');
    const connection=onlineConn;onlineConn=null;
    if(connection)connection.close();
    $('online-btn').textContent='ONLINE PLAY';
    return;
  }
  if(msg.type==='snapshot'){applyNetworkSnapshot(msg.state);return;}
  if(onlineRole!=='host')return;
  if(msg.type==='aim'&&game.currentPlayer===1&&allStopped(balls)&&!game.gameOver&&(!game.ballInHand||game.ballInHandPlaced)){
    setRemoteCueTarget(msg);
    return;
  }
  if(msg.type==='shot'&&game.currentPlayer===1&&allStopped(balls)&&!game.gameOver&&(!game.ballInHand||game.ballInHandPlaced)){
    breakPlacement=false;if(breakGuideGroup)breakGuideGroup.visible=false;
    remoteCueTarget=null;aiming=false;guideLine.visible=false;targetLine.visible=false;
    if(drawGuide.contactRing)drawGuide.contactRing.visible=false;
    const cue=balls.find(b=>b.id===0);shotRemainingStart=remainingGroups();
    aimDirection=msg.direction;spin=msg.spin||{x:0,y:0};shotPower=msg.power;
    game.ballInHand=false;game.ballInHandPlaced=false;
    applyShot(cue,aimDirection,shotPower,spin);
    shotEvents={pocketed:[],railHits:0,ballHits:0};firstObject=null;game.shotNumber++;
    shotPower=0;updatePlayerUI();
  }
  if(msg.type==='break-place'&&breakPlacement&&game.currentPlayer===0&&isInBreakKitchen(msg.x,msg.z)&&legalCuePosition(msg.x,msg.z,balls,0)){
    const cue=balls.find(b=>b.id===0);cue.x=msg.x;cue.z=msg.z;cue.vx=cue.vz=0;
    const mesh=ballMeshes.get(0);mesh.position.set(cue.x,.666,cue.z);updatePlayerUI();
  }
  if(msg.type==='place'&&game.currentPlayer===1&&game.ballInHand){
    if(legalCuePosition(msg.x,msg.z,balls,0)){
      const cue=balls.find(b=>b.id===0);cue.active=true;cue.x=msg.x;cue.z=msg.z;cue.vx=cue.vz=0;game.ballInHandPlaced=true;
      const mesh=ballMeshes.get(0);mesh.visible=true;mesh.position.set(cue.x,.666,cue.z);updatePlayerUI();
    }
  }
}
function canControlTurn(){return onlineRole==='offline'||(onlineRole==='host'?game.currentPlayer===0:game.currentPlayer===1);}

let cueGroup=new THREE.Group(); scene.add(cueGroup);
const cueBody= new THREE.Mesh(new THREE.CylinderGeometry(.009,.019,1.32,20),new THREE.MeshPhysicalMaterial({color:0x9b6032,roughness:.24,metalness:.12,clearcoat:.75,clearcoatRoughness:.15}));
cueBody.rotation.x=Math.PI/2; cueGroup.add(cueBody);
const cueTip=new THREE.Mesh(new THREE.CylinderGeometry(.009,.012,.09,12),mat(0xddd0b4,.25)); cueTip.rotation.x=Math.PI/2; cueTip.position.z=.66; cueGroup.add(cueTip);
const cueFerrule=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.035,16),new THREE.MeshPhysicalMaterial({color:0xe6d8b5,roughness:.2,metalness:.18}));
cueFerrule.rotation.x=Math.PI/2;cueFerrule.position.z=.605;cueGroup.add(cueFerrule);
const cueButt=new THREE.Mesh(new THREE.CylinderGeometry(.020,.024,.18,20),new THREE.MeshPhysicalMaterial({color:0x251d28,roughness:.2,metalness:.3,clearcoat:.8}));
cueButt.rotation.x=Math.PI/2;cueButt.position.z=-.53;cueGroup.add(cueButt);
const guideLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.92,depthTest:false}));
scene.add(guideLine);
const targetLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x8be0b2,transparent:true,opacity:.9,depthTest:false}));
scene.add(targetLine);

function updateLinePoints(line,points){
  let position=line.geometry.getAttribute('position');
  if(!position||position.count!==points.length){
    line.geometry.dispose();
    line.geometry=new THREE.BufferGeometry().setFromPoints(points);
    position=line.geometry.getAttribute('position');
    position.setUsage(THREE.DynamicDrawUsage);
  }else{
    points.forEach((point,index)=>position.setXYZ(index,point.x,point.y,point.z));
    position.needsUpdate=true;
  }
  line.geometry.computeBoundingSphere();
}

function makeCanvasBallTexture(number,kind){
  const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=256;
  const c=canvas.getContext('2d');
  c.fillStyle='#ffffff'; c.fillRect(0,0,512,256);
  if(kind==='stripe'){c.fillStyle=ballColor(number);c.fillRect(0,83,512,90);}
  const grad=c.createLinearGradient(0,0,0,256);grad.addColorStop(0,'#ffffff');grad.addColorStop(.48,'#e8e8e8');grad.addColorStop(1,'#b8b8b8');
  if(kind==='solid'){c.fillStyle=ballColor(number);c.fillRect(0,0,512,256);}
  if(number===8){c.fillStyle='#090909';c.fillRect(0,0,512,256);}
  c.fillStyle=grad;c.beginPath();c.arc(256,128,54,0,Math.PI*2);c.fill();
  c.fillStyle='#101010';c.font='bold 58px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(String(number),256,130);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
function ballColor(n){return ({1:'#f4c928',2:'#2459c7',3:'#d52d32',4:'#713a9d',5:'#ef8126',6:'#25834a',7:'#8d2025',8:'#111111',9:'#f4c928',10:'#2459c7',11:'#d52d32',12:'#713a9d',13:'#ef8126',14:'#25834a',15:'#8d2025'})[n]||'#ffffff';}
function createBallMesh(b){
  const tex=b.id===0?null:makeCanvasBallTexture(b.id,b.kind);
  const material=tex?new THREE.MeshPhysicalMaterial({map:tex,roughness:.075,metalness:.025,clearcoat:1,clearcoatRoughness:.045}):new THREE.MeshPhysicalMaterial({color:0xf8f8f5,roughness:.065,clearcoat:1,clearcoatRoughness:.04});
  const mesh=new THREE.Mesh(sphereGeo,material);mesh.castShadow=true;mesh.receiveShadow=true;
  if(b.id===0){
    const spinMark=new THREE.Mesh(new THREE.CircleGeometry(BALL_R*.2,16),new THREE.MeshBasicMaterial({color:0xa43b34,side:THREE.DoubleSide}));
    spinMark.rotation.x=-Math.PI/2;spinMark.position.y=BALL_R+.0004;mesh.add(spinMark);
  }
  mesh.position.set(b.x,.666,b.z);scene.add(mesh);ballMeshes.set(b.id,mesh);return mesh;
}
function buildRack(){
  for(const b of balls){const m=ballMeshes.get(b.id);if(m){scene.remove(m);if(m.material?.map)m.material.map.dispose();m.material?.dispose();}}
  balls.length=0;ballMeshes.clear();
  const cue={...createBall(0,-.86,0,'cue'),spinX:0,spinZ:0};balls.push(cue);
  // Standard 8-ball triangle: 8 in centre, one solid and one stripe in the rear corners.
  const rack=[
    [1,'solid'],[9,'stripe'],[2,'solid'],
    [10,'stripe'],[8,'eight'],[3,'solid'],
    [4,'solid'],[11,'stripe'],[5,'solid'],[12,'stripe'],
    [13,'stripe'],[6,'solid'],[14,'stripe'],[7,'solid'],[15,'stripe']
  ];
  let idx=0;const spacing=BALL_R*2.015;const startX=.43;const startZ=0;
  for(let row=0;row<5;row++){
    for(let col=0;col<=row;col++){
      const [id,kind]=rack[idx++];
      const x=startX+row*spacing*.866;
      const z=startZ+(col-row/2)*spacing;
      balls.push(createBall(id,x,z,kind));
    }
  }
  balls.forEach(createBallMesh);
  cueBallPlacement=false;
}
function tableBox(x,y,z,sx,sy,sz,material,cast=true){
  const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),material);m.position.set(x,y,z);m.castShadow=cast;m.receiveShadow=true;scene.add(m);return m;
}
function tableRoundedBox(x,y,z,sx,sy,sz,material,radius=.025,cast=true){
  const bevel=Math.min(radius,sy*.42,sx*.18,sz*.18);
  const m=new THREE.Mesh(new RoundedBoxGeometry(sx,sy,sz,5,bevel),material);
  m.position.set(x,y,z);m.castShadow=cast;m.receiveShadow=true;scene.add(m);return m;
}
function tableRail(points,y,height,material){
  const shape=new THREE.Shape();
  shape.moveTo(points[0][0],points[0][1]);
  for(let i=1;i<points.length;i++)shape.lineTo(points[i][0],points[i][1]);
  shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false});
  geometry.rotateX(Math.PI/2);
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.y=y+height/2;mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
  return mesh;
}
function buildTable(){
  // Floor and heavy timber cabinet.
  const floor= new THREE.Mesh(new THREE.PlaneGeometry(200,200),mat(0x17181c));floor.rotation.x=-Math.PI/2;floor.position.y=-.25;floor.receiveShadow=true;scene.add(floor);
  tableRoundedBox(0,.43,0,2.82,.22,1.63,wood,.055);
  tableRoundedBox(0,.56,0,2.68,.08,1.49,woodDark,.035);
  const feltCanvas=document.createElement('canvas');feltCanvas.width=512;feltCanvas.height=512;
  const fc=feltCanvas.getContext('2d');
  const clothGradient=fc.createRadialGradient(256,220,35,256,256,390);
  clothGradient.addColorStop(0,'#0d743b');clothGradient.addColorStop(.7,'#086333');clothGradient.addColorStop(1,'#054c28');
  fc.fillStyle=clothGradient;fc.fillRect(0,0,512,512);
  for(let i=0;i<4200;i++){const x=Math.random()*512,y=Math.random()*512,a=.018+Math.random()*.035;fc.fillStyle=`rgba(${Math.random()>.5?'225,255,230':'0,30,12'},${a})`;fc.fillRect(x,y,1+Math.random()*2,1);}
  const feltTex=new THREE.CanvasTexture(feltCanvas);feltTex.wrapS=feltTex.wrapT=THREE.RepeatWrapping;
  feltTex.repeat.set(1/TABLE_EDGE_X,1/(2*TABLE_EDGE_Z));feltTex.offset.set(1,.5);feltTex.colorSpace=THREE.SRGBColorSpace;
  felt.map=feltTex;felt.roughness=.98;
  const clothShape=new THREE.Shape();
  clothShape.moveTo(-TABLE_EDGE_X+POCKET_OUTER_R,TABLE_EDGE_Z);
  clothShape.lineTo(-POCKET_OUTER_R,TABLE_EDGE_Z);
  clothShape.absarc(0,TABLE_EDGE_Z,POCKET_OUTER_R,Math.PI,Math.PI*2,false);
  clothShape.lineTo(TABLE_EDGE_X-POCKET_OUTER_R,TABLE_EDGE_Z);
  clothShape.absarc(TABLE_EDGE_X,TABLE_EDGE_Z,POCKET_OUTER_R,Math.PI,Math.PI*1.5,false);
  clothShape.lineTo(TABLE_EDGE_X,-TABLE_EDGE_Z+POCKET_OUTER_R);
  clothShape.absarc(TABLE_EDGE_X,-TABLE_EDGE_Z,POCKET_OUTER_R,Math.PI/2,Math.PI,false);
  clothShape.lineTo(POCKET_OUTER_R,-TABLE_EDGE_Z);
  clothShape.absarc(0,-TABLE_EDGE_Z,POCKET_OUTER_R,0,Math.PI,false);
  clothShape.lineTo(-TABLE_EDGE_X+POCKET_OUTER_R,-TABLE_EDGE_Z);
  clothShape.absarc(-TABLE_EDGE_X,-TABLE_EDGE_Z,POCKET_OUTER_R,0,Math.PI/2,false);
  clothShape.lineTo(-TABLE_EDGE_X,TABLE_EDGE_Z-POCKET_OUTER_R);
  clothShape.absarc(-TABLE_EDGE_X,TABLE_EDGE_Z,POCKET_OUTER_R,Math.PI*1.5,Math.PI*2,false);
  clothShape.closePath();
  const clothGeometry=new THREE.ExtrudeGeometry(clothShape,{depth:.045,bevelEnabled:false,curveSegments:20});
  clothGeometry.rotateX(Math.PI/2);
  const clothMesh=new THREE.Mesh(clothGeometry,[felt,pocketInner]);
  clothMesh.position.y=.6375;clothMesh.receiveShadow=true;scene.add(clothMesh);
  // Break kitchen: translucent restricted placement area and a clear baulk line.
  breakGuideGroup=new THREE.Group();
  const kitchenMinX=-TABLE_X+BALL_R,kitchenWidth=BREAK_LINE_X-kitchenMinX;
  const kitchen=new THREE.Mesh(new THREE.PlaneGeometry(kitchenWidth,2*(TABLE_Z-BALL_R)),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.035,depthWrite:false}));
  kitchen.rotation.x=-Math.PI/2;kitchen.position.set((kitchenMinX+BREAK_LINE_X)/2,.640,0);breakGuideGroup.add(kitchen);
  const baulkPts=[new THREE.Vector3(BREAK_LINE_X,.646,-(TABLE_Z-BALL_R)),new THREE.Vector3(BREAK_LINE_X,.646,TABLE_Z-BALL_R)];
  const baulkLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints(baulkPts),new THREE.LineBasicMaterial({color:0xf4f5ef,transparent:true,opacity:.94}));
  baulkLine.renderOrder=8;breakGuideGroup.add(baulkLine);
  scene.add(breakGuideGroup);
  // Cushion rails leave six pocket mouths.
  const railY=.70, railH=.16, railT=CUSHION_THICKNESS;
  const sidePocketClearance=POCKET_JAW_CLEARANCE;
  const outerPocketClearance=POCKET_JAW_CLEARANCE-POCKET_JAW_REACH;
  const endRailLength=POCKET_X-2*outerPocketClearance;
  const sideRailLength=2*(POCKET_Z-outerPocketClearance);
  for(const sideZ of [-1,1]){
    const innerZ=sideZ*TABLE_Z,outerZ=sideZ*(TABLE_Z+railT);
    for(const sideX of [-1,1]){
      const cornerJaw=pocketJawCurvePoints(
        {x:sideX*(POCKET_X-CORNER_POCKET_JAW_CLEARANCE),z:innerZ},
        {x:sideX*(POCKET_X-CORNER_POCKET_JAW_CLEARANCE+POCKET_JAW_REACH),z:outerZ},
        {x:sideX*POCKET_X,z:sideZ*POCKET_Z}
      ).slice(1).map(point=>[point.x,point.z]);
      tableRail([
        [sideX*sidePocketClearance,innerZ],
        [sideX*(POCKET_X-CORNER_POCKET_JAW_CLEARANCE),innerZ],
        ...cornerJaw,
        [sideX*outerPocketClearance,outerZ]
      ],railY,railH,cushion);
    }
  }
  for(const sideX of [-1,1]){
    const innerX=sideX*TABLE_X,outerX=sideX*(TABLE_X+railT);
    const innerEnd=POCKET_Z-CORNER_POCKET_JAW_CLEARANCE,outerEnd=innerEnd+POCKET_JAW_REACH;
    const upperJaw=pocketJawCurvePoints(
      {x:innerX,z:innerEnd},
      {x:outerX,z:outerEnd},
      {x:sideX*POCKET_X,z:POCKET_Z}
    ).slice(1).map(point=>[point.x,point.z]);
    const lowerJaw=pocketJawCurvePoints(
      {x:innerX,z:-innerEnd},
      {x:outerX,z:-outerEnd},
      {x:sideX*POCKET_X,z:-POCKET_Z}
    ).slice(1).reverse().slice(1).map(point=>[point.x,point.z]);
    tableRail([
      [innerX,-innerEnd],
      [innerX,innerEnd],
      ...upperJaw,
      [outerX,-outerEnd],
      ...lowerJaw
    ],railY,railH,cushion);
  }
  const pocketWellProfile=[
    new THREE.Vector2(POCKET_OUTER_R,0),
    new THREE.Vector2(POCKET_OUTER_R*.9,-.012),
    new THREE.Vector2(POCKET_R*.9,-.04),
    new THREE.Vector2(POCKET_R*.64,-.08),
    new THREE.Vector2(POCKET_R*.3,-.12)
  ];
  const pocketWellGeometry=new THREE.LatheGeometry(pocketWellProfile,48);
  const pocketWellMaterial=new THREE.MeshStandardMaterial({color:0x050607,roughness:1,side:THREE.DoubleSide});
  const pocketBottomMaterial=new THREE.MeshBasicMaterial({color:0x000000});
  for(const [x,z] of POCKETS){
    const pocketWell=new THREE.Mesh(pocketWellGeometry,pocketWellMaterial);
    pocketWell.position.set(x,.6375,z);scene.add(pocketWell);

    const pocketBottom=new THREE.Mesh(new THREE.CircleGeometry(POCKET_R*.3,40),pocketBottomMaterial);
    pocketBottom.rotation.x=-Math.PI/2;pocketBottom.position.set(x,.5175,z);scene.add(pocketBottom);
  }
  // Rail inlays stop at each pocket jaw.
  for(const z of [-.755,.755]){
    tableBox(-POCKET_X/2,.79,z,endRailLength,.025,.025,gold,false);
    tableBox(POCKET_X/2,.79,z,endRailLength,.025,.025,gold,false);
  }
  for(const x of [-1.34,1.34]){
    tableBox(x,.79,0,.025,.025,sideRailLength,gold,false);
  }
  // Diamonds along the rails.
  for(let i=-4;i<=4;i++){
    for(const z of [-.77,.77]){
      const d=new THREE.Mesh(new THREE.OctahedronGeometry(.018),gold);d.position.set(i*.25,.79,z);scene.add(d);
    }
  }
  // Legs and apron.
  for(const x of [-1.12,1.12])for(const z of [-.55,.55]){
    tableBox(x,-.03,z,.16,.72,.16,wood);
    tableBox(x,-.35,z,.28,.08,.28,woodDark);
  }
}
buildTable();buildRack();

function updatePlayerUI(){
  if(breakGuideGroup)breakGuideGroup.visible=breakPlacement;
  $('turn-label').textContent=`PLAYER ${game.currentPlayer+1}'S TURN`;
  const shootButton=$('shoot-btn');
  if(shootButton)shootButton.disabled=!canControlTurn()||!allStopped(balls)||game.gameOver||(game.ballInHand&&!game.ballInHandPlaced)||!aiming;
  $('group-label').textContent=game.tableOpen?'OPEN TABLE':game.groups[game.currentPlayer]?.toUpperCase()||'OPEN TABLE';
  $('p1-card').classList.toggle('active',game.currentPlayer===0);
  $('p2-card').classList.toggle('active',game.currentPlayer===1);
  $('p1-group').textContent=game.groups[0]||'Not assigned';
  $('p2-group').textContent=game.groups[1]||'Not assigned';
  updateBallProgress(0);
  updateBallProgress(1);
  const nextHighlightKey=`${game.currentPlayer}:${game.groups.join(':')}:${game.shotNumber}:${game.ballInHand}`;
  if(nextHighlightKey!==groupHighlightKey){
    groupHighlightKey=nextHighlightKey;
    groupHighlightStartedAt=performance.now();
  }
  const tableHint=game.ballInHand
    ?game.ballInHandPlaced?'BALL IN HAND: move the cue ball again or aim and shoot':'BALL IN HAND: place the cue ball on a legal spot'
    :breakPlacement?'BREAK: drag the cue ball within the marked left area, then aim and shoot':game.message;
  $('table-hint').textContent=touchPlayMode?`${tableHint} · Touch to aim; use the power bar to shoot`:tableHint;
  const sideNote=$('side-note');
  if(sideNote)sideNote.textContent=game.ballInHand
    ?game.ballInHandPlaced?'You can reposition the cue ball until you shoot.':'Place the cue ball; you can move it again before shooting.'
    :touchPlayMode?'Touch the table to aim. Set power below and release to shoot.':'Hold and pull back to set your shot.';
}
function updateBallProgress(player){
  const group=game.groups[player];
  const ids=getRemainingGroupBallIds(balls,group);
  if(group&&ids.length===0&&balls.some(ball=>ball.id===8&&ball.active))ids.push(8);
  const progress=$(`p${player+1}-progress`);
  const key=ids.join(',');
  if(progress.dataset.ballIds===key)return;
  progress.dataset.ballIds=key;
  progress.replaceChildren(...ids.map(id=>{
    const ball=balls.find(item=>item.id===id);
    const icon=document.createElement('span');
    const kind=ball?.kind==='stripe'?'stripe':id===8?'eight':'solid';
    icon.className=`progress-ball ${kind}`;
    icon.style.setProperty('--ball-color',ballColor(id));
    icon.textContent=String(id);
    icon.setAttribute('aria-hidden','true');
    return icon;
  }));
  progress.setAttribute('aria-label',`Player ${player+1}: ${ids.length} target balls remaining`);
}
function showModal(title,text,action='CONTINUE'){
  $('modal-title').textContent=title;$('modal-text').textContent=text;$('modal-action').textContent=action;$('modal').classList.remove('hidden');
}
function hideModal(){$('modal').classList.add('hidden');}
function showToast(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>$('toast').classList.remove('show'),1400);}
$('modal-action').addEventListener('click',hideModal);
$('online-btn').addEventListener('click',()=>{$('online-modal').classList.remove('hidden');});
$('spin-open').addEventListener('click',()=>$('spin-modal').classList.remove('hidden'));
$('spin-close').addEventListener('click',()=>$('spin-modal').classList.add('hidden'));
$('spin-modal').addEventListener('click',e=>{if(e.target.id==='spin-modal')$('spin-modal').classList.add('hidden');});

$('online-close').addEventListener('click',()=>$('online-modal').classList.add('hidden'));
$('create-room').addEventListener('click',createOnlineRoom);
$('join-room').addEventListener('click',joinOnlineRoom);
$('new-game').addEventListener('click',()=>{game=initialGameState();breakPlacement=true;if(breakGuideGroup)breakGuideGroup.visible=true;pocketAnimations.clear();buildRack();shotEvents=null;aiming=false;shotPower=0;paused=false;$('pause-btn').textContent='Ⅱ  Pause game';hideModal();updatePlayerUI();showToast('New rack ready');});
$('help-btn').addEventListener('click',()=>$('help-modal').classList.remove('hidden'));
$('close-help').addEventListener('click',()=>$('help-modal').classList.add('hidden'));
$('close-help-2').addEventListener('click',()=>$('help-modal').classList.add('hidden'));
$('pause-btn').addEventListener('click',()=>{paused=!paused;$('pause-btn').textContent=paused?'▶  Resume game':'Ⅱ  Pause game';showToast(paused?'Game paused':'Game resumed');});
$('reset-spin').addEventListener('click',()=>{spin={x:0,y:0};updateSpinDot();});
$('cue-sensitivity').addEventListener('input',e=>{
  cueSensitivity=Number(e.target.value);
  $('sensitivity-value').textContent=cueSensitivity.toFixed(2)+'×';
});
function updateSpinDot(){
  $('spin-dot').style.left=`${50+spin.x*34}%`;
  $('spin-dot').style.top=`${50-spin.y*34}%`;
}
const spinBall=$('.spin-ball');
spinBall.addEventListener('pointerdown',e=>{
  const r=spinBall.getBoundingClientRect();
  spin.x=THREE.MathUtils.clamp(((e.clientX-r.left)/r.width-.5)*2,-1,1);
  spin.y=THREE.MathUtils.clamp((.5-(e.clientY-r.top)/r.height)*2,-1,1);
  const len=Math.hypot(spin.x,spin.y);if(len>1){spin.x/=len;spin.y/=len;}updateSpinDot();
});
spinBall.addEventListener('pointermove',e=>{
  if(e.buttons!==1)return;const r=spinBall.getBoundingClientRect();
  spin.x=THREE.MathUtils.clamp(((e.clientX-r.left)/r.width-.5)*2,-1,1);
  spin.y=THREE.MathUtils.clamp((.5-(e.clientY-r.top)/r.height)*2,-1,1);
  const len=Math.hypot(spin.x,spin.y);if(len>1){spin.x/=len;spin.y/=len;}updateSpinDot();
});
updateSpinDot();

const pointerRaycaster=new THREE.Raycaster();
const pointerNdc=new THREE.Vector2();
const tablePlane=new THREE.Plane(new THREE.Vector3(0,1,0),-.64);
function screenToTable(clientX,clientY){
  const rect=renderer.domElement.getBoundingClientRect();
  pointerNdc.set(((clientX-rect.left)/rect.width)*2-1,-((clientY-rect.top)/rect.height)*2+1);
  pointerRaycaster.setFromCamera(pointerNdc,camera);
  const hit=new THREE.Vector3();pointerRaycaster.ray.intersectPlane(tablePlane,hit);
  return {x:hit.x,z:hit.z};
}
function updateAim(point){
  const cue=balls.find(b=>b.id===0);if(!cue||!cue.active)return;
  if(cueBallPlacement){
    const valid=legalCuePosition(point.x,point.z,balls,0)&&(!breakPlacement||isInBreakKitchen(point.x,point.z));
    if(valid){
      cue.x=point.x;cue.z=point.z;const mesh=ballMeshes.get(0);mesh.position.set(cue.x,.666,cue.z);
    }
    return;
  }
  // Mouse aiming stays locked during the power pull; touch movement can steer aim.
  const referenceViewHeight=window.innerWidth<700?1.82:1.72;
  if(touchAimActive){
    if(touchAimStartDirection&&touchAimSensitivityBasePoint){
      aimTargetDirection=getTouchAimDirection(
        touchAimStartDirection,touchAimSensitivityBasePoint,point,cue,cueSensitivity
      );
    }else{
      const dx=point.x-cue.x,dz=point.z-cue.z,len=Math.hypot(dx,dz);
      if(len>.02)aimTargetDirection={x:dx/len,z:dz/len};
    }
    return;
  }
  shotPower=calculatePullPower(pullStartPoint,point,lockedAimDirection,cueSensitivity*referenceViewHeight/cameraViewHeight);
  if(!touchAimActive)aimDirection={x:lockedAimDirection.x,z:lockedAimDirection.z};
  $('power-fill').style.width=`${shotPower*100}%`;
  $('side-power').style.width=`${shotPower*100}%`;
  $('power-value').textContent=`${Math.round(shotPower*100)}%`;
  drawGuide(cue);
  sendAimState();
}
function drawGuide(cue){
  // 8 Ball Pool-style guide: cue-ball path, first contact point, and object-ball direction.
  const y=.704;
  const dir=new THREE.Vector2(aimDirection.x,aimDirection.z).normalize();
  const origin=new THREE.Vector2(cue.x,cue.z);
  const table={minX:-1.205,maxX:1.205,minZ:-.605,maxZ:.605};
  let nearest=Infinity, hitBall=null, hitPoint=null, hitNormal=null;
  for(const b of balls){
    if(!b.active||b.id===0)continue;
    const rel=new THREE.Vector2(b.x-cue.x,b.z-cue.z);
    const t=rel.dot(dir);
    if(t<=0)continue;
    const perp2=rel.lengthSq()-t*t;
    const radius=BALL_R*2;
    if(perp2>radius*radius)continue;
    const hitT=t-Math.sqrt(Math.max(0,radius*radius-perp2));
    if(hitT>0&&hitT<nearest){
      nearest=hitT;hitBall=b;
      hitPoint=origin.clone().addScaledVector(dir,hitT);
      hitNormal=new THREE.Vector2(b.x-hitPoint.x,b.z-hitPoint.y).normalize();
    }
  }
  // Find first cushion intersection when no ball blocks the path.
  let railT=Infinity;
  if(dir.x>1e-6)railT=(table.maxX-cue.x)/dir.x;
  else if(dir.x< -1e-6)railT=(table.minX-cue.x)/dir.x;
  if(dir.y>1e-6)railT=Math.min(railT,(table.maxZ-cue.z)/dir.y);
  else if(dir.y< -1e-6)railT=Math.min(railT,(table.minZ-cue.z)/dir.y);
  const endT=Math.max(.05,Math.min(nearest,railT));
  const start=new THREE.Vector3(cue.x+dir.x*(BALL_R*1.08),y,cue.z+dir.y*(BALL_R*1.08));
  const guideDistance=endT*.82;
  const end=new THREE.Vector3(cue.x+dir.x*guideDistance,y,cue.z+dir.y*guideDistance);
  updateLinePoints(guideLine,[start,end]);
  guideLine.visible=true;
  if(hitBall&&hitPoint&&hitNormal&&nearest<=railT){
    const contact=new THREE.Vector3(hitPoint.x,y,hitPoint.y);
    const objectStart=new THREE.Vector3(hitBall.x+hitNormal.x*BALL_R,y,hitBall.z+hitNormal.y*BALL_R);
    const objectEnd=new THREE.Vector3(hitBall.x+hitNormal.x*.40,y,hitBall.z+hitNormal.y*.40);
    updateLinePoints(targetLine,[objectStart,objectEnd]);
    targetLine.visible=true;
    // A small aiming ring marks the projected contact point on the object ball.
    if(!drawGuide.contactRing){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(BALL_R*.43,.0035,6,28),
        new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.85,depthTest:false}));
      ring.rotation.x=Math.PI/2;ring.renderOrder=20;scene.add(ring);drawGuide.contactRing=ring;
    }
    drawGuide.contactRing.visible=true;
    drawGuide.contactRing.position.set(hitBall.x+hitNormal.x*BALL_R*.72,y+.002,hitBall.z+hitNormal.y*BALL_R*.72);
  }else{
    targetLine.visible=false;
    if(drawGuide.contactRing)drawGuide.contactRing.visible=false;
  }
}
function updateCueVisual(){
  const cue=balls.find(b=>b.id===0);if(!cue||!cue.active){cueGroup.visible=false;return;}
  cueGroup.visible=allStopped(balls)&&(!game.ballInHand||game.ballInHandPlaced)&&!game.gameOver;
  const d=new THREE.Vector3(aimDirection.x,0,aimDirection.z);
  cueGroup.position.set(cue.x-d.x*(.72+shotPower*.46),.685,cue.z-d.z*(.72+shotPower*.46));
  cueGroup.rotation.y=Math.atan2(d.x,d.z);
  cueBody.scale.set(1,1,1);
}
function updateRemoteCuePreview(frame){
  const remoteTurn=(onlineRole==='host'&&game.currentPlayer===1)||(onlineRole==='guest'&&game.currentPlayer===0);
  if(!remoteTurn||!remoteCueTarget||!allStopped(balls)||(game.ballInHand&&!game.ballInHandPlaced)||game.gameOver)return;
  const blend=1-Math.exp(-24*frame);
  const currentAngle=Math.atan2(aimDirection.z,aimDirection.x);
  const targetAngle=Math.atan2(remoteCueTarget.direction.z,remoteCueTarget.direction.x);
  const angleDelta=Math.atan2(Math.sin(targetAngle-currentAngle),Math.cos(targetAngle-currentAngle));
  const nextAngle=currentAngle+angleDelta*blend;
  aimDirection={x:Math.cos(nextAngle),z:Math.sin(nextAngle)};
  aimTargetDirection={...remoteCueTarget.direction};
  shotPower+=(remoteCueTarget.power-shotPower)*blend;
  aiming=remoteCueTarget.aiming;
  const cue=balls.find(b=>b.id===0);
  if(cue?.active&&(Math.abs(angleDelta)>.00005||!guideLine.visible))drawGuide(cue);
}
function getGroupHighlightRing(ball){
  let ring=groupHighlightRings.get(ball.id);
  if(!ring){
    const material=new THREE.MeshBasicMaterial({
      color:ball.kind==='solid'?0xffd66e:0x73edff,
      transparent:true,opacity:0,depthTest:false,depthWrite:false
    });
    ring=new THREE.Mesh(new THREE.TorusGeometry(BALL_R*1.38,.003,6,36),material);
    ring.rotation.x=Math.PI/2;
    ring.renderOrder=15;
    ring.visible=false;
    scene.add(ring);
    groupHighlightRings.set(ball.id,ring);
  }
  return ring;
}
function updateGroupHighlights(now){
  const group=game.groups[game.currentPlayer];
  const groupKind=group==='solids'?'solid':group==='stripes'?'stripe':null;
  const hasGroupBalls=groupKind&&balls.some(ball=>ball.active&&ball.kind===groupKind);
  const highlightEight=Boolean(group&& !hasGroupBalls && balls.some(ball=>ball.id===8&&ball.active));
  const elapsed=now-groupHighlightStartedAt;
  const pulseActive=Boolean(group)&&!game.gameOver&&!game.ballInHand&&allStopped(balls)&&elapsed>=0&&elapsed<2100;
  const pulse=pulseActive?Math.max(0,Math.sin(Math.PI*((elapsed%700)/700))):0;
  for(const ball of balls){
    if(ball.id===0)continue;
    let ring=groupHighlightRings.get(ball.id);
    const target=ball.active&&(ball.id===8?highlightEight:ball.kind===groupKind);
    if(target&&pulseActive)ring=getGroupHighlightRing(ball);
    if(!ring)continue;
    ring.position.set(ball.x,.644,ball.z);
    ring.visible=Boolean(target&&pulseActive&&pulse>.015);
    ring.material.opacity=.88*pulse;
    ring.scale.setScalar(.88+.18*pulse);
  }
}
function resetTouchShotControl(){
  const control=$('touch-shot-control');
  $('touch-shot-fill').style.width='0%';
  $('touch-shot-thumb').style.left='0%';
  $('touch-shot-value').textContent='0%';
  control.setAttribute('aria-label','Shot power. Drag right to set power and release to shoot.');
  control.classList.remove('is-active');
  touchShotActive=false;
}
function shoot(){
  if(onlineRole==='guest'){
    if(!canControlTurn()||game.gameOver||!allStopped(balls)||(game.ballInHand&&!game.ballInHandPlaced)||shotPower<.035)return;
    sendNetwork({type:'shot',direction:aimDirection,power:shotPower,spin});
    game.ballInHand=false;game.ballInHandPlaced=false;
    aiming=false;pointerDown=false;shotPower=0;resetTouchShotControl();guideLine.visible=false;targetLine.visible=false;
    $('power-fill').style.width='0%';$('side-power').style.width='0%';$('power-value').textContent='0%';
    updatePlayerUI();
    return;
  }
  const cue=balls.find(b=>b.id===0);
  if(!cue||!cue.active||!allStopped(balls)||game.gameOver||(game.ballInHand&&!game.ballInHandPlaced))return;
  if(shotPower<.035){showToast('Pull back farther to add power');return;}
  shotRemainingStart=remainingGroups();
  game.ballInHand=false;game.ballInHandPlaced=false;
  breakPlacement=false;
  if(breakGuideGroup)breakGuideGroup.visible=false;
  applyShot(cue,aimDirection,shotPower,spin);
  shotEvents={pocketed:[],railHits:0,ballHits:0};firstObject=null;anyContact=false;railCount=0;
  game.shotNumber++;aiming=false;pointerDown=false;shotPower=0;resetTouchShotControl();
  guideLine.visible=false;targetLine.visible=false;cueGroup.visible=false;
  $('power-fill').style.width='0%';$('side-power').style.width='0%';$('power-value').textContent='0%';
  $('shoot-btn').disabled=true;
  updatePlayerUI();
}
$('shoot-btn').addEventListener('click',shoot);
const touchShotControl=$('touch-shot-control');
let touchShotActive=false;
function setTouchShotPower(power){
  shotPower=THREE.MathUtils.clamp(power,0,1);
  const percent=Math.round(shotPower*100);
  $('touch-shot-fill').style.width=`${percent}%`;
  $('touch-shot-thumb').style.left=`${percent}%`;
  $('touch-shot-value').textContent=`${percent}%`;
  touchShotControl.setAttribute('aria-label',`Shot power ${percent} percent. Drag right to set power and release to shoot.`);
  $('power-fill').style.width=`${percent}%`;
  $('side-power').style.width=`${percent}%`;
  $('power-value').textContent=`${percent}%`;
  sendAimState();
}
function updateTouchShotPower(clientX){
  const rect=$('.touch-shot-track').getBoundingClientRect();
  setTouchShotPower((clientX-rect.left)/rect.width);
}
touchShotControl.addEventListener('pointerdown',e=>{
  if(!touchPlayMode||game.gameOver||paused||!allStopped(balls)||!canControlTurn()||(game.ballInHand&&!game.ballInHandPlaced))return;
  e.preventDefault();
  touchShotActive=true;aiming=true;
  touchShotControl.classList.add('is-active');
  touchShotControl.setPointerCapture(e.pointerId);
  updateTouchShotPower(e.clientX);
  updatePlayerUI();
});
touchShotControl.addEventListener('pointermove',e=>{
  if(touchShotActive)updateTouchShotPower(e.clientX);
});
touchShotControl.addEventListener('pointerup',e=>{
  if(!touchShotActive)return;
  updateTouchShotPower(e.clientX);
  touchShotActive=false;
  touchShotControl.classList.remove('is-active');
  if(shotPower>=.035)shoot();
  else{setTouchShotPower(0);updatePlayerUI();}
});
touchShotControl.addEventListener('pointercancel',()=>{
  if(!touchShotActive)return;
  touchShotActive=false;
  touchShotControl.classList.remove('is-active');
  setTouchShotPower(0);
  updatePlayerUI();
});
renderer.domElement.addEventListener('pointerdown',e=>{
  if(game.gameOver||paused||!allStopped(balls)||!canControlTurn())return;
  const p=screenToTable(e.clientX,e.clientY),cue=balls.find(b=>b.id===0);
  if(breakPlacement&&!game.ballInHand&&Math.hypot(p.x-cue.x,p.z-cue.z)<.085){
    // Grab the cue ball only when the pointer starts directly on it.
    // Clicking in front of the cue remains available for aiming and pulling power.
    pointerDown=true;cueBallPlacement=true;
    renderer.domElement.setPointerCapture(e.pointerId);updateAim(p);
    return;
  }
  if(game.ballInHand){
    if(Math.hypot(p.x-cue.x,p.z-cue.z)<.085){
      pointerDown=true;cueBallPlacement=true;renderer.domElement.setPointerCapture(e.pointerId);updateAim(p);
      return;
    }
    if(!game.ballInHandPlaced){
      if(legalCuePosition(p.x,p.z,balls,0)){
        if(onlineRole==='guest'){
          game.ballInHandPlaced=true;sendNetwork({type:'place',x:p.x,z:p.z});
          showToast('Cue ball placed. Reposition or aim and shoot.');updatePlayerUI();return;
        }
        cue.x=p.x;cue.z=p.z;ballMeshes.get(0).position.set(p.x,.666,p.z);
        game.ballInHandPlaced=true;showToast('Cue ball placed. Reposition or aim and shoot.');updatePlayerUI();
      }
      return;
    }
  }
  const dx=p.x-cue.x,dz=p.z-cue.z,len=Math.hypot(dx,dz);
  const continuingTouchAim=touchPlayMode&&aiming;
  if(len>.025&&!continuingTouchAim){
    aimTargetDirection={x:dx/len,z:dz/len};
    aimDirection={x:aimTargetDirection.x,z:aimTargetDirection.z};
    lockedAimDirection={x:aimDirection.x,z:aimDirection.z};
  }else{
    aimDirection={x:aimTargetDirection.x,z:aimTargetDirection.z};
    lockedAimDirection={x:aimDirection.x,z:aimDirection.z};
  }
  pullStartPoint={x:p.x,z:p.z};
  pointerDown=true;touchAimActive=touchPlayMode;aiming=true;shotPower=0;
  renderer.domElement.setPointerCapture(e.pointerId);
  touchAimStartPoint=touchPlayMode?{x:e.clientX,y:e.clientY}:null;
  touchAimStartTablePoint=touchPlayMode?p:null;
  touchAimResumePoint=continuingTouchAim
    ?touchAimLastPoint||{x:cue.x+aimDirection.x*.3,z:cue.z+aimDirection.z*.3}
    :null;
  touchAimSensitivityBasePoint=touchAimResumePoint||p;
  touchAimStartDirection={...aimTargetDirection};
  touchAimMoved=false;
  if(!continuingTouchAim){
    updateAim(p);
    if(touchPlayMode)touchAimLastPoint=p;
  }
  updatePlayerUI();
});
renderer.domElement.addEventListener('pointermove',e=>{
  if(pointerDown){
    if(touchAimActive&&!touchAimMoved){
      if(!touchAimStartPoint||Math.hypot(e.clientX-touchAimStartPoint.x,e.clientY-touchAimStartPoint.y)<1)return;
      touchAimMoved=true;
    }
    const pointerPoint=screenToTable(e.clientX,e.clientY);
    const p=touchAimActive&&touchAimResumePoint&&touchAimStartTablePoint
      ?continueTouchAimPoint(pointerPoint,touchAimStartTablePoint,touchAimResumePoint)
      :pointerPoint;
    lastPointer=p;updateAim(p);
    if(touchAimActive)touchAimLastPoint=p;
    return;
  }
  if(touchPlayMode)return;
  if(game.gameOver||paused||(game.ballInHand&&!game.ballInHandPlaced)||!allStopped(balls)||!canControlTurn())return;
  const cue=balls.find(b=>b.id===0);
  if(!cue||!cue.active)return;
  const p=screenToTable(e.clientX,e.clientY);
  const dx=p.x-cue.x,dz=p.z-cue.z,len=Math.hypot(dx,dz);
  if(len>.02){
    aimTargetDirection={x:dx/len,z:dz/len};
  }
});
renderer.domElement.addEventListener('pointerup',e=>{
  if(!pointerDown)return;pointerDown=false;
  const wasTouchAiming=touchAimActive;
  finishTouchAim(e);
  touchAimActive=false;
  touchAimStartPoint=null;touchAimStartTablePoint=null;touchAimResumePoint=null;
  touchAimSensitivityBasePoint=null;touchAimStartDirection=null;touchAimMoved=false;
  if(cueBallPlacement){
    cueBallPlacement=false;
    const cue=balls.find(b=>b.id===0);
    if(cue&&legalCuePosition(cue.x,cue.z,balls,0)){
      if(onlineRole==='guest'){
        sendNetwork({type:breakPlacement?'break-place':'place',x:cue.x,z:cue.z});
        if(!breakPlacement)game.ballInHandPlaced=true;
        showToast('Sending cue-ball position…');
      }else if(breakPlacement){
        showToast('Break position set. Aim and pull back to break.');
      }else{
        game.ballInHandPlaced=true;showToast('Cue ball placed. Reposition or aim and shoot.');
      }
      updatePlayerUI();
    } else {
      showToast('Choose a clear spot on the table');updatePlayerUI();
    }
    return;
  }
  if(aiming&&!wasTouchAiming)shoot();
});
function finishTouchAim(e){
  if(!touchAimActive||cueBallPlacement)return;
  const moved=touchAimMoved||(touchAimStartPoint&&Math.hypot(e.clientX-touchAimStartPoint.x,e.clientY-touchAimStartPoint.y)>=1);
  if(moved){
    const pointerPoint=screenToTable(e.clientX,e.clientY);
    touchAimLastPoint=touchAimResumePoint&&touchAimStartTablePoint
      ?continueTouchAimPoint(pointerPoint,touchAimStartTablePoint,touchAimResumePoint)
      :pointerPoint;
    updateAim(touchAimLastPoint);
  }
  aimDirection={x:aimTargetDirection.x,z:aimTargetDirection.z};
  const cue=balls.find(b=>b.id===0);if(cue?.active)drawGuide(cue);
  sendAimState(true);
}
renderer.domElement.addEventListener('pointercancel',e=>{
  finishTouchAim(e);
  pointerDown=false;touchAimActive=false;cueBallPlacement=false;
  touchAimStartPoint=null;touchAimStartTablePoint=null;touchAimResumePoint=null;
  touchAimSensitivityBasePoint=null;touchAimStartDirection=null;touchAimMoved=false;
});
window.addEventListener('keydown',e=>{
  const k=e.key.toLowerCase();
  if(k==='r'){$('new-game').click();}
  if(k==='p'||k==='escape'){$('pause-btn').click();}
  if(k===' '&&allStopped(balls)){e.preventDefault();shoot();}
  if(k==='arrowleft'||k==='a')aimTargetDirection={x:aimTargetDirection.x-.025,z:aimTargetDirection.z};
  if(k==='arrowright'||k==='d')aimTargetDirection={x:aimTargetDirection.x+.025,z:aimTargetDirection.z};
  const l=Math.hypot(aimTargetDirection.x,aimTargetDirection.z)||1;aimTargetDirection.x/=l;aimTargetDirection.z/=l;
});

function remainingGroups(){
  const out={solids:0,stripes:0};
  for(const b of balls){if(b.active&&b.id!==0){if(b.kind==='solid')out.solids++;if(b.kind==='stripe')out.stripes++;}}
  return out;
}
function finishShot(){
  const report={pocketed:shotEvents?.pocketed||[],railHits:shotEvents?.railHits||0,firstObject};
  const remaining=remainingGroups();
  const before=game.currentPlayer;
  game=evaluateShot(game,report,remaining,shotRemainingStart);
  const cue=balls.find(b=>b.id===0);
  if(game.ballInHand){
    cue.active=true;cue.pocketed=false;cue.vx=cue.vz=0;cue.x=-.72;cue.z=0;
    const m=ballMeshes.get(0);m.visible=true;m.position.set(cue.x,.666,cue.z);
  }
  // Keep pocketed object balls hidden and remove their mesh from the active render.
  for(const b of balls){const m=ballMeshes.get(b.id);if(m)m.visible=b.active;}
  updatePlayerUI();
  if(game.gameOver){
    showModal(game.winner===null?'GAME OVER':`PLAYER ${game.winner+1} WINS`,game.message,'NEW RACK');
    $('modal-action').onclick=()=>{$('modal-action').onclick=hideModal;hideModal();$('new-game').click();};
  }else{
    showToast(game.message);
  }
  shotEvents=null;firstObject=null;aiming=false;shotPower=0;
}
function updatePhysics(dt){
  if(onlineRole==='guest'||!shotEvents)return;
  const events=stepPhysics(balls,dt);
  shotEvents.pocketed.push(...events.pocketed);
  for(const event of events.pocketed){
    const mesh=ballMeshes.get(event.id),pocket=POCKETS[event.pocket];
    if(mesh&&pocket){
      const ball=balls.find(b=>b.id===event.id);
      pocketAnimations.set(event.id,{mesh,start:performance.now(),fromX:ball?.x??pocket[0],fromZ:ball?.z??pocket[1],x:pocket[0],z:pocket[1]});
    }
  }
  shotEvents.railHits+=events.railHits;
  if(firstObject===null){
    const cueContact=events.contacts.find(c=>c.a===0||c.b===0);
    if(cueContact){
      const otherId=cueContact.a===0?cueContact.b:cueContact.a;
      const contacted=balls.find(b=>b.id===otherId);
      if(contacted) firstObject=contacted.kind;
    }
  }
  if(allStopped(balls)){
    for(const b of balls){if(b.active){b.vx=0;b.vz=0;}}
    // The shot must have contacted a cushion or pocket after first object contact.
    if(firstObject&&shotEvents.railHits===0&&shotEvents.pocketed.filter(b=>b.id!==0).length===0){
      // Evaluator marks this as a foul.
    }
    finishShot();
  }
}
function animate(now){
  requestAnimationFrame(animate);
  const snapshotInterval=aiming&&allStopped(balls)?33:90;
  if(onlineRole==='host'&&onlineConn?.open&&now-lastNetworkSend>snapshotInterval){
    sendNetwork({type:'snapshot',state:serialiseGame()});lastNetworkSend=now;
  }
  const frame=Math.min((now-lastTime)/1000,.05);lastTime=now;
  if(!paused){
    accumulator+=frame;
    let count=0;
    while(accumulator>=FIXED_DT&&count<16){updatePhysics(FIXED_DT);accumulator-=FIXED_DT;count++;}
  }
  // Show each potted ball dropping into its hollow pocket before it disappears.
  for(const [id,anim] of pocketAnimations){
    const t=Math.min(1,(now-anim.start)/520);
    const approach=Math.min(1,t/.48);
    const ease=approach*approach*(3-2*approach);
    const x=anim.fromX+(anim.x-anim.fromX)*ease;
    const z=anim.fromZ+(anim.z-anim.fromZ)*ease;
    const drop=Math.max(0,(t-.48)/.52);
    anim.mesh.visible=true;
    anim.mesh.position.set(x,.666-.22*drop,z);
    const scale=Math.max(.025,1-.9*drop);
    anim.mesh.scale.setScalar(scale);
    if(t>=1){anim.mesh.visible=false;anim.mesh.scale.setScalar(1);pocketAnimations.delete(id);}
  }
  // Sync Three.js balls and animate their roll from horizontal travel.
  for(const b of balls){
    const mesh=ballMeshes.get(b.id);if(!mesh)continue;
    if(pocketAnimations.has(b.id))continue;
    mesh.visible=b.active;
    if(!b.active)continue;
    mesh.scale.setScalar(1);
    mesh.position.set(b.x,.666,b.z);
    const speed=Math.hypot(b.vx,b.vz);
    if(speed>.001){
      const axis=new THREE.Vector3(-b.vz,0,b.vx).normalize();
      mesh.rotateOnWorldAxis(axis,speed*frame/BALL_R);
    }
    if(b.id===0){
      const spinFrame=frame*6;
      mesh.rotateOnWorldAxis(new THREE.Vector3(0,1,0),b.spinX*spinFrame);
      const spinAxis=new THREE.Vector3(-b.spinDirZ,0,b.spinDirX);
      if(spinAxis.lengthSq()>.001)mesh.rotateOnWorldAxis(spinAxis.normalize(),b.spinZ*spinFrame);
    }
  }
  if(allStopped(balls)&&!game.gameOver&&(!game.ballInHand||game.ballInHandPlaced)&&guideLine.visible===false){
    const cue=balls.find(b=>b.id===0);if(cue&&cue.active)drawGuide(cue);
  }
  if((!pointerDown||touchAimActive)&&(!game.ballInHand||game.ballInHandPlaced)&&allStopped(balls)&&canControlTurn()){
    const blend=1-Math.exp(-18*frame);
    let ax=aimDirection.x+(aimTargetDirection.x-aimDirection.x)*blend;
    let az=aimDirection.z+(aimTargetDirection.z-aimDirection.z)*blend;
    const len=Math.hypot(ax,az)||1;ax/=len;az/=len;
    if(Math.abs(ax-aimDirection.x)+Math.abs(az-aimDirection.z)>.0001){
      aimDirection={x:ax,z:az};
      const cue=balls.find(b=>b.id===0);if(cue&&cue.active)drawGuide(cue);
      if(touchPlayMode&&aiming)sendAimState();
    }
  }
  updateRemoteCuePreview(frame);
  updateGroupHighlights(now);
  updateCueVisual();
  renderer.render(scene,camera);
}
function resize(){
  const r=$('viewport').getBoundingClientRect();
  const aspect=r.width/Math.max(1,r.height);
  cameraViewHeight=Math.max(2.05,3.0/aspect);
  const viewH=cameraViewHeight;
  camera.left=-viewH*aspect/2;camera.right=viewH*aspect/2;
  camera.top=viewH/2;camera.bottom=-viewH/2;
  camera.updateProjectionMatrix();renderer.setSize(r.width,r.height);
}
new ResizeObserver(resize).observe($('viewport'));resize();
updatePlayerUI();
showModal('WELCOME TO ROYAL POOL',getWelcomeInstructions(),'START RACK');
$('modal-action').addEventListener('click',()=>{hideModal();});
requestAnimationFrame(animate);
