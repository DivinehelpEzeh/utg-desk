import {fail} from '../middleware/auth.js';
export function assertMailConfigured(){
 if(!process.env.BREVO_API_KEY||!process.env.BREVO_SENDER_EMAIL)fail(503,'Student email verification is not configured yet. Please try again later.');
}
export async function sendVerificationCode(email,code){
 assertMailConfigured();
 const payload={
  sender:{name:'UTG Desk',email:process.env.BREVO_SENDER_EMAIL},
  to:[{email}],
  subject:'Your UTG Desk verification code',
  textContent:`Your UTG Desk verification code is ${code}. It expires in 10 minutes. Do not share this code. If you did not request it, ignore this message. UTG Desk is an academic prototype, not an official university service.`,
  htmlContent:`<div style="font-family:Arial,sans-serif;max-width:480px;margin:24px auto;border:1px solid #dae5df;border-radius:16px;overflow:hidden"><div style="background:#153b36;color:#fff;padding:26px"><strong style="font-size:22px">UTG Desk</strong><p style="margin-bottom:0">Student email verification</p></div><div style="padding:28px;color:#182c29"><h2>Confirm your email address</h2><p>Enter this code on the UTG Desk registration screen:</p><div style="background:#e7f3ed;padding:20px;border-radius:10px;text-align:center;font-size:34px;font-weight:bold;letter-spacing:7px;color:#176b56">${code}</div><p>This code expires in 10 minutes. Do not share it with anyone.</p><p>If you did not request this code, you can ignore this email.</p><p style="font-size:12px;color:#657771">Academic prototype - not an official university service.</p></div></div>`
 };
 let response;
 try{response=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':process.env.BREVO_API_KEY,'Content-Type':'application/json',accept:'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)});}
 catch{fail(503,'The verification email could not be sent. Please try again later.');}
 if(!response.ok){console.warn('Brevo verification delivery rejected, HTTP',response.status);fail(503,'The verification email could not be sent. Please try again later.');}
}
