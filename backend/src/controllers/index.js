import * as auth from '../services/authService.js';
import * as desk from '../services/deskService.js';
const send=(fn,...args)=>async(req,res)=>res.json(await fn(...args.map(a=>a(req))));
const u=r=>r.user,id=r=>r.params.id,b=r=>r.body;
const create=(fn,...args)=>async(req,res)=>res.status(201).json(await fn(...args.map(a=>a(req))));
export const authController={register:create(auth.register,b),login:send(auth.login,b),me:send(auth.profile,u),verify:send(auth.verify,b),resend:send(auth.resend,b),requestStaff:create(auth.requestStaff,b),listStaff:send(auth.listStaff),reviewStaff:send(auth.reviewStaff,u,id,b)};
export const departmentController={list:send(desk.departments),detail:send(desk.department,id),create:create(desk.createDepartment,b),update:send(desk.updateDepartment,id,b),remove:send(desk.deleteDepartment,id)};
export const complaintController={list:send(desk.complaints,u),detail:send(desk.complaint,u,id),create:create(desk.createComplaint,u,b),update:send(desk.updateComplaint,u,id,b),remove:send(desk.deleteComplaint,u,id)};
export const slotController={list:send(desk.slots,u),detail:send(desk.slot,u,id),create:create(desk.createSlot,u,b),update:send(desk.updateSlot,u,id,b),remove:send(desk.deleteSlot,u,id),book:send(desk.bookSlot,u,id,b),cancel:send(desk.cancelSlot,u,id)};
