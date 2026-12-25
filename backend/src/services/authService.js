import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import {User} from '../models/index.js';
import {fail} from '../middleware/auth.js';
const profile=u=>({id:u.id,name:u.name,email:u.email,role:u.role,studentId:u.studentId,department:u.department});
function session(user){return {user:profile(user),token:jwt.sign({sub:user.id},process.env.JWT_SECRET,{expiresIn:'8h'})};}
export async function register({name,email,password,studentId}){
 if(typeof name!=='string'||!name.trim()||typeof email!=='string'||typeof studentId!=='string'||!studentId.trim()||typeof password!=='string'||password.length<8||Buffer.byteLength(password)>72)fail(400,'Name, student ID, email and password (8–72 bytes) are required.');
 const user=await User.create({name,email,passwordHash:await bcrypt.hash(password,12),studentId,role:'student'});
 return session(user);
}
export async function login({email,password}){
 if(typeof email!=='string'||typeof password!=='string')fail(400,'Email and password are required.');
 const user=await User.findOne({email:email.toLowerCase().trim()}).select('+passwordHash');
 if(!user||!(await bcrypt.compare(password,user.passwordHash)))fail(401,'Invalid email or password.');
 return session(user);
}
export {profile};
