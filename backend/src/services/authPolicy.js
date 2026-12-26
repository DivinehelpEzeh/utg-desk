export const normalizeEmail=value=>typeof value==='string'?value.trim().toLowerCase():'';
export const validEmail=value=>typeof value==='string'&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export const validStudentId=value=>typeof value==='string'&&/^[0-9]{8}$/.test(value.trim());
export const validName=value=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=100;
const demoRoles={'student@example.test':'student','officer@example.test':'officer','admin@example.test':'admin'};
export const isReservedDemoEmail=email=>Object.hasOwn(demoRoles,email);
export const isDemoAccount=user=>process.env.ALLOW_DEMO_LOGINS==='true'&&!!user&&Object.hasOwn(demoRoles,user.email)&&demoRoles[user.email]===user.role;
export function accessAllowed(user){
 if(!user)return false;
 if(isDemoAccount(user))return true;
 if(user.role==='admin')return true; // administrators are provisioned out of band, never through public registration
 if(user.role==='officer')return user.staffStatus==='approved'&&!!user.department;
 return user.role==='student'&&validEmail(user.email)&&validName(user.name)&&validStudentId(user.studentId);
}
