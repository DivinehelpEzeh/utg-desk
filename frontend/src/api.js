const BASE=import.meta.env.VITE_API_URL||(import.meta.env.PROD?'https://utg-desk-api.onrender.com/api':'/api');
const demoKey='utgdesk-demo-v1';
const dat=(days,h=10)=>{const d=new Date();d.setUTCDate(d.getUTCDate()+days);d.setUTCHours(h,0,0,0);return d.toISOString()};
const offices=[{_id:'d1',name:'Examinations Office',description:'Missing results, grade corrections and exam-related enquiries.',location:'Faraba Campus · Academic block',categories:['Missing grade','Result correction'],directBooking:true},{_id:'d2',name:'Finance Department',description:'Student fees, receipts and payment confirmations.',location:'Faraba Campus · Administration',categories:['Payment confirmation','Fee discrepancy'],directBooking:true},{_id:'d3',name:'Registry',description:'Registration, student records and transcripts.',location:'Faraba Campus · Administration',categories:['Registration','Student records'],directBooking:true},{_id:'d4',name:'ICT Helpdesk',description:'Student portal, university email and technical support.',location:'Faraba Campus · ICT office',categories:['Portal access','Email issue'],directBooking:true}];
const student={id:'s1',_id:'s1',name:'Awa Jallow',email:'student@example.test',studentId:'DEMO-001',role:'student'};
export const demoUsers={student,officer:{id:'o1',name:'Exam Officer',email:'officer@example.test',department:'d1',role:'officer'},admin:{id:'a1',name:'Desk Administrator',email:'admin@example.test',role:'admin'}};
const seed=()=>({departments:offices,complaints:[{_id:'c1',student,department:offices[0],title:'Missing examination result',category:'Missing grade',description:'My final examination result is missing on the student portal.',status:'visit',createdAt:dat(-2),logs:[{status:'submitted',message:'Complaint submitted successfully.',at:dat(-2)},{status:'visit',message:'Please book an appointment and bring your student ID and course registration slip.',at:dat(-1)}]},{_id:'c2',student,department:offices[3],title:'Unable to access student portal',category:'Portal access',description:'I cannot sign in to the student portal with my current credentials.',status:'review',createdAt:dat(-3),logs:[{status:'submitted',message:'Complaint submitted.',at:dat(-3)},{status:'review',message:'The ICT team is reviewing your request.',at:dat(-2)}]},{_id:'c3',student,department:offices[1],title:'Tuition fee confirmation',category:'Payment confirmation',description:'Please confirm that my tuition payment has been received.',status:'resolved',createdAt:dat(-6),logs:[{status:'resolved',message:'Your payment has been verified.',at:dat(-4)}]}],slots:offices.flatMap(d=>[1,2,3,4,5,6].flatMap(day=>[9,10,11,12].map(h=>({_id:d._id+'-'+day+'-'+h,department:d,start:dat(day,h),end:new Date(+new Date(dat(day,h))+30*60000).toISOString(),status:'open'}))))});
function store(){try{return JSON.parse(localStorage.getItem(demoKey))||seed()}catch{return seed()}}
function save(db){localStorage.setItem(demoKey,JSON.stringify(db))}
const uid=()=>crypto.randomUUID();
const err=m=>{throw new Error(m)};
const roleDept=(x,u)=>u.role!=='officer'||x.department._id===u.department;
async function demo(path,method,body,u){
 const db=store();db.staff??=[{_id:'demo-staff-1',name:'Demo Lecturer',email:'lecturer@example.test',jobTitle:'Lecturer',requestedOffice:'Examinations Office',staffStatus:'pending',createdAt:dat(-1)}];const [resource,id,action]=path.replace(/^\//,'').split('/'),list=db[resource],item=list?.find(x=>x._id===id);
 if(path==='/auth/me')return u;
 if(resource==='staff'){if(u.role!=='admin')err('Permission denied.');if(method==='GET')return db.staff;if(method==='PATCH'){if(!item)err('Staff not found.');item.staffStatus=body.status;item.department=body.status==='approved'?db.departments.find(x=>x._id===body.department):null;save(db);return item;}}
 const dep=d=>db.departments.find(x=>x._id===d);
 const getList=()=>resource==='complaints'?list.filter(x=>u.role==='student'?x.student.id===u.id:roleDept(x,u)):resource==='slots'?list.filter(x=>u.role==='student'?(x.status==='open'&&new Date(x.start)>new Date())||x.bookedBy?.id===u.id:roleDept(x,u)):list;
 if(method==='GET'){if(!id)return getList();return getList().find(x=>x._id===id)||err('Record not found.')}
 if(resource==='departments'){
   if(method==='POST')list.push({_id:uid(),...body});
   if(method==='PATCH')Object.assign(item,body);
   if(method==='DELETE'){if(db.complaints.some(x=>x.department._id===id)||db.slots.some(x=>x.department._id===id))err('Office has linked records.');db.departments=list.filter(x=>x._id!==id)}
 }
 if(resource==='complaints'){
   if(method==='POST')list.unshift({_id:uid(),student:u,department:dep(body.department),...body,department:dep(body.department),status:'submitted',createdAt:new Date().toISOString(),logs:[{status:'submitted',message:'Complaint submitted successfully.',at:new Date().toISOString()}]});
   if(method==='PATCH'){if(u.role==='student'){Object.assign(item,body);if(item.status==='information'){item.status='review';item.logs.push({status:'review',message:'Student provided updated information.',at:new Date().toISOString()})}}else{item.status=body.status;item.logs.push({...body,at:new Date().toISOString()})}}
   if(method==='DELETE')db.complaints=list.filter(x=>x._id!==id);
 }
 if(resource==='slots'){
  if(action==='book'){if(item.status!=='open')err('This slot is no longer available.');Object.assign(item,{status:'booked',bookedBy:u,purpose:body.purpose,complaint:db.complaints.find(x=>x._id===body.complaint)});}
  else if(action==='cancel'){Object.assign(item,{status:'open'});delete item.bookedBy;delete item.purpose;delete item.complaint;}
  else if(method==='POST'||(method==='PATCH'&&body.status!=='attended')){
   const start=new Date(body.start),end=new Date(body.end),dept=body.department||item.department._id;
   if(!(start>new Date()&&end>start&&end-start<=14400000))err('Choose a valid future slot.');
   if(list.some(x=>x._id!==id&&x.department._id===dept&&new Date(x.start)<end&&new Date(x.end)>start))err('This time overlaps another slot.');
   if(method==='POST')list.push({_id:uid(),department:dep(dept),start:start.toISOString(),end:end.toISOString(),status:'open'});else Object.assign(item,{start:start.toISOString(),end:end.toISOString()});
  }else if(method==='PATCH')item.status='attended';
  else if(method==='DELETE')db.slots=list.filter(x=>x._id!==id);
 }
 save(db);return item||{message:'Saved'};
}
export async function request(path,{method='GET',body,session}={}){
 if(session?.demo)return demo(path,method,body,session.user);
 const response=await fetch(BASE+path,{method,headers:{'Content-Type':'application/json',...(session?.token?{Authorization:'Bearer '+session.token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 let data;try{data=await response.json()}catch{throw new Error('The API is not available. Check the connection.')}
 if(!response.ok)throw new Error(data.message||'Request failed.');
 return data;
}
