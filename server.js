// سيرفر الشامي — بدون أي مكتبات خارجية. التشغيل: ADMIN_PASSWORD=كلمة_سر node server.js
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,PASS=process.env.ADMIN_PASSWORD;
if(!PASS||PASS.length<8){console.error('لازم تحددي ADMIN_PASSWORD (8 حروف على الأقل)');process.exit(1)}
const PUB=path.join(__dirname,'public'),SEED=path.join(__dirname,'data','site.json'),STORE=process.env.DATA_DIR||path.join(__dirname,'data'),DATA=path.join(STORE,'site.json'),UP=path.join(STORE,'uploads');
fs.mkdirSync(UP,{recursive:true});if(!fs.existsSync(DATA))fs.copyFileSync(SEED,DATA);
const H=x=>crypto.createHash('sha256').update(x).digest(),KEY=H('k:'+PASS);
const mac=t=>crypto.createHmac('sha256',KEY).update(t).digest('hex');
const eq=(a,b)=>{a=Buffer.from(a);b=Buffer.from(b);return a.length===b.length&&crypto.timingSafeEqual(a,b)};
const auth=req=>{const[t,m]=(req.headers.authorization||'').replace('Bearer ','').split('.');return !!(t&&m&&+t>Date.now()&&eq(m,mac(t)))};
const tries={};const MIME={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const body=(req,max=12e6)=>new Promise((res,rej)=>{let b=[],n=0;req.on('data',c=>{n+=c.length;if(n>max){rej('الحجم كبير');req.destroy()}else b.push(c)});req.on('end',()=>res(Buffer.concat(b).toString()));});
const send=(r,c,o,t='application/json')=>{r.writeHead(c,{'Content-Type':t+(t.startsWith('application')?';charset=utf-8':''),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});r.end(typeof o==='string'?o:JSON.stringify(o))};
const site=()=>fs.readFileSync(DATA,'utf8');
http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://x').pathname,ip=req.socket.remoteAddress;
 if(u==='/data.js')return send(res,200,'window.SHAMI_DATA='+site().replace(/</g,'\\u003c')+';','text/javascript;charset=utf-8');
 if(u==='/api/login'&&req.method==='POST'){
  const t=tries[ip]=(tries[ip]||[]).filter(x=>x>Date.now()-6e5);if(t.length>=8)return send(res,429,{error:'محاولات كتير، استني شوية'});
  const{password=''}=JSON.parse(await body(req,1e4));if(!eq(H(password).toString('hex'),H(PASS).toString('hex'))){t.push(Date.now());return send(res,401,{error:'كلمة السر غلط'})}
  const e=String(Date.now()+7*864e5);return send(res,200,{token:e+'.'+mac(e)})}
 if(u==='/api/site'){
  if(!auth(req))return send(res,401,{error:'unauthorized'});
  if(req.method==='GET')return send(res,200,site());
  if(req.method==='PUT'){const d=JSON.parse(await body(req));
   if(!d.info||!Array.isArray(d.categories)||!Array.isArray(d.popular)||!d.texts)return send(res,400,{error:'بيانات ناقصة'});
   try{fs.copyFileSync(DATA,DATA+'.bak')}catch{}fs.writeFileSync(DATA+'.tmp',JSON.stringify(d,null,1));fs.renameSync(DATA+'.tmp',DATA);return send(res,200,{ok:true})}}
 if(u==='/api/upload'&&req.method==='POST'){
  if(!auth(req))return send(res,401,{error:'unauthorized'});
  const m=/^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(JSON.parse(await body(req)).data||'');if(!m)return send(res,400,{error:'صيغة الصورة غير مدعومة'});
  const buf=Buffer.from(m[2],'base64');if(buf.length>5e6)return send(res,400,{error:'الصورة أكبر من 5MB'});
  const f=crypto.randomBytes(8).toString('hex')+'.'+(m[1]==='jpeg'?'jpg':m[1]);fs.mkdirSync(UP,{recursive:true});fs.writeFileSync(path.join(UP,f),buf);return send(res,200,{url:'/uploads/'+f})}
 const upl=u.startsWith('/uploads/');let f=upl?path.join(UP,path.basename(u)):path.normalize(path.join(PUB,u==='/'?'index.html':u==='/admin'?'admin.html':u));
 if((!upl&&!f.startsWith(PUB+path.sep))||!fs.existsSync(f)||fs.statSync(f).isDirectory())return send(res,404,'Not found','text/plain');
 res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':upl?'public,max-age=31536000':'no-cache'});fs.createReadStream(f).pipe(res);
}catch(e){send(res,400,{error:typeof e==='string'?e:'طلب غير صالح'})}}).listen(PORT,()=>console.log('http://localhost:'+PORT+'  |  لوحة التحكم: /admin'));
