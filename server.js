'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');
// Minimal .env loader (environment variables already set by the host take precedence).
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'bookings.json');
const PORT = Number(process.env.PORT || 3000);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const SITE_ORIGIN = process.env.SITE_ORIGIN || '';
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, '[]', { mode: 0o600 });
const rate = new Map();
function readBookings(){ try { return JSON.parse(fs.readFileSync(DB_FILE,'utf8')); } catch { return []; } }
function writeBookings(rows){ const tmp=DB_FILE+'.tmp'; fs.writeFileSync(tmp, JSON.stringify(rows,null,2), {mode:0o600}); fs.renameSync(tmp,DB_FILE); }
function send(res, code, data, type='application/json; charset=utf-8'){res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self' data:; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'self'; form-action 'self'",'Permissions-Policy':'camera=(), microphone=(), geolocation=()'});res.end(type.startsWith('application/json')?JSON.stringify(data):data);}
function body(req){return new Promise((resolve,reject)=>{let s='',n=0;req.on('data',c=>{n+=c.length;if(n>20000){reject(new Error('Request too large'));req.destroy();}else s+=c});req.on('end',()=>{try{resolve(JSON.parse(s||'{}'))}catch{reject(new Error('Invalid JSON'))}});req.on('error',reject)});}
function clean(v,max=1000){return String(v??'').trim().slice(0,max);}
function validBooking(b){const required=['customer_name','customer_phone','service','pickup','destination','pickup_datetime','passengers','payment_method'];for(const k of required)if(!clean(b[k],200))return `Please provide ${k.replaceAll('_',' ')}.`;if(!/^[+0-9 ()-]{7,30}$/.test(clean(b.customer_phone,30)))return 'Please enter a valid phone number.';if(!['Airport transfer','City ride','Hourly hire','Full day','Intercity trip','Event'].includes(b.service))return 'Invalid service selected.';if(!['Cash','MTN MoMo','Airtel Money'].includes(b.payment_method))return 'Invalid payment method.';const dt=new Date(b.pickup_datetime);if(Number.isNaN(dt.getTime())||dt.getTime()<Date.now()-60000)return 'Please choose a future pickup date and time.';const pax=Number(b.passengers);if(!Number.isInteger(pax)||pax<1||pax>5)return 'Passenger count must be between 1 and 5.';return null;}
function admin(req){return ADMIN_TOKEN && req.headers.authorization===`Bearer ${ADMIN_TOKEN}`;}
function limited(req){const ip=(req.headers['x-forwarded-for']||req.socket.remoteAddress||'unknown').split(',')[0].trim();const now=Date.now(),a=rate.get(ip)||{start:now,count:0};if(now-a.start>60000){a.start=now;a.count=0;}a.count++;rate.set(ip,a);return a.count>8;}
const server=http.createServer(async(req,res)=>{const url=new URL(req.url,'http://localhost');
  if(SITE_ORIGIN && req.headers.origin && req.headers.origin!==SITE_ORIGIN){return send(res,403,{error:'Origin not allowed.'});}
  if(req.method==='GET' && url.pathname==='/api/health')return send(res,200,{status:'ok'});
  if(req.method==='POST' && url.pathname==='/api/bookings'){
    if(limited(req))return send(res,429,{error:'Too many requests. Please try again later.'});
    try{const b=await body(req);const err=validBooking(b);if(err)return send(res,400,{error:err});const rows=readBookings();const booking={id:crypto.randomUUID(),reference:'CC-'+new Date().toISOString().slice(2,10).replaceAll('-','')+'-'+crypto.randomBytes(2).toString('hex').toUpperCase(),created_at:new Date().toISOString(),status:'New',payment_status:'Not paid',customer_name:clean(b.customer_name,100),customer_phone:clean(b.customer_phone,30),service:clean(b.service,50),pickup:clean(b.pickup,180),destination:clean(b.destination,180),pickup_datetime:clean(b.pickup_datetime,40),passengers:Number(b.passengers),payment_method:clean(b.payment_method,30),notes:clean(b.notes,1000)};rows.unshift(booking);writeBookings(rows);return send(res,201,{ok:true,booking:{reference:booking.reference,status:booking.status}});}catch(e){return send(res,400,{error:e.message||'Could not process booking.'});}
  }
  if(url.pathname.startsWith('/api/admin/')){
    if(!admin(req))return send(res,401,{error:'Admin authentication required.'});
    if(req.method==='GET'&&url.pathname==='/api/admin/bookings')return send(res,200,{bookings:readBookings()});
    const m=url.pathname.match(/^\/api\/admin\/bookings\/([0-9a-f-]+)$/i);
    if(req.method==='PATCH'&&m){try{const b=await body(req);const rows=readBookings();const x=rows.find(v=>v.id===m[1]);if(!x)return send(res,404,{error:'Booking not found.'});if(b.status&&!['New','Contacted','Confirmed','Completed','Cancelled'].includes(b.status))return send(res,400,{error:'Invalid status.'});if(b.payment_status&&!['Not paid','Payment instructions sent','Paid','Refunded'].includes(b.payment_status))return send(res,400,{error:'Invalid payment status.'});if(b.status)x.status=b.status;if(b.payment_status)x.payment_status=b.payment_status;x.updated_at=new Date().toISOString();writeBookings(rows);return send(res,200,{ok:true,booking:x});}catch(e){return send(res,400,{error:e.message});}}
    return send(res,404,{error:'Admin endpoint not found.'});
  }
  if(req.method!=='GET')return send(res,405,{error:'Method not allowed.'});
  let file=url.pathname==='/'?path.join(ROOT,'index.html'):path.join(ROOT,decodeURIComponent(url.pathname).replace(/^\/+/,''));
  if(!file.startsWith(ROOT))return send(res,403,{error:'Forbidden.'});
  if(!fs.existsSync(file)||!fs.statSync(file).isFile())return send(res,404,'Not found','text/plain; charset=utf-8');
  const ext=path.extname(file);const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon'};
  res.writeHead(200,{'Content-Type':types[ext]||'application/octet-stream','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY','Cache-Control':ext==='.html'?'no-cache':'public, max-age=3600'});fs.createReadStream(file).pipe(res);
});
server.listen(PORT,'0.0.0.0',()=>console.log(`Claude Cabs platform listening on ${PORT}`));
