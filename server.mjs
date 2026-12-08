// Node.js 22+. Публикуется только содержимое dist. Секреты читаются из окружения.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes,createHash} from 'node:crypto';
import {isIP} from 'node:net';
const {CRM_WEBHOOK,SMARTCAPTCHA_KEY:key,SMARTCAPTCHA_SECRET:secret,PORT=18749,TRUST_PROXY}=process.env;
const enabled=!!(CRM_WEBHOOK && key && secret);
const types={css:'text/css',js:'text/javascript',html:'text/html',webp:'image/webp',svg:'image/svg+xml',ico:'image/x-icon',woff:'font/woff',woff2:'font/woff2',png:'image/png',mp4:'video/mp4'};
const sessions=new Map(),rates=new Map(),seen=new Map();
const hash=v=>createHash('sha256').update(v).digest('hex');
const limit=(k,max)=>{
  const now=Date.now();
  if(!rates.has(k)||rates.get(k).until<=now)rates.set(k,{count:0,until:now+600000});
  return ++rates.get(k).count>max;
};
setInterval(()=>{
  for(const map of [sessions,rates,seen])for(const [k,v] of map)if(v.until<=Date.now())map.delete(k);
},60000).unref();
createServer(async(req,res)=>{
  const json=(code,data={accepted:false})=>{
    res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify(data));
  };
  try{
    const path=req.url.split('?')[0];
    const ip=TRUST_PROXY==='1' && isIP(req.headers['x-real-ip'])?req.headers['x-real-ip']:req.socket.remoteAddress;
    if(path==='/api/session' && req.method==='GET'){
      if(!enabled)return json(200,{enabled:false});
      if(limit('open:'+ip,60))return json(429);
      const challenge=randomBytes(24).toString('hex');
      sessions.set(challenge,{ip,start:Date.now(),until:Date.now()+1800000});
      return json(200,{enabled:true,key,challenge});
    }
    if(path==='/api/catalog' && req.method==='POST'){
      if(!enabled)return json(503);
      if(limit('submit:'+ip,10))return json(429);
      if(req.headers['sec-fetch-site']==='cross-site'||!/^application\/json\b/i.test(req.headers['content-type']||''))return json(403);
      let bytes=0,parts=[];
      for await(const p of req){bytes+=p.length;if(bytes>16384)return json(413);parts.push(p)}
      let d;
      try{d=JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{return json(400)}
      const session=sessions.get(d?.challenge);
      if(!session || session.ip!==ip || session.until<=Date.now())return json(403);
      sessions.delete(d.challenge);
      if(d.website!=='' || d.consent!==true || d.ads_consent!==true || typeof d.name!=='string' || d.name.length>80 ||
         (d.name.match(/\p{L}/gu)||[]).length<2 || typeof d.phone!=='string' || !/^\+7[3489]\d{9}$/.test(d.phone) ||
         /(\d)\1{9}$/.test(d.phone) || !d.token || typeof d.token!=='string' ||
         (d.email!==undefined && d.email!=='' && (typeof d.email!=='string' || d.email.length>120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email))))return json(422);
      if(Date.now()-session.start<1200)return json(429);
      const id=hash(d.phone);
      if(seen.get(id)?.until>Date.now())return json(409);
      const verification=await fetch('https://smartcaptcha.cloud.yandex.ru/validate',{method:'POST',body:new URLSearchParams({secret,token:d.token,ip}),signal:AbortSignal.timeout(4500)});
      if(!verification.ok)return json(503);
      const verdict=await verification.json();
      if(verdict.status!=='ok'|| !verdict.host || verdict.host.toLowerCase()!==req.headers.host.split(':')[0].toLowerCase())return json(403);
      if(seen.get(id)?.until>Date.now())return json(409);
      seen.set(id,{until:Date.now()+600000});
      let accepted=false;
      try{
        const lead={name:d.name.trim(),phone:d.phone,email:typeof d.email==='string'?d.email.trim().slice(0,120):'',consent:true,ads_consent:true,request:'Каталог',offer:'Джингл Беллз — распродажа квартир с высокими потолками',submitted_at:new Date().toISOString()};
        for(const k of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'])lead[k]=typeof d[k]==='string'?d[k].slice(0,250):'';
        const crm=await fetch(CRM_WEBHOOK,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(lead),redirect:'error',signal:AbortSignal.timeout(8500)});
        accepted=crm.ok && (await crm.json()).accepted===true;
        return json(accepted?200:502,{accepted});
      }finally{if(!accepted)seen.delete(id)}
    }
    if(!['GET','HEAD'].includes(req.method))return json(405);
    const file=path==='/'?'/index.html':path;
    if(!/^\/(?:index\.html|favicon\.ico|(?:img|fonts|css|js|video)\/[a-z0-9-]+\.[a-z0-9]+)$/.test(file))return json(404);
    const body=await readFile(new URL('./dist'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':types[file.split('.').pop()]||'application/octet-stream','X-Content-Type-Options':'nosniff'});
    res.end(body);
  }catch(e){if(!res.headersSent)json(e.code==='ENOENT'?404:502);else res.end()}
}).listen(Number(PORT),'127.0.0.1',()=>console.log('http://127.0.0.1:'+PORT+'/'));

