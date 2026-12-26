import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import {validStudentId,accessAllowed,isDemoAccount} from '../src/services/authPolicy.js';
import {register,login,requestStaff} from '../src/services/authService.js';
import {createComplaint} from '../src/services/deskService.js';
import {User,Department,Complaint} from '../src/models/index.js';

function testSecret(t){
 const prior=process.env.JWT_SECRET;
 process.env.JWT_SECRET='test-only-secret-of-sufficient-length-for-jwt';
 t.after(()=>{if(prior===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=prior});
 return process.env.JWT_SECRET;
}

test('MAT number requires exactly eight digits; personal email accepted',()=>{
 assert.equal(validStudentId('22316000'),true);
 for(const value of ['2231600','223160001','DEMO-001','2231600A','',null,22316000])assert.equal(validStudentId(value),false);
 const student={role:'student',name:'Example Student',email:'student@example.org',studentId:'22316000'};
 assert.equal(accessAllowed(student),true);
 assert.equal(accessAllowed({...student,name:''}),false);
 assert.equal(accessAllowed({...student,studentId:''}),false);
});
test('staff still requires admin approval and an assigned office',()=>{
 const staff={role:'officer',email:'lecturer@personal.example',department:'office'};
 assert.equal(accessAllowed({...staff,staffStatus:'pending'}),false);
 assert.equal(accessAllowed({...staff,staffStatus:'rejected'}),false);
 assert.equal(accessAllowed({...staff,staffStatus:'approved',department:null}),false);
 assert.equal(accessAllowed({...staff,staffStatus:'approved'}),true);
});
test('registration rejects missing full name, invalid MAT, invalid email and short password',async()=>{
 const body={name:'Test Student',email:'student@example.org',studentId:'22316000',password:'ValidDemoPass123'};
 for(const bad of [{name:' '},{studentId:'123'},{studentId:''},{email:'invalid'},{password:'short'}])
  await assert.rejects(register({...body,...bad}),e=>e.status===400);
});
test('student registers with personal email and receives immediate session without Brevo',async t=>{
 const secret=testSecret(t);
 const body={name:'  Example  Student ',email:'Student@Example.org ',studentId:'22316000',password:'ValidDemoPass123',role:'admin',department:'not-allowed'};
 let saved;
 t.mock.method(User,'exists',async()=>false);
 t.mock.method(User,'create',async data=>{saved=data;return {...data,id:'mock-student'}});
 t.mock.method(globalThis,'fetch',async()=>{assert.fail('No email or external network calls should occur')});
 const result=await register(body);
 assert.equal(result.user.name,'Example Student');
 assert.equal(result.user.studentId,'22316000');
 assert.equal(result.user.email,'student@example.org');
 assert.equal(result.user.role,'student');
 assert.equal(result.verificationRequired,undefined);
 assert.equal(saved.department,undefined);
 assert.equal(saved.emailVerifiedAt,undefined);
 assert.ok(await bcrypt.compare(body.password,saved.passwordHash));
 assert.equal(jwt.verify(result.token,secret).sub,'mock-student');
 t.mock.method(User,'findOne',()=>({select:async()=>({...saved,id:'mock-student'})}));
 const signedIn=await login({email:'student@example.org',password:body.password});
 assert.equal(signedIn.user.studentId,'22316000');
 assert.ok(signedIn.token);
});
test('duplicate and reserved demo email cannot be used for public registration',async t=>{
 t.mock.method(User,'exists',async()=>true);
 const body={name:'Test Student',email:'student@example.org',studentId:'22316000',password:'ValidDemoPass123'};
 await assert.rejects(register(body),e=>e.status===409);
 await assert.rejects(register({...body,email:'student@example.test'}),e=>e.status===409);
});
test('staff request accepts a personal email but issues no session',async t=>{
 let saved;
 t.mock.method(User,'exists',async()=>false);
 t.mock.method(User,'create',async data=>{saved=data;return data});
 const result=await requestStaff({name:'Example Lecturer',email:'lecturer@example.org',password:'StrongPassword123',jobTitle:'Lecturer',requestedOffice:'Registry',role:'admin'});
 assert.equal(result.pending,true);
 assert.equal(result.token,undefined);
 assert.equal(saved.role,'officer');
 assert.equal(saved.staffStatus,'pending');
 assert.equal(accessAllowed(saved),false);
 await assert.rejects(requestStaff({name:'Fake Officer',email:'officer@example.test',password:'StrongPassword123',jobTitle:'Lecturer',requestedOffice:'Registry'}),e=>e.status===409);
});
test('complaints are linked to the authenticated student, not an ID supplied in the request',async t=>{
 const student={_id:'actual-student',role:'student',name:'Example Student',studentId:'22316000'};
 t.mock.method(Department,'findById',async()=>({_id:'office'}));
 let saved,fields;
 t.mock.method(Complaint,'create',async data=>{saved=data;return {...data,id:'new-complaint'}});
 t.mock.method(Complaint,'findOne',filter=>{assert.equal(filter.student,'actual-student');return {populate(name,projection){if(name==='student')fields=projection;return this},then(resolve){resolve({...saved,student})}}});
 const c=await createComplaint(student,{department:'office',title:'Example issue',category:'Other',description:'A fictional complaint.',student:'another-account',studentId:'99999999'});
 assert.equal(saved.student,'actual-student');
 assert.equal(saved.studentId,undefined);
 assert.equal(c.student.name,'Example Student');
 assert.equal(c.student.studentId,'22316000');
 assert.match(fields,/studentId/);
});
