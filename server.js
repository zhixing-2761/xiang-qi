const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 9095;
const R = 4, C = 8;
const CN = { 将:1, 士:2, 象:2, 马:2, 车:2, 炮:2, 兵:5 };
const SIZE = { 将:7, 士:6, 车:5, 象:4, 马:3, 炮:2, 兵:1 };
const other = c => c === '红' ? '黑' : '红';

/* ---------------- 引擎（权威） ---------------- */
function buildPieces(){ const a=[];
  for(const color of ['红','黑']) for(const p in CN) for(let i=0;i<CN[p];i++) a.push({p,color,face:false});
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
function newBoard(){ const b=[]; for(let r=0;r<R;r++){b.push([]);for(let c=0;c<C;c++)b[r].push(null);}
  const l=buildPieces();let k=0;for(let r=0;r<R;r++)for(let c=0;c<C;c++)b[r][c]=l[k++];return b; }
function inb(r,c){return r>=0&&r<R&&c>=0&&c<C;}
function canEat(a,t){ if(a==='兵')return t==='兵'||t==='将'; if(a==='将'&&t==='兵')return false; return SIZE[a]>=SIZE[t]; }
function calcTargets(board,r,c){ const x=board[r][c]; if(!x||!x.face)return[]; const res=[];
  const add=(rr,cc)=>{ if(!inb(rr,cc))return; const t=board[rr][cc];
    if(!t)res.push({r:rr,c:cc,kind:'move'}); else if(t.face){ if(t.color===x.color)res.push({r:rr,c:cc,kind:'camp'}); else if(x.p!=='炮'&&canEat(x.p,t.p))res.push({r:rr,c:cc,kind:'eat'}); } };
  const p=x.p;
  if(p==='将'||p==='士'||p==='兵')[[1,0],[-1,0],[0,1],[0,-1]].forEach(([d,e])=>add(r+d,c+e));
  else if(p==='马')[[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([d,e])=>add(r+d,c+e));
  else if(p==='象')[[2,2],[2,-2],[-2,2],[-2,-2]].forEach(([d,e])=>add(r+d,c+e));
  else if(p==='车')for(const[d,e]of[[1,0],[-1,0],[0,1],[0,-1]]){let R2=r+d,C2=c+e;while(inb(R2,C2)){const t=board[R2][C2];if(!t)res.push({r:R2,c:C2,kind:'move'});else{if(t.face){if(t.color===x.color)res.push({r:R2,c:C2,kind:'camp'});else if(canEat(x.p,t.p))res.push({r:R2,c:C2,kind:'eat'});}break;}R2+=d;C2+=e;}}
  else if(p==='炮')for(const[d,e]of[[1,0],[-1,0],[0,1],[0,-1]]){let R2=r+d,C2=c+e,bridge=false;while(inb(R2,C2)){const t=board[R2][C2];if(!t){if(!bridge)res.push({r:R2,c:C2,kind:'move'});}else if(!bridge){bridge=true;}else{if(t.face){if(t.color===x.color)res.push({r:R2,c:C2,kind:'camp'});else res.push({r:R2,c:C2,kind:'eat'});}break;}R2+=d;C2+=e;}}
  return res; }
function countOnBoard(s,color){let n=0;for(let r=0;r<R;r++)for(let c=0;c<C;c++){const x=s.board[r][c];if(x&&x.face&&x.color===color)n++;}return n;}
function countDarkByColor(s,color){let n=0;for(let r=0;r<R;r++)for(let c=0;c<C;c++){const x=s.board[r][c];if(x&&!x.face&&x.color===color)n++;}return n;}
function anyDark(s){for(let r=0;r<R;r++)for(let c=0;c<C;c++)if(s.board[r][c]&&!s.board[r][c].face)return true;return false;}
function countLive(s,color){return countOnBoard(s,color)+s.camps[color].length+countDarkByColor(s,color);}
function forcedMode(s,color){const face=countOnBoard(s,color),campLen=s.camps[color].length,dark=anyDark(s);
  if(face===0&&campLen===0)return dark?'flip':'done'; if(face===0&&!dark&&campLen>0)return 'deploy'; return null; }
function freshState(){return {board:newBoard(),camps:{红:[],黑:[]},turn:'红',winner:null};}
function publicState(s){ return { board:s.board.map(r=>r.map(x=>x?(x.face?{face:true,color:x.color,p:x.p}:{face:false,color:null,p:null}):null)),
  camps:{红:s.camps.红.map(it=>({p:it.p})),黑:s.camps.黑.map(it=>({p:it.p}))}, turn:s.turn, winner:s.winner }; }

/* ---------------- 操作（纯函数，返回错误字符串或null） ---------------- */
function applyMove(s,role,op){
  const from=op.from,to=op.to;
  if(!inb(from.r,from.c)||!inb(to.r,to.c))return '无效坐标';
  const cell=s.board[from.r][from.c];
  if(!cell||!cell.face||cell.color!==role)return '请移动你的明子';
  const targets=calcTargets(s.board,from.r,from.c);
  const t=targets.find(x=>x.r===to.r&&x.c===to.c);
  if(!t)return '该子不能走到那里';
  if(t.kind==='camp'){ const victim=s.board[to.r][to.c]; s.board[to.r][to.c]=cell; s.camps[role].push({p:victim.p}); s.board[from.r][from.c]=null; }
  else { s.board[to.r][to.c]=cell; s.board[from.r][from.c]=null; }
  return null;
}
function handleOp(room,role,op){
  const s=room.state;
  if(s.winner)return '本局已结束';
  if(s.turn!==role)return '还没轮到你操作';
  const fm=forcedMode(s,role);
  if(fm==='done')return '双方已无棋可动';
  if(op.type==='flip'){
    if(fm==='deploy')return '当前只能出兵';
    const cell=s.board[op.r]&&s.board[op.r][op.c]; if(!cell||cell.face)return '该格没有暗子'; cell.face=true;
  } else if(op.type==='move'){
    if(fm==='flip'||fm==='deploy')return '当前只能'+(fm==='flip'?'翻子':'出兵');
    const err=applyMove(s,role,op); if(err)return err;
  } else if(op.type==='deploy'){
    if(fm==='flip')return '当前只能翻子';
    const camp=s.camps[role]; const idx=op.idx;
    if(idx<0||idx>=camp.length)return '兵营没有该子';
    if(!inb(op.r,op.c))return '无效位置';
    if(s.board[op.r][op.c]!==null)return '该位置不是空格';
    const item=camp.splice(idx,1)[0]; s.board[op.r][op.c]={p:item.p,color:role,face:true};
  } else return '未知操作';
  if(countLive(s,'红')===0)s.winner='黑'; else if(countLive(s,'黑')===0)s.winner='红'; else s.turn=other(s.turn);
  return null;
}

/* ---------------- 房间 & HTTP ---------------- */
const rooms=new Map(); let counter=1000;
const tok=()=>Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2);
const clientFile=path.join(__dirname,'client.html');
function sendJson(res,o){res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(o));}
function pack(room){const st=publicState(room.state);st.peerCount=(room.black?2:1);return st;}

