import mongoose from "mongoose";

const userSchema =
new mongoose.Schema({

   firebaseUid:{
      type:String,
      required:true,
      unique:true
   },

   name:String,

   email:{
      type:String,
      required:true,
      unique:true
   },


   interviewCoin:{
      type:Number,
      default:150
   },

   totalCreditsUsed:{
      type:Number,
      default:0
   },

   accountStatus:{
      type:String,
      enum:["active","suspended"],
      default:"active"
   },

   suspensionReason:String,

   suspendedAt:Date,

   suspendedBy:String,

   lastLoginAt:Date

},{
   timestamps:true
});

 const User =
mongoose.model(
   "User",
   userSchema
);

export default User;