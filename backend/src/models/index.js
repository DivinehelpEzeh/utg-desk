import mongoose from 'mongoose';
const {Schema,model}=mongoose;
const objectId=Schema.Types.ObjectId;
const opts={timestamps:true};
const userSchema=new Schema({
 name:{type:String,required:true,trim:true,maxlength:100},email:{type:String,required:true,lowercase:true,trim:true,unique:true,match:/^[^\s@]+@[^\s@]+\.[^\s@]+$/},
 passwordHash:{type:String,required:true,select:false},studentId:{type:String,trim:true,maxlength:30},
 role:{type:String,enum:['student','officer','admin'],default:'student'},department:{type:objectId,ref:'Department'},
 emailVerifiedAt:{type:Date},staffStatus:{type:String,enum:['pending','approved','rejected']},requestedOffice:{type:String,trim:true,maxlength:120},jobTitle:{type:String,trim:true,maxlength:100},approvedAt:{type:Date},approvedBy:{type:objectId,ref:'User'}
},opts);
userSchema.index({studentId:1},{unique:true,partialFilterExpression:{role:'student',emailVerifiedAt:{$type:'date'},studentId:{$type:'string'}}});
export const User=model('User',userSchema);
const verificationSchema=new Schema({
 email:{type:String,required:true,unique:true},challengeId:{type:String,required:true,unique:true},
 name:{type:String,required:true,maxlength:100},studentId:String,passwordHash:{type:String,required:true,select:false},
 existingUser:{type:objectId,ref:'User'},digest:{type:String,required:true,select:false},
 attempts:{type:Number,default:0},sendCount:{type:Number,default:0},codeExpiresAt:{type:Date,required:true},nextSendAt:{type:Date,required:true},
 cleanupAt:{type:Date,required:true},consumedAt:{type:Date}
},opts);
verificationSchema.index({cleanupAt:1},{expireAfterSeconds:0});
export const EmailVerification=model('EmailVerification',verificationSchema);
export const Department=model('Department',new Schema({
 name:{type:String,required:true,unique:true,trim:true,maxlength:100},description:{type:String,required:true,trim:true,maxlength:500},
 location:{type:String,required:true,trim:true,maxlength:100},categories:{type:[String],default:[]},directBooking:{type:Boolean,default:true}
},opts));
const logSchema=new Schema({status:{type:String,required:true},message:{type:String,required:true,maxlength:1000},at:{type:Date,default:Date.now}},{_id:false});
export const Complaint=model('Complaint',new Schema({
 student:{type:objectId,ref:'User',required:true,index:true},department:{type:objectId,ref:'Department',required:true,index:true},
 title:{type:String,required:true,trim:true,maxlength:120},category:{type:String,required:true,trim:true,maxlength:100},
 description:{type:String,required:true,trim:true,minlength:10,maxlength:2000},
 status:{type:String,enum:['submitted','review','information','visit','resolved'],default:'submitted',index:true},
 logs:{type:[logSchema],default:[]}
},opts));
const slotSchema=new Schema({
 department:{type:objectId,ref:'Department',required:true,index:true},start:{type:Date,required:true},end:{type:Date,required:true},
 status:{type:String,enum:['open','booked','attended'],default:'open'},
 bookedBy:{type:objectId,ref:'User'},complaint:{type:objectId,ref:'Complaint'},purpose:{type:String,trim:true,maxlength:300}
},opts);
slotSchema.index({department:1,start:1},{unique:true});
export const Slot=model('Slot',slotSchema);