const server=http.createServer((req,res)=>{
  const u=req.url||'/', pathname=u.split('?')[0];
  if(pathname==='/'||pathname==='/client.html'){
    fs.readFile(clientFile,(e,d)=>{ if(e){res.writeHead(500);res.end('missing');return;} res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(d); }); return;
  }
  let body=''; req.on('data',c=>body+=c); req.on('end',()=>{
    if(pathname==='/api/create'){
      const id='R'+(counter++); const room={id,state:freshState(),red:{token:tok()},black:null,version:1}; rooms.set(id,room);
      sendJson(res,{ok:true,roomId:id,token:room.red.token,role:'红',version:room.version,state:pack(room)});
    } else if(pathname==='/api/join'){
      const d=JSON.parse(body||'{}'); const room=rooms.get(d.roomId);
      if(!room)return sendJson(res,{ok:false,err:'房间不存在，请检查房间码'});
      if(room.black)return sendJson(res,{ok:false,err:'房间已满'});
      room.black={token:tok()}; room.version++;
      sendJson(res,{ok:true,token:room.black.token,role:'黑',version:room.version,state:pack(room)});
    } else if(pathname==='/api/poll'){
      const q=new URL(u,'http://x').searchParams; const room=rooms.get(q.get('room')),token=q.get('token'); const ver=parseInt(q.get('version')||'0',10);
      if(!room)return sendJson(res,{ok:false,err:'房间不存在'});
      const role=room.red&&room.red.token===token?'红':(room.black&&room.black.token===token?'黑':null);
      if(!role)return sendJson(res,{ok:false,err:'身份无效'});
      if(room.version>ver)return sendJson(res,{ok:true,version:room.version,state:pack(room)});
      const livePeer=room.red&&room.black;
      if(!livePeer)return sendJson(res,{ok:true,version:ver,state:pack(room)}); // 对手还没到，也推送（含peerCount）
      return sendJson(res,{ok:true,version:ver,state:null});
    } else if(pathname==='/api/op'){
      const d=JSON.parse(body||'{}'); const room=rooms.get(d.roomId);
      if(!room)return sendJson(res,{ok:false,err:'房间不存在'});
      const role=room.red&&room.red.token===d.token?'红':(room.black&&room.black.token===d.token?'黑':null);
      if(!role)return sendJson(res,{ok:false,err:'身份无效'});
      const err=handleOp(room,role,d.op);
      if(err)return sendJson(res,{ok:false,err});
      room.version++;
      sendJson(res,{ok:true,version:room.version,state:pack(room)});
    } else { res.writeHead(404);res.end('not found'); }
  });
});
server.listen(PORT,()=>console.log('联机服务器(HTTP) 已启动 :'+PORT));
