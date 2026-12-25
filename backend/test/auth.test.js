import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesStudentEmail,accessAllowed,isDemoAccount} from '../src/services/authPolicy.js';
import {register,verify,codeDigest} from '../src/services/authService.js';
import {User,EmailVerification} from '../src/models/index.js';

test('official UTG student email and MAT must match exactly',()=>{
 assert.equal(matchesStudentEmail('AB22316000@UTG.EDU.GM','22316000'),true);
 for(const email of ['ab22316000@gmail.com','ab22316001@utg.edu.gm','abc22316000@utg.edu.gm','ab2231600@utg.edu.gm','ab22316000@utg.edu.gm.evil.net','ab22316000+test@utg.edu.gm'])assert.equal(matchesStudentEmail(email,'22316000'),false,email);
});
test('unverified students and unapproved staff cannot authenticate',()=>{
 const user={role:'student',email:'ab22316000@utg.edu.gm',studentId:'22316000'};
 assert.equal(accessAllowed(user),false);assert.equal(accessAllowed({...user,emailVerifiedAt:new Date()}),true);
 const staff={role:'officer',email:'lecturer@personal.example',department:'office'};
 assert.equal(accessAllowed({...staff,staffStatus:'pending'}),false);
 assert.equal(accessAllowed({...staff,staffStatus:'rejected'}),false);
 assert.equal(accessAllowed({...staff,staffStatus:'approved',department:null}),false);
 assert.equal(accessAllowed({...staff,staffStatus:'approved'}),true);
});
test('public student cannot register a non-UTG email',async()=>{
 await assert.rejects(register({name:'Test Student',email:'student@gmail.com',studentId:'22316000',password:'ValidDemoPass123'}),e=>e.status===400);
});
test('valid registration fails closed when no transactional mail provider is set',async()=>{
 const original=process.env.BREVO_API_KEY;delete process.env.BREVO_API_KEY;
 try{await assert.rejects(register({name:'Test Student',email:'ab22316000@utg.edu.gm',studentId:'22316000',password:'ValidDemoPass123'}),e=>e.status===503);}
 finally{if(original!==undefined)process.env.BREVO_API_KEY=original;}
});
test('registration sends a code via Brevo, persists only a digest, and activates the user only after valid code',async t=>{
 const prev={key:process.env.BREVO_API_KEY,email:process.env.BREVO_SENDER_EMAIL,jwt:process.env.JWT_SECRET};
 process.env.BREVO_API_KEY='fake-test-key';process.env.BREVO_SENDER_EMAIL='desk@example.test';process.env.JWT_SECRET='test-only-secret-of-sufficient-length-for-hmac';
 t.after(()=>{for(const [key,v] of Object.entries({BREVO_API_KEY:prev.key,BREVO_SENDER_EMAIL:prev.email,JWT_SECRET:prev.jwt})){if(v===undefined)delete process.env[key];else process.env[key]=v}});
 let pending,mail,created=0,used=false,attempts=0;
 t.mock.method(User,'exists',async()=>false);
 t.mock.method(EmailVerification,'deleteOne',async()=>({}));
 t.mock.method(EmailVerification,'findOneAndUpdate',(filter,update,options)=>{
   if(options.upsert){pending={...update.$set,...update.$setOnInsert,sendCount:1};return Promise.resolve(pending);}
   return {select:async()=>{if(!used&&attempts<5&&pending.digest===filter.digest&&pending.challengeId===filter.challengeId){used=true;return pending;}return null;}};
 });
 t.mock.method(EmailVerification,'updateOne',async()=>{attempts++;return {}});
 t.mock.method(User,'create',async body=>{created++;return {...body,id:'mock-user'}});
 t.mock.method(globalThis,'fetch',async (url,options)=>{assert.equal(url,'https://api.brevo.com/v3/smtp/email');assert.equal(options.headers['api-key'],'fake-test-key');mail=JSON.parse(options.body);return {ok:true};});
 const begin=await register({name:'Example Student',email:'ab22316000@utg.edu.gm',studentId:'22316000',password:'ValidDemoPass123',role:'admin'});
 assert.equal(begin.verificationRequired,true);assert.equal(begin.token,undefined);assert.equal(created,0);
 const code=mail.textContent.match(/code is ([0-9]{6})/)[1];
 assert.equal(mail.to[0].email,'ab22316000@utg.edu.gm');
 assert.equal(pending.digest,codeDigest(begin.challengeId,code));assert.equal(pending.code,undefined);
 assert.notEqual(pending.passwordHash,'ValidDemoPass123');
 let wrong=code==='123456'?'123457':'123456';
 await assert.rejects(verify({challengeId:begin.challengeId,code:wrong}),e=>e.status===400);
 assert.equal(attempts,1);assert.equal(created,0);
 const result=await verify({challengeId:begin.challengeId,code});assert.equal(result.user.role,'student');assert.equal(result.user.emailVerified,true);assert.ok(result.token);assert.equal(created,1);
 await assert.rejects(verify({challengeId:begin.challengeId,code}),e=>e.status===400);
 assert.equal(created,1);
});
