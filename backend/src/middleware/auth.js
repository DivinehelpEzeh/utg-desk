import jwt from 'jsonwebtoken';
import {User} from '../models/index.js';
import {accessAllowed} from '../services/authPolicy.js';
export function fail(status,message){const e=new Error(message);e.status=status;throw e;}
export async function auth(req,res,next){
 const match=req.headers.authorization?.match(/^Bearer (.+)$/);
 if(!match) return next(Object.assign(new Error('Sign in required.'),{status:401}));
 try{const payload=jwt.verify(match[1],process.env.JWT_SECRET);req.user=await User.findById(payload.sub);if(!accessAllowed(req.user))fail(401,'Account is not permitted to access this service.');next();}
 catch{next(Object.assign(new Error('Invalid or expired session.'),{status:401}));}
}
export const roles=(...allowed)=>(req,res,next)=>allowed.includes(req.user.role)?next():next(Object.assign(new Error('Permission denied.'),{status:403}));
export function errorHandler(err,req,res,next){
 if(err.code===11000)return res.status(409).json({message:'A record with those details already exists.'});
 if(['ValidationError','CastError'].includes(err.name))return res.status(400).json({message:'Invalid input: '+err.message});
 if(err.type==='entity.parse.failed')return res.status(400).json({message:'Invalid JSON.'});
 const status=err.status||500;
 if(status>=500&&status!==503)console.error(err);
 res.status(status).json({message:status>=500&&status!==503?'Unexpected server error.':err.message});
}
