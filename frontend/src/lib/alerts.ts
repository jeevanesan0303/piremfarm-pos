import Swal from 'sweetalert2';
import 'sweetalert2/dist/sweetalert2.min.css';
const color='#be2026';
export async function confirmAction(message:string,title='Confirm action'){
 const result=await Swal.fire({title,text:message,icon:'warning',showCancelButton:true,confirmButtonText:'Confirm',cancelButtonText:'Cancel',confirmButtonColor:color,cancelButtonColor:'#727272',reverseButtons:true,focusCancel:true});
 return result.isConfirmed;
}
export function alertError(message:string){return Swal.fire({title:'Unable to continue',text:message,icon:'error',confirmButtonColor:color});}
const toast=Swal.mixin({toast:true,position:'top-end',showConfirmButton:false,timer:2700,timerProgressBar:true});
export function mutationAlert(action:string,pending=false){
 const deleteLike=/^(delete|remove|cancel|permanentlyDelete|deactivate)/i.test(action);
 const editLike=/^(update|edit|correct|set|restore)/i.test(action);
 return toast.fire({icon:pending?'warning':'success',title:pending?'Bill saved on this device':deleteLike?'Record removed / corrected':editLike?'Changes saved':'Saved successfully',text:pending?'Waiting for cloud sync. Keep this browser data.':undefined});
}
export function mutationError(error:unknown){return toast.fire({icon:'error',title:'Save failed',text:error instanceof Error?error.message:'Please try again.'});}
