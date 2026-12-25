import {Department,Complaint,Slot,User} from '../models/index.js';
import {fail} from '../middleware/auth.js';
export const same=(a,b)=>String(a)===String(b);
const isStudent=u=>u.role==='student';
function officeScope(u){return u.role==='officer'?{department:u.department}:{};}
function complaintScope(u){return isStudent(u)?{student:u._id}:officeScope(u);}
function checkOffice(u,id){if(u.role==='officer'&&!same(id,u.department))fail(403,'This is not your office.');}
const populateComplaint=q=>q.populate('department','name location categories').populate('student','name studentId email');
const populateSlot=q=>q.populate('department','name location').populate('bookedBy','name studentId').populate('complaint','title status');
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
const deptKeys=['name','description','location','categories','directBooking'];
export async function departments(){return Department.find().sort('name');}
export async function department(id){const d=await Department.findById(id);if(!d)fail(404,'Office not found.');return d;}
export async function createDepartment(b){return Department.create(pick(b,deptKeys));}
export async function updateDepartment(id,b){const d=await Department.findByIdAndUpdate(id,pick(b,deptKeys),{new:true,runValidators:true});if(!d)fail(404,'Office not found.');return d;}
export async function deleteDepartment(id){
 if(await Complaint.exists({department:id})||await Slot.exists({department:id})||await User.exists({department:id}))fail(409,'Office has linked records and cannot be deleted.');
 const d=await Department.findByIdAndDelete(id);if(!d)fail(404,'Office not found.');return {message:'Office deleted.'};
}
export async function complaints(u){return populateComplaint(Complaint.find(complaintScope(u)).sort({createdAt:-1}));}
export async function complaint(u,id){const c=await populateComplaint(Complaint.findOne({_id:id,...complaintScope(u)}));if(!c)fail(404,'Complaint not found.');return c;}
export async function createComplaint(u,b){
 await department(b.department);
 const c=await Complaint.create({...pick(b,['department','title','category','description']),student:u._id,logs:[{status:'submitted',message:'Complaint submitted successfully.'}]});
 return complaint(u,c.id);
}
export async function updateComplaint(u,id,b){
 const c=await Complaint.findOne({_id:id,...complaintScope(u)});if(!c)fail(404,'Complaint not found.');
 if(isStudent(u)){
   if(!['submitted','information'].includes(c.status))fail(409,'Only submitted complaints or requested information can be edited.');
   Object.assign(c,pick(b,['title','category','description']));
   if(c.status==='information'){c.status='review';c.logs.push({status:'review',message:'Student provided updated information.'});}
 }else{
   if(!['submitted','review','information','visit','resolved'].includes(b.status)||typeof b.message!=='string'||!b.message.trim())fail(400,'Select a valid status and enter a response.');
   c.status=b.status;c.logs.push({status:b.status,message:b.message.trim()});
 }
 await c.save();return complaint(u,id);
}
export async function deleteComplaint(u,id){
 const c=await Complaint.findOne({_id:id,...complaintScope(u)});
 if(!c)fail(404,'Complaint not found.');
 if(c.status!=='submitted'||await Slot.exists({complaint:id}))fail(409,'Only new complaints without appointments can be deleted.');
 await c.deleteOne();return {message:'Complaint deleted.'};
}
export function validTimes(start,end,now=Date.now()){
 const a=new Date(start),b=new Date(end);
 if(!Number.isFinite(+a)||!Number.isFinite(+b)||+a<=now||+b<=+a||+b-+a>4*60*60*1000)fail(400,'Choose a future start and a later end (maximum 4 hours).');
 return {start:a,end:b};
}
async function checkOverlap(dept,start,end,except){
 const query={department:dept,start:{$lt:end},end:{$gt:start},...(except?{_id:{$ne:except}}:{})};
 if(await Slot.exists(query))fail(409,'This time overlaps another slot.');
}
export async function slots(u){
 const query=isStudent(u)?{$or:[{status:'open',start:{$gte:new Date()}},{bookedBy:u._id}]}:officeScope(u);
 // Open slots omit private student fields because no booking exists; students see only their own bookings.
 return populateSlot(Slot.find(query).sort('start'));
}
export async function slot(u,id){
 const query=isStudent(u)?{$or:[{status:'open'},{bookedBy:u._id}]}:officeScope(u);
 const s=await populateSlot(Slot.findOne({_id:id,...query}));if(!s)fail(404,'Appointment not found.');return s;
}
export async function createSlot(u,b){
 checkOffice(u,b.department);await department(b.department);
 const times=validTimes(b.start,b.end);await checkOverlap(b.department,times.start,times.end);
 const s=await Slot.create({department:b.department,...times});return slot(u,s.id);
}
export async function updateSlot(u,id,b){
 const old=await Slot.findOne({_id:id,...officeScope(u)});if(!old)fail(404,'Appointment not found.');
 if(b.status==='attended'){
  const s=await Slot.findOneAndUpdate({_id:id,...officeScope(u),status:'booked'},{$set:{status:'attended'}},{new:true});
  if(!s)fail(409,'Only booked appointments can be attended.');return slot(u,id);
 }
 if(old.status!=='open')fail(409,'Only open slots can be changed.');
 const times=validTimes(b.start??old.start,b.end??old.end);await checkOverlap(old.department,times.start,times.end,id);
 const s=await Slot.findOneAndUpdate({_id:id,status:'open',...officeScope(u)},{$set:times},{new:true,runValidators:true});
 if(!s)fail(409,'Slot already booked.');return slot(u,id);
}
export async function deleteSlot(u,id){
 const s=await Slot.findOneAndDelete({_id:id,status:'open',...officeScope(u)});if(!s)fail(409,'Only an available slot in your office can be deleted.');
 return {message:'Slot deleted.'};
}
export async function bookSlot(u,id,b){
 const open=await Slot.findOne({_id:id,status:'open',start:{$gt:new Date()}});if(!open)fail(409,'This slot is no longer available.');
 const d=await department(open.department);
 if(b.complaint){
  const c=await Complaint.findOne({_id:b.complaint,student:u._id,department:open.department,status:'visit'});
  if(!c)fail(400,'Choose a matching complaint that requires a visit.');
 }else if(!d.directBooking)fail(403,'This office requires a complaint review before booking.');
 if(typeof b.purpose!=='string'||!b.purpose.trim()||b.purpose.length>300)fail(400,'Enter a visit purpose.');
 // Compare-and-swap: only one student can change an open slot to booked.
 const booked=await Slot.findOneAndUpdate({_id:id,status:'open',start:{$gt:new Date()}},{$set:{status:'booked',bookedBy:u._id,purpose:b.purpose.trim(),...(b.complaint?{complaint:b.complaint}:{})}},{new:true,runValidators:true});
 if(!booked)fail(409,'Another student booked this slot. Please choose another.');return slot(u,id);
}
export async function cancelSlot(u,id){
 const scope=isStudent(u)?{bookedBy:u._id}:officeScope(u);
 const s=await Slot.findOneAndUpdate({_id:id,status:'booked',start:{$gt:new Date()},...scope},{$set:{status:'open'},$unset:{bookedBy:1,complaint:1,purpose:1}},{new:true});
 if(!s)fail(409,'Only future booked appointments can be cancelled.');return {message:'Appointment cancelled; slot reopened.'};
}
