import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import {User,Department} from '../models/index.js';
import {fail} from '../middleware/auth.js';
import {normalizeEmail,validEmail,validStudentId,validName,isReservedDemoEmail,accessAllowed} from './authPolicy.js';

const profile=u=>({id:u.id,name:u.name,email:u.email,role:u.role,studentId:u.studentId,department:u.department,staffStatus:u.staffStatus});
function session(user){return {user:profile(user),token:jwt.sign({sub:user.id},process.env.JWT_SECRET,{expiresIn:'8h'})};}
function validateBase({name,email,password}){
 if(!validName(name)||!validEmail(email)||typeof password!=='string'||password.length<8||Buffer.byteLength(password)>72)fail(400,'Enter your full name, a valid email and a password of 8–72 bytes.');
}
export async function register(body){
 const {name,password}=body,email=normalizeEmail(body.email),studentId=typeof body.studentId==='string'?body.studentId.trim():'';
 validateBase({name,email,password});
 if(!validStudentId(studentId))fail(400,'Enter your 8-digit MAT number.');
 if(isReservedDemoEmail(email)||await User.exists({email}))fail(409,'An account already exists for this email. Please sign in.');
 // Full name and MAT are self-reported; registration never grants staff/admin access.
 const user=await User.create({name:name.trim().replace(/\s+/g,' '),email,studentId,passwordHash:await bcrypt.hash(password,12),role:'student'});
 return session(user);
}
export async function requestStaff(body){
 const {name,password}=body,email=normalizeEmail(body.email),jobTitle=typeof body.jobTitle==='string'?body.jobTitle.trim():'',requestedOffice=typeof body.requestedOffice==='string'?body.requestedOffice.trim():'';
 validateBase({name,email,password});
 if(!jobTitle||jobTitle.length>100||!requestedOffice||requestedOffice.length>120)fail(400,'Enter your job title and requested department.');
 if(isReservedDemoEmail(email)||await User.exists({email}))fail(409,'An account already exists for this email. Please sign in.');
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
 if(user.role==='student')fail(403,'Your account requires a valid full name and 8-digit MAT number. Contact the administrator.');
 fail(403,'Use an approved account.');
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
