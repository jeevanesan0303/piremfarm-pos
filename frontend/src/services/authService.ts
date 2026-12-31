import {api} from '../lib/cloudApi';
export const authService={
 async changePassword(input:{currentPassword:string;newPassword:string}){await api('/auth/password','POST',input);},
 async changeEmail(email:string){await api('/auth/email','POST',{email:email.trim().toLowerCase()});},
};
