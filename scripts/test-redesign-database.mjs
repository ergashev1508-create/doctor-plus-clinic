import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { PGlite } from '@electric-sql/pglite';

// Real PostgreSQL SQL and transactions, a local shim for the two PostgREST endpoints.
const db = new PGlite();
const doctorId = 'kabulova-gulbara-saparalievna';
const secret = randomUUID();
let child, shim;
try {
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  await db.exec(await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
  await db.exec(`insert into doctors values ('${doctorId}','Test Doctor','Test','Test','',4,'Test');
    insert into settings values ('untouched','do not change');
    insert into bookings values ('legacy','${doctorId}','Demo','Legacy','100','2020-01-01','12:00','Existing',0,'','Новая',now());`);
  await db.query('insert into admin_users values ($1,$2,$3,null)', ['a','tester',createHash('sha256').update(secret).digest('hex')]);
  const migration = await readFile(new URL('../supabase/redesign.sql', import.meta.url),'utf8');
  await db.exec(migration);
  await db.exec(migration);
  for (const role of ['anon','authenticated']) {
    const priv = await db.query("select has_function_privilege($1,'clinic_snapshot(boolean,date)','execute') as r, has_function_privilege($1,'clinic_apply(text,jsonb)','execute') as w",[role]);
    assert.deepEqual(priv.rows[0], {r:false,w:false});
  }
  await db.exec('grant select,insert,update,delete on all tables in schema public to service_role; set role service_role;');
  const snapshot = async () => (await db.query('select clinic_snapshot(true,null) s')).rows[0].s;
  const before = await snapshot();
  await assert.rejects(db.query('select clinic_apply($1,$2)',[before.revision,JSON.stringify([
    {action:'config',table:'settings',row:{key:'redesign.hours',value:'[]'}},
    {action:'insert',table:'bookings',row:{id:'invalid'}}
  ])]));
  assert.deepEqual(await snapshot(),before,'failed transaction rolled back');
  shim = createServer(async (req,res) => {
    try {
      assert.equal(req.headers.apikey, secret);
      let raw=''; for await (const part of req) raw+=part;
      const body=JSON.parse(raw);
      const snapshotCall=req.url==='/rest/v1/rpc/clinic_snapshot';
      assert.ok(snapshotCall || req.url==='/rest/v1/rpc/clinic_apply');
      const result=snapshotCall
        ? await db.query('select clinic_snapshot($1,$2) data',[body.full_access,body.slot_date])
        : await db.query('select clinic_apply($1,$2) data',[body.expected_revision,JSON.stringify(body.changes)]);
      res.setHeader('content-type','application/json'); res.end(JSON.stringify(result.rows[0].data));
    } catch(e) {res.statusCode=409; res.end(JSON.stringify({code:e.code ?? 'TEST'}));}
  });
  shim.listen(0,'127.0.0.1'); await once(shim,'listening');
  const port='4193';
  child=spawn(process.execPath,['--import','tsx','server.ts'],{env:{...process.env,
    NODE_ENV:'production',HOST:'127.0.0.1',PORT:port,SUPABASE_URL:'http://127.0.0.1:'+shim.address().port,
    SUPABASE_SERVICE_ROLE_KEY:secret,SESSION_SECRET:randomUUID()},stdio:['ignore','pipe','pipe']});
  await new Promise((ok,fail)=>{
    const timer=setTimeout(()=>fail(Error('Server start timed out')),30000);
    child.stdout.on('data',b=>{if(b.toString().includes('Server running')){clearTimeout(timer);ok();}});
    child.once('exit',code=>{clearTimeout(timer);fail(Error('Server stopped: '+code));});
  });
  let cookie='';
  const call=(path,body,method=body?'POST':'GET')=>fetch('http://127.0.0.1:'+port+'/api/'+path,{
    method,headers:{'content-type':'application/json','x-forwarded-proto':'https',cookie},body:body?JSON.stringify(body):undefined});
  const login=await call('auth/login',{username:'tester',password:secret});
  assert.equal(login.status,200);
  cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('admin/seed',{})).status,403);
  const services=await (await call('admin/services')).json();
  const service=services.find(s=>s.bookable && s.doctorIds.includes(doctorId) && s.durationMinutes<=30);
  const date=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  const hours=(enabled)=>call('admin/booking-hours',{doctorId,day:date,enabled,slots:['14:00']},'PATCH');
  assert.equal((await hours(false)).status,200);
  const slots=async()=> (await (await call('availability?'+new URLSearchParams({doctorId,date,serviceId:service.id}))).json()).slots;
  assert.deepEqual(await slots(),[]);
  assert.equal((await hours(true)).status,200);
  assert.deepEqual(await slots(),['14:00']);
  const booking={doctorId,serviceId:service.id,date,time:'14:00',patientName:'Demo',patientLastName:'Patient',patientPhone:'996555000000'};
  const attempts=await Promise.all(Array.from({length:8},()=>call('appointments',booking)));
  assert.equal(attempts.filter(r=>r.status===201).length,1);
  assert.equal(attempts.filter(r=>r.status===409).length,7);
  assert.deepEqual(await slots(),[]);
  assert.equal((await call('admin/services/'+service.id,{...service,visible:false},'PATCH')).status,200);
  assert.ok(!(await (await call('services')).json()).some(s=>s.id===service.id));
  const after=await snapshot();
  assert.deepEqual(after.bookings.find(b=>b.id==='legacy'),before.bookings[0]);
  assert.equal(after.bookings.length,2);
  assert.equal(after.notifications.length,1);
  assert.equal(after.patients.length,1);
  assert.equal(after.patients[0].total_visits,1);
  assert.equal(after.bookings.find(b=>b.id!=='legacy').duration_minutes,service.durationMinutes);
  assert.ok(after.settings.some(s=>s.key==='untouched' && s.value==='do not change'));
  console.log('PASS: additive migration, role restrictions, rollback, admin login, hours, service edits, legacy preservation and eight competing bookings');
} finally {
  if (child && child.exitCode===null) {const exit=once(child,'exit');child.kill();await exit;}
  if (shim?.listening) {shim.closeAllConnections();await new Promise(resolve=>shim.close(resolve));}
  await db.close();
}
