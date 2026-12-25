import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import {Department,User,Slot,Complaint} from './models/index.js';
const passwords=Object.fromEntries(['student','officer','admin'].map(role=>[role,process.env['DEMO_'+role.toUpperCase()+'_PASSWORD']||process.env.DEMO_PASSWORD]));
if(!process.env.MONGODB_URI||Object.values(passwords).some(p=>!p||p.length<10||Buffer.byteLength(p)>72))throw new Error('Configure MONGODB_URI and strong demo passwords (10–72 bytes).');
await mongoose.connect(process.env.MONGODB_URI);
if(process.env.SEED_DEMO==='true'&&mongoose.connection.name!=='utgdesk'){await mongoose.disconnect();throw new Error('Hosted demo seed is restricted to the utgdesk database.');}
await Promise.all([Department.init(),User.init(),Slot.init(),Complaint.init()]);
const offices=[['Examinations Office','Missing grades, result corrections and exam queries','Faraba campus · Office A','Missing grade','Result correction'],['Finance Department','Fee payments and payment confirmations','Faraba campus · Office B','Fee discrepancy','Payment confirmation'],['Registry','Registration and student records','Faraba campus · Office C','Registration','Student records'],['ICT Helpdesk','Portal access and account assistance','Faraba campus · Office D','Portal access','Email issue']];
for(const [name,description,location,...categories] of offices)await Department.findOneAndUpdate({name},{$setOnInsert:{name,description,location,categories,directBooking:true}},{upsert:true});
const dept=await Department.findOne({name:'Examinations Office'});
for(const [role,name,email,department] of [['student','Awa Jallow','student@example.test',null],['officer','Exam Officer','officer@example.test',dept._id],['admin','Desk Administrator','admin@example.test',null]])await User.findOneAndUpdate({email},{$setOnInsert:{name,email,role,passwordHash:await bcrypt.hash(passwords[role],12),studentId:role==='student'?'DEMO-001':undefined,department}},{upsert:true});
const list=await Department.find();
for(const d of list)for(let day=1;day<=5;day++)for(const hour of [9,10,11,12]){
 const start=new Date();start.setUTCDate(start.getUTCDate()+day);start.setUTCHours(hour,0,0,0);const end=new Date(+start+30*60000);
 await Slot.findOneAndUpdate({department:d._id,start},{$setOnInsert:{department:d._id,start,end,status:'open'}},{upsert:true});
}
const student=await User.findOne({email:'student@example.test'});
await Complaint.findOneAndUpdate({student:student._id,title:'Missing examination result'},{$setOnInsert:{student:student._id,department:dept._id,title:'Missing examination result',category:'Missing grade',description:'My final examination result is missing from the student portal.',status:'visit',logs:[{status:'submitted',message:'Complaint submitted.'},{status:'visit',message:'Please book an appointment and bring your student ID and course registration slip.'}]}},{upsert:true});
console.log('Fictional demonstration records seeded.');await mongoose.disconnect();
