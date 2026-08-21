const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const app = express();
const PORT = Number(process.env.PORT || 8080);
const DATA = path.join(__dirname,'data');
const DB = path.join(DATA,'store.json');
fs.mkdirSync(DATA,{recursive:true});
const defaultDb={
  settings:{storeName:process.env.STORE_NAME||'BLOCKY STORE',logoUrl:'',bannerUrl:'',whatsapp:'',telegram:'',currency:'IDR',paymentNote:'Pembayaran diproses setelah pembayaran diterima.'},
  products:[
    {id:'p1',name:'Premium Access',category:'PREMIUM',price:25000,stock:99,image:'',description:'Akses premium digital.',active:true},
    {id:'p2',name:'Cloud 10GB',category:'HOSTING',price:15000,stock:99,image:'',description:'Hosting 10GB.',active:true},
    {id:'p3',name:'Panel Pro',category:'TOOLS',price:35000,stock:50,image:'',description:'Panel digital premium.',active:true},
    {id:'p4',name:'Lifetime Key',category:'PREMIUM',price:50000,stock:20,image:'',description:'Lisensi lifetime.',active:true}
  ],
  payments:[
    {id:'qris',name:'QRIS',type:'manual',account:'',instructions:'Scan QRIS lalu kirim bukti pembayaran.',imageUrl:'',active:true},
    {id:'bank',name:'BANK TRANSFER',type:'manual',account:'',instructions:'Transfer sesuai total lalu kirim bukti.',imageUrl:'',active:false},
    {id:'ewallet',name:'E-WALLET',type:'manual',account:'',instructions:'Kirim pembayaran ke nomor e-wallet toko.',imageUrl:'',active:false}
  ],
  orders:[]
};
function load(){if(!fs.existsSync(DB)){fs.writeFileSync(DB,JSON.stringify(defaultDb,null,2));return structuredClone(defaultDb)}try{return JSON.parse(fs.readFileSync(DB,'utf8'))}catch(e){return structuredClone(defaultDb)}}
let db=load();
function save(){fs.writeFileSync(DB,JSON.stringify(db,null,2))}
function id(){return crypto.randomBytes(6).toString('hex')}
function money(n){return new Intl.NumberFormat('id-ID').format(n)}
const sessions=new Map();
app.use(express.json({limit:'2mb'}));app.use(express.urlencoded({extended:true}));
app.use(express.static(path.join(__dirname,'public')));
function auth(req,res,next){const s=req.headers.authorization||'';const token=s.startsWith('Bearer ')?s.slice(7):'';if(!sessions.has(token))return res.status(401).json({error:'unauthorized'});next()}
app.get('/api/store',(req,res)=>res.json({settings:db.settings,products:db.products.filter(p=>p.active),payments:db.payments.filter(p=>p.active)}));
app.get('/api/order/:id',(req,res)=>{const o=db.orders.find(x=>x.id===req.params.id);if(!o)return res.status(404).json({error:'order not found'});res.json(o)});
app.post('/api/order',async(req,res)=>{
 const {customer,items,paymentId}=req.body;if(!customer?.name||!customer?.contact||!Array.isArray(items)||!items.length)return res.status(400).json({error:'data checkout belum lengkap'});
 let lines=[];let total=0;
 for(const x of items){const p=db.products.find(y=>y.id===x.productId&&y.active);const qty=Math.max(1,Math.min(99,Number(x.qty)||1));if(!p)return res.status(400).json({error:'produk tidak tersedia'});if(p.stock<qty)return res.status(400).json({error:`stok ${p.name} tidak cukup`});lines.push({productId:p.id,name:p.name,price:p.price,qty});total+=p.price*qty}
 const pay=db.payments.find(x=>x.id===paymentId&&x.active);if(!pay)return res.status(400).json({error:'metode pembayaran tidak tersedia'});
 const order={id:'ORD-'+Date.now().toString(36).toUpperCase(),createdAt:new Date().toISOString(),customer,items:lines,total,paymentId:pay.id,paymentName:pay.name,status:'WAITING_PAYMENT',paymentStatus:'PENDING'};
 db.orders.unshift(order);lines.forEach(l=>{const p=db.products.find(x=>x.id===l.productId);if(p&&p.stock<100000)p.stock-=l.qty});save();res.json({order,store:db.settings,payment:pay});
});
app.post('/api/admin/login',(req,res)=>{const {username,password}=req.body;if(username!==(process.env.ADMIN_USER||'admin')||password!==(process.env.ADMIN_PASSWORD||'admin123'))return res.status(401).json({error:'username/password salah'});const token=crypto.randomBytes(24).toString('hex');sessions.set(token,Date.now()+86400000);res.json({token})});
app.get('/api/admin/data',auth,(req,res)=>res.json(db));
app.post('/api/admin/products',auth,(req,res)=>{const p={id:id(),name:String(req.body.name||'Produk'),category:String(req.body.category||'LAINNYA'),price:Number(req.body.price)||0,stock:Number(req.body.stock)||0,image:String(req.body.image||''),description:String(req.body.description||''),active:req.body.active!==false};db.products.push(p);save();res.json(p)});
app.put('/api/admin/products/:id',auth,(req,res)=>{const p=db.products.find(x=>x.id===req.params.id);if(!p)return res.status(404).json({error:'not found'});Object.assign(p,{name:String(req.body.name??p.name),category:String(req.body.category??p.category),price:Number(req.body.price??p.price),stock:Number(req.body.stock??p.stock),image:String(req.body.image??p.image),description:String(req.body.description??p.description),active:req.body.active!==false});save();res.json(p)});
app.delete('/api/admin/products/:id',auth,(req,res)=>{db.products=db.products.filter(x=>x.id!==req.params.id);save();res.json({ok:true})});
app.put('/api/admin/settings',auth,(req,res)=>{db.settings={...db.settings,...req.body};save();res.json(db.settings)});
app.put('/api/admin/payments/:id',auth,(req,res)=>{const p=db.payments.find(x=>x.id===req.params.id);if(!p)return res.status(404).json({error:'not found'});Object.assign(p,{name:String(req.body.name??p.name),account:String(req.body.account??p.account),instructions:String(req.body.instructions??p.instructions),imageUrl:String(req.body.imageUrl??p.imageUrl),active:req.body.active!==false});save();res.json(p)});
app.put('/api/admin/orders/:id',auth,(req,res)=>{const o=db.orders.find(x=>x.id===req.params.id);if(!o)return res.status(404).json({error:'not found'});if(req.body.status)o.status=req.body.status;if(req.body.paymentStatus)o.paymentStatus=req.body.paymentStatus;save();res.json(o)});
app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'public','index.html')));
app.listen(PORT,()=>console.log(`Blocky Store running on port ${PORT}`));
