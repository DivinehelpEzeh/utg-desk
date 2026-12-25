const studentPattern=/^([a-z]{2})([0-9]{8})@utg\.edu\.gm$/i;
export const normalizeEmail=value=>typeof value==='string'?value.trim().toLowerCase():'';
export const validEmail=value=>typeof value==='string'&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export const matchesStudentEmail=(email,studentId)=>{
 const match=studentPattern.exec(normalizeEmail(email));
 return !!match&&typeof studentId==='string'&&match[2]===studentId.trim();
};
const demoRoles={'student@example.test':'student','officer@example.test':'officer','admin@example.test':'admin'};
export const isDemoAccount=user=>process.env.ALLOW_DEMO_LOGINS==='true'&&demoRoles[user?.email]===user?.role;
export function accessAllowed(user){
 if(!user)return false;
 if(isDemoAccount(user))return true;
 if(user.role==='admin')return true; // administrators are provisioned out of band, never through public registration
 if(user.role==='officer')return user.staffStatus==='approved'&&!!user.department;
 return user.role==='student'&&matchesStudentEmail(user.email,user.studentId)&&!!user.emailVerifiedAt;
}
