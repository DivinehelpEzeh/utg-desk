import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import {randomInt,randomBytes,createHmac} from 'node:crypto';
import {User,Department,EmailVerification} from '../models/index.js';
import {fail} from '../middleware/auth.js';
import {normalizeEmail,validEmail,matchesStudentEmail,accessAllowed} from './authPolicy.js';
import {assertMailConfigured,sendVerificationCode} from './mailService.js';

const TEN_MINUTES=10*60*1000, ONE_MINUTE=60*1000, ONE_DAY=24*60*60*1000;
const MAX_ATTEMPTS=5, MAX_SENDS=5;
const profile=u=>({id:u.id,name:u.name,email:u.email,role:u.role,studentId:u.studentId,department:u.department,emailVerified:!!u.emailVerifiedAt,staffStatus:u.staffStatus});
function session(user){return {user:profile(user),token:jwt.sign({sub:user.id},process.env.JWT_SECRET,{expiresIn:'8h'})};}
const newCode=()=>String(randomInt(100000,1000000));
export const codeDigest=(challengeId,code,secret=process.env.JWT_SECRET)=>createHmac('sha256',secret).update('utgdesk-verify:'+challengeId+':'+code).digest('hex');
const validChallenge=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const challengeResponse=(p)=>({verificationRequired:true,challengeId:p.challengeId,email:p.email,expiresIn:600,resendAfter:60});
function validateBase({name,email,password}){
 if(typeof name!=='string'||!name.trim()||name.trim().length>100||!validEmail(email)||typeof password!=='string'||password.length<8||Buffer.byteLength(password)>72)fail(400,'Enter your full name, a valid email and a password of 8–72 bytes.');
}
async function startVerification({email,name,studentId,passwordHash,existingUser}){
 assertMailConfigured();
 const now=new Date(),code=newCode(),challengeId=randomBytes(32).toString('hex');
 await EmailVerification.deleteOne({email,cleanupAt:{$lte:now}});
 let pending;
 try{
  pending=await EmailVerification.findOneAndUpdate({email,nextSendAt:{$lte:now},sendCount:{$lt:MAX_SENDS}},{
   $set:{email,name,studentId,passwordHash,challengeId,digest:codeDigest(challengeId,code),attempts:0,codeExpiresAt:new Date(+now+TEN_MINUTES),nextSendAt:new Date(+now+ONE_MINUTE),...(existingUser?{existingUser}:{})},
   $unset:{consumedAt:1,...(!existingUser?{existingUser:1}:{})},
   $inc:{sendCount:1},$setOnInsert:{cleanupAt:new Date(+now+ONE_DAY)}
  },{new:true,upsert:true,setDefaultsOnInsert:false,runValidators:true});
 }catch(e){if(e.code===11000)fail(429,'Please wait one minute before requesting another code. A maximum of five codes per day is allowed.');throw e;}
 await sendVerificationCode(email,code);
 return challengeResponse(pending);
}
export async function register(body){
 const {name,password}=body,email=normalizeEmail(body.email),studentId=typeof body.studentId==='string'?body.studentId.trim():'';
 validateBase({name,email,password});
 if(!matchesStudentEmail(email,studentId))fail(400,'Use your UTG student email: two initials followed by your 8-digit MAT number and @utg.edu.gm. The MAT number must match.');
 assertMailConfigured();
 if(await User.exists({email}))fail(409,'An account already exists for this email. Please sign in.');
 if(await User.exists({studentId,role:'student',emailVerifiedAt:{$type:'date'}}))fail(409,'An account already exists for this MAT number.');
 return startVerification({email,name:name.trim(),studentId,passwordHash:await bcrypt.hash(password,12)});
}
export async function resend({challengeId}){
 if(!validChallenge(challengeId))fail(400,'Restart registration to request a new code.');
 assertMailConfigured();
 const now=new Date(),code=newCode();
 const pending=await EmailVerification.findOneAndUpdate({challengeId,consumedAt:{$exists:false},cleanupAt:{$gt:now},nextSendAt:{$lte:now},sendCount:{$lt:MAX_SENDS}},{$set:{digest:codeDigest(challengeId,code),attempts:0,codeExpiresAt:new Date(+now+TEN_MINUTES),nextSendAt:new Date(+now+ONE_MINUTE)},$inc:{sendCount:1}},{new:true});
 if(!pending)fail(429,'Please wait before requesting another code, or restart registration. A maximum of five codes per day is allowed.');
 await sendVerificationCode(pending.email,code);return challengeResponse(pending);
}
export async function verify({challengeId,code}){
 if(!validChallenge(challengeId)||typeof code!=='string'||!/^[0-9]{6}$/.test(code))fail(400,'Enter the six-digit verification code.');
 const now=new Date();
 const active={challengeId,consumedAt:{$exists:false},codeExpiresAt:{$gt:now},cleanupAt:{$gt:now},attempts:{$lt:MAX_ATTEMPTS}};
 const digest=codeDigest(challengeId,code);
 // Claim a valid code atomically; an already-used code cannot issue another session.
 const pending=await EmailVerification.findOneAndUpdate({...active,digest},{$set:{consumedAt:now}},{new:true}).select('+passwordHash');
 if(!pending){
  await EmailVerification.updateOne({...active,digest:{$ne:digest}},{$inc:{attempts:1}});
  fail(400,'Invalid or expired code. Request a new code if needed; five attempts are allowed.');
 }
 let user;
 if(pending.existingUser){
  user=await User.findOneAndUpdate({_id:pending.existingUser,email:pending.email,role:'student',passwordHash:pending.passwordHash,emailVerifiedAt:null},{$set:{emailVerifiedAt:now}},{new:true});
  if(!user)fail(409,'This account has changed. Please sign in again.');
 }else{
  user=await User.create({name:pending.name,email:pending.email,studentId:pending.studentId,passwordHash:pending.passwordHash,role:'student',emailVerifiedAt:now});
 }
 return session(user);
}
export async function requestStaff(body){
 const {name,password}=body,email=normalizeEmail(body.email),jobTitle=typeof body.jobTitle==='string'?body.jobTitle.trim():'',requestedOffice=typeof body.requestedOffice==='string'?body.requestedOffice.trim():'';
 validateBase({name,email,password});
 if(!jobTitle||jobTitle.length>100||!requestedOffice||requestedOffice.length>120)fail(400,'Enter your job title and requested department.');
 if(await User.exists({email}))fail(409,'An account already exists for this email. Please sign in.');
 await User.create({name:name.trim(),email,passwordHash:await bcrypt.hash(password,12),role:'officer',staffStatus:'pending',jobTitle,requestedOffice});
 return {message:'Your staff access request has been submitted. An administrator must approve it before you can sign in.',pending:true};
}
export async function login({email,password}){
 email=normalizeEmail(email);
 if(!validEmail(email)||typeof password!=='string'||Buffer.byteLength(password)>72)fail(400,'Enter a valid email and password.');
 const user=await User.findOne({email}).select('+passwordHash');
 if(!user||!(await bcrypt.compare(password,user.passwordHash)))fail(401,'Invalid email or password.');
 if(accessAllowed(user))return session(user);
 if(user.role==='officer')fail(403,user.staffStatus==='rejected'?'Your staff access request was declined. Contact the administrator.':'Your staff account is awaiting administrator approval.');
 if(user.role==='student'&&matchesStudentEmail(user.email,user.studentId)&&!user.emailVerifiedAt){
  return startVerification({email:user.email,name:user.name,studentId:user.studentId,passwordHash:user.passwordHash,existingUser:user._id});
 }
 fail(403,'Use an approved university account. Students must verify their UTG email.');
}
export async function listStaff(){
 return User.find({role:'officer',email:{$ne:'officer@example.test'}}).select('name email jobTitle requestedOffice department staffStatus createdAt approvedAt').populate('department','name').sort({createdAt:-1});
}
export async function reviewStaff(admin,id,body){
 const {status,department}=body;
 if(!['approved','rejected'].includes(status))fail(400,'Choose approve or reject.');
 const filter={_id:id,role:'officer',email:{$ne:'officer@example.test'}};
 if(status==='approved'&&(!department||!(await Department.exists({_id:department}))))fail(400,'Assign an existing university office before approval.');
 const update=status==='approved'?{$set:{staffStatus:'approved',department,approvedAt:new Date(),approvedBy:admin._id}}:{$set:{staffStatus:'rejected'},$unset:{department:1,approvedAt:1,approvedBy:1}};
 const user=await User.findOneAndUpdate(filter,update,{new:true}).select('name email jobTitle requestedOffice department staffStatus createdAt approvedAt').populate('department','name');
 if(!user)fail(404,'Staff access request not found.');
 return user;
}
export {profile};
