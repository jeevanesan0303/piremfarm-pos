import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './StaffForm.css';
import {
  UserCheck,
  Plus,
  X,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  UserX,
  UserRoundCheck,
  ChevronLeft,
  ChevronRight,
  UserRound,
  ShieldCheck,
  LockKeyhole,
  Check,
  AlertCircle,
  LoaderCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  CreateEmployeeInput,
  Employee,
  EmployeeUserType,
  UpdateEmployeeInput,
  UserRole,
} from '../../types';
import { ImageUploader } from '../common/ImageUploader';
import Swal from 'sweetalert2';


const roleLabels: Record<string, string> = {
  Admin: 'Admin',
  Manager: 'Manager',
  Cashier: 'Cashier',
  'Stock Keeper': 'Stock Keeper',
  'Delivery Staff': 'Delivery Staff',
  Worker: 'Worker',
};

const permissionChoices: [string,string][] = [
  ['pos','Billing'],['orders','Sales history'],['receipts','Print receipts'],['discounts','Discounts'],
  ['customers','Retail customers'],['shops','Registered shops'],['wholesaleOrders','Egg supply & delivery'],['shopPayments','Shop payments'],
  ['inventory','Stock management'],['products','Products & prices'],['categories','Categories'],['wastage','Stock wastage'],
  ['suppliers','Suppliers'],['purchases','Purchases'],['supplierPayments','Supplier payments'],['expenses','Expenses'],['reports','Sales reports'],
];
const roleDefaults: Record<UserRole,string[]> = {
  Admin:permissionChoices.map(([key])=>key),
  Manager:['pos','orders','receipts','customers','shops','wholesaleOrders','shopPayments','inventory','products','reports'],
  Cashier:['pos','orders','receipts','customers'],
  'Stock Keeper':['inventory','products','categories','wastage','purchases'],
  'Delivery Staff':['shops','wholesaleOrders','shopPayments','receipts'],
  Worker:['inventory'],
};
function StaffField({id,label,required=false,error,hint,children}:{id:string;label:string;required?:boolean;error?:string;hint?:string;children:React.ReactNode}){
  return <div className={'prem-staff-field '+(error?'has-error':'')}>
    <label htmlFor={id}>{label}{required&&<span className="prem-staff-required"> *</span>}</label>
    {children}
    {error?<span id={id+'-error'} className="prem-staff-field-error">{error}</span>:hint?<small>{hint}</small>:null}
  </div>;
}

const StaffAvatar: React.FC<{ name: string; photo?: string }> = ({ name, photo }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photo]);
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase();
  return photo && !failed ? (
    <img src={photo} alt={name} onError={() => setFailed(true)} className="w-9 h-9 rounded-full object-cover ring-2 ring-amber-300" />
  ) : (
    <span className="w-9 h-9 rounded-full bg-[#F3E6D0] text-[#900910] flex items-center justify-center font-bold ring-2 ring-amber-200" aria-label={name}>
      {initials || '?'}
    </span>
  );
};

export const EmployeesView: React.FC = () => {
  const {
  employees,
  employeesLoading,
  addEmployee,
  updateEmployee,
  setEmployeeStatus,
  deleteEmployee,
  currentUser,
} = useApp();

const [userType, setUserType] =
  useState<EmployeeUserType>('Normal');

const [password, setPassword] =
  useState('');
const [showPassword, setShowPassword] = useState(false);
const [nameError,setNameError]=useState('');
const [emailError,setEmailError]=useState('');
const [passwordError,setPasswordError]=useState('');
const modalRef=useRef<HTMLDivElement>(null);

const [dateOfBirth, setDateOfBirth] =
  useState('');

const [isSaving, setIsSaving] =
  useState(false);
const savingRef=useRef(false);
savingRef.current=isSaving;

const [formError, setFormError] =
  useState('');

const [successMessage, setSuccessMessage] =
  useState('');

const [currentPage, setCurrentPage] =
  useState(1);

const PAGE_SIZE = 10;


  const [isModalOpen, setIsModalOpen] = useState(false);
  // const [editingId, setEditingId] = useState<string | null>(null);

  const [editingId, setEditingId] =
  useState<string | null>(null);

const [originalEmail, setOriginalEmail] =
  useState('');

const [
  status,
  setStatus,
] = useState<
  'Active' | 'Inactive'
>('Active');

const [
  statusUpdatingId,
  setStatusUpdatingId,
] = useState<string | null>(null);

  const [name, setName] = useState('');
  // const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [dateOfBirthError, setDateOfBirthError] = useState('');
  const [role, setRole] = useState<UserRole>('Cashier');
  // const [pin, setPin] = useState('1234');
  const [photo, setPhoto] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [workingType, setWorkingType] = useState<'Full-time' | 'Part-time'>('Full-time');
  const [permissions, setPermissions] = useState<string[]>([]);

  const getLocalToday = (): string => {
    const today = new Date();

    return [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-');
  };

  const minimumBirthDate = '1900-01-01';
  const maximumBirthDate = getLocalToday();

  const normalizeSriLankanPhone = (
    value: string,
  ): string => {
    const digits = value.replace(/\D/g, '');

    if (/^94\d{9}$/.test(digits)) {
      return `0${digits.slice(2)}`;
    }

    return digits;
  };

  const validatePhone = (
    value: string,
  ): string => {
    if (!value) {
      return 'Phone number is required.';
    }

    if (!/^0\d{9}$/.test(value)) {
      return 'Enter a valid Sri Lankan 10-digit number starting with 0, e.g. 0771234567.';
    }

    return '';
  };

  const validateDateOfBirth = (
    value: string,
  ): string => {
    if (!value) {
      return 'Date of birth is required.';
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return 'Enter a valid date of birth.';
    }

    if (value < minimumBirthDate) {
      return 'Date of birth cannot be before 01 Jan 1900.';
    }

    if (value > maximumBirthDate) {
      return 'Date of birth cannot be in the future.';
    }

    const parsed = new Date(`${value}T12:00:00`);

    if (Number.isNaN(parsed.getTime()) || parsed.getFullYear()!==Number(value.slice(0,4)) || parsed.getMonth()+1!==Number(value.slice(5,7)) || parsed.getDate()!==Number(value.slice(8,10))) {
      return 'Enter a valid date of birth.';
    }

    return '';
  };

  const handleOpenAdd = () => {
  setEditingId(null);
  setOriginalEmail('');
  setStatus('Active');
  setUserType('Normal');
  setName('');
  setEmail('');
  setPassword('');
  setShowPassword(false);
  setPhone('');
  setPhoneError('');
  setDateOfBirthError('');
  setNameError('');setEmailError('');setPasswordError('');
  setRole('Worker');
  setPhoto('');
  setGender('Male');
  setWorkingType('Full-time');
  setDateOfBirth('');
  setPermissions([]);
  setFormError('');
  setSuccessMessage('');
  setIsModalOpen(true);
};

  const handleOpenEdit = (
  employee: Employee,
) => {
  setEditingId(employee.id);
  setUserType(employee.userType);
  setName(employee.name);
  setEmail(employee.email);
  setOriginalEmail(employee.email);
  setPassword('');
  setShowPassword(false);
  setPhone(
    normalizeSriLankanPhone(
      employee.phone || '',
    ),
  );
  setPhoneError('');
  setDateOfBirthError('');
  setNameError('');setEmailError('');setPasswordError('');
  setRole(employee.role);
  setPhoto(employee.photo || '');
  setGender(
    employee.gender ?? 'Male',
  );
  setWorkingType(
    employee.workingType ??
      'Full-time',
  );
  const existingDob =
    employee.dateOfBirth ?? '';

  setDateOfBirth(
    existingDob &&
    existingDob >= minimumBirthDate &&
    existingDob <= maximumBirthDate
      ? existingDob
      : '',
  );
  setPermissions(
    employee.permissions ?? [],
  );
  setStatus(employee.status);
  setFormError('');
  setSuccessMessage('');
  setIsModalOpen(true);
};

  const builtInAdmin=editingId==='emp-admin';
  const closeModal=()=>{
    if(isSaving)return;
    setIsModalOpen(false);
    setFormError('');
    setSuccessMessage('');
    setPhoneError('');setDateOfBirthError('');setNameError('');setEmailError('');setPasswordError('');
  };
  useEffect(()=>{
    if(!isModalOpen)return;
    const previous=document.activeElement as HTMLElement|null;
    const timer=window.setTimeout(()=>modalRef.current?.focus(),30);
    const keydown=(event:KeyboardEvent)=>{
      if(event.key==='Escape'&&!savingRef.current){event.preventDefault();closeModal();}
      if(event.key==='Tab'){
        const items=Array.from(modalRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),summary,[tabindex="0"]')||[]).filter(el=>el.getClientRects().length>0);
        if(!items.length)return;
        if(event.shiftKey&&(document.activeElement===items[0]||document.activeElement===modalRef.current)){event.preventDefault();items[items.length-1].focus();}
        else if(!event.shiftKey&&document.activeElement===items[items.length-1]){event.preventDefault();items[0].focus();}
      }
    };
    window.addEventListener('keydown',keydown);
    return()=>{window.clearTimeout(timer);window.removeEventListener('keydown',keydown);previous?.focus();};
  },[isModalOpen]);

  const chooseType=(next:EmployeeUserType)=>{
    if(editingId||isSaving||next===userType)return;
    setUserType(next);setFormError('');setEmailError('');setPasswordError('');
    if(next==='Normal'){setRole('Worker');setEmail('');setPassword('');setShowPassword(false);setPermissions([]);}
    else{setRole('Cashier');setPermissions([...roleDefaults.Cashier]);}
  };
  const changeRole=(next:UserRole)=>{
    setRole(next);
    if(userType==='POS Access')setPermissions([...roleDefaults[next]]);
    setFormError('');
  };

  const handleSave=async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    if(isSaving)return;
    setFormError('');setSuccessMessage('');
    const normalizedPhone=normalizeSriLankanPhone(phone);
    const normalizedEmail=email.trim().toLowerCase();
    const nError=!name.trim()?'Full name is required.':'';
    const pError=validatePhone(normalizedPhone);
    const dError=validateDateOfBirth(dateOfBirth);
    const isLogin=userType==='POS Access'&&!builtInAdmin;
    const changedEmail=editingId!==null&&normalizedEmail!==originalEmail.trim().toLowerCase();
    const eError=isLogin&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)?'Enter a valid login email address.':'';
    const pwError=isLogin&&((!editingId||changedEmail||!!password)&&password.length<8)?(changedEmail?'Enter a new password when changing the email (at least 8 characters).':'Password must contain at least 8 characters.'):'';
    setNameError(nError);setPhoneError(pError);setDateOfBirthError(dError);setEmailError(eError);setPasswordError(pwError);setPhone(normalizedPhone);
    if(nError||pError||dError||eError||pwError){
      setFormError('Please correct the highlighted fields.');
      requestAnimationFrame(()=>modalRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if(isLogin&&role!=='Admin'&&role!=='Manager'&&!permissions.some(key=>permissionChoices.some(([choice])=>choice===key)&&!['receipts','discounts'].includes(key))){
      setFormError('Select at least one accessible POS module for this staff member.');
      return;
    }
    setIsSaving(true);
    try{
      const common={name:name.trim(),phone:normalizedPhone,role:builtInAdmin?'Admin' as const:role,photo,dateOfBirth,gender,workingType,permissions:userType==='POS Access'?permissions:[]};
      if(editingId){
        const updateData:UpdateEmployeeInput={...common,salary:employees.find(e=>e.id===editingId)?.salary??0,status:builtInAdmin?'Active':status};
        if(isLogin){updateData.email=normalizedEmail;if(password)updateData.newPassword=password;}
        await updateEmployee(editingId,updateData);
      }else{
        const createData:CreateEmployeeInput={...common,userType,salary:0};
        if(isLogin){createData.email=normalizedEmail;createData.password=password;}
        await addEmployee(createData);
      }
      setIsModalOpen(false);
      setSuccessMessage('');
      await Swal.fire({icon:'success',title:editingId?'Staff updated!':'Staff created!',text:`${name.trim()} was saved successfully.`,timer:1350,showConfirmButton:false});
    }catch(error){
      setFormError(error instanceof Error?error.message:'Unable to save the staff member.');
      requestAnimationFrame(()=>modalRef.current?.querySelector<HTMLElement>('.prem-staff-alert')?.scrollIntoView({block:'nearest'}));
    }finally{setIsSaving(false);}
  };

const handleDeleteEmployee = async (employee: Employee) => {
  const result = await Swal.fire({
    title: 'Permanently delete staff member?',
    text: employee.name + ' will be removed from the employee list. This cannot be undone.',
    icon: 'warning', showCancelButton: true, confirmButtonText: 'Delete', cancelButtonText: 'Cancel',
    confirmButtonColor: '#dc2626', reverseButtons: true, focusCancel: true,
  });
  if (!result.isConfirmed) return;
  try {
    setStatusUpdatingId(employee.id);
    await deleteEmployee(employee.id);
    await Swal.fire({ icon: 'success', title: 'Staff member deleted', timer: 1500, showConfirmButton: false });
  } catch (error) {
    await Swal.fire({ icon: 'error', title: 'Unable to delete employee', text: error instanceof Error ? error.message : 'Delete failed.' });
  } finally { setStatusUpdatingId(null); }
};

const handleStatusChange = async (
  employee: Employee,
) => {
  const nextStatus =
    employee.status === 'Active'
      ? 'Inactive'
      : 'Active';

  const confirmation = await Swal.fire({
    icon: 'warning',
    title:
      nextStatus === 'Inactive'
        ? 'Deactivate staff account?'
        : 'Reactivate staff account?',
    text:
      nextStatus === 'Inactive'
        ? `${employee.name} will no longer be able to use the account.`
        : `${employee.name}'s account will become active again.`,
    showCancelButton: true,
    confirmButtonText:
      nextStatus === 'Inactive'
        ? 'Yes, deactivate'
        : 'Yes, reactivate',
    cancelButtonText: 'Cancel',
    reverseButtons: true,
    focusCancel: true,
    confirmButtonColor:
      nextStatus === 'Inactive'
        ? '#dc2626'
        : '#16a34a',
    cancelButtonColor: '#6b7280',
  });

  if (!confirmation.isConfirmed) return;

  try {
    setStatusUpdatingId(employee.id);

    await setEmployeeStatus(
      employee.id,
      nextStatus,
    );

    await Swal.fire({
      icon: 'success',
      title:
        nextStatus === 'Inactive'
          ? 'Account deactivated'
          : 'Account reactivated',
      text: `${employee.name} was updated successfully.`,
      timer: 1600,
      showConfirmButton: false,
    });
  } catch (error) {
    await Swal.fire({
      icon: 'error',
      title: 'Unable to update staff status',
      text:
        error instanceof Error
          ? error.message
          : 'Unable to update staff status.',
      confirmButtonColor: '#900910',
    });
  } finally {
    setStatusUpdatingId(null);
  }
};

  const paginatedEmployees = useMemo(() => {
    const start =
      (currentPage - 1) * PAGE_SIZE;

    return employees.slice(
      start,
      start + PAGE_SIZE,
    );
  }, [employees, currentPage]);

  const totalPages = Math.max(
    1,
    Math.ceil(employees.length / PAGE_SIZE),
  );

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const startRow =
    employees.length === 0
      ? 0
      : (currentPage - 1) * PAGE_SIZE + 1;

  const endRow = Math.min(
    currentPage * PAGE_SIZE,
    employees.length,
  );

  return (
    <div className="p-6 space-y-6 bg-[#FAF7F2] min-h-screen">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-gray-900 font-serif flex items-center gap-2">
            <UserCheck className="w-6 h-6 text-[#900910]" /> Employee & Staff Management
          </h1>
          <p className="text-xs text-gray-500">Manage Pirem Farm staff, POS login accounts and access roles</p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2.5 bg-[#900910] hover:bg-[#72070D] text-white font-extrabold text-xs rounded-xl shadow-md hover:shadow-lg transition-all flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Staff Member
        </button>
      </div>

      <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-100 text-gray-400 font-bold uppercase text-[10px]">
                <th className="py-3 px-3">Photo</th>
                <th className="py-3 px-3">Staff Name</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Username</th>
                <th className="py-3 px-3">
  User Type
</th>
                <th className="py-3 px-3">Contact</th>
                <th className="py-3 px-3">Gender</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 font-medium">
              {employeesLoading && (
  <tr>
    <td
      colSpan={9}
      className="py-10 text-center text-gray-500"
    >
      Loading staff members...
    </td>
  </tr>
)}

{!employeesLoading &&
  employees.length === 0 && (
    <tr>
      <td
        colSpan={9}
        className="py-10 text-center text-gray-500"
      >
        No staff members have been added.
      </td>
    </tr>
  )}
              {!employeesLoading &&
  paginatedEmployees.map((emp) => (
                <tr key={emp.id} className="hover:bg-amber-50/30 transition-colors">
                  <td className="py-3 px-3">
                    <StaffAvatar name={emp.name} photo={emp.photo} />
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-gray-900">{emp.name}</div>
                    <div className="text-[10px] text-gray-400 font-semibold uppercase">{emp.workingType || 'Full-time'}</div>
                  </td>
                  <td className="py-3 px-3">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      emp.role === 'Admin' ? 'bg-purple-100 text-purple-800' : 'bg-amber-100 text-amber-900'
                    }`}>
                      {roleLabels[emp.role] || emp.role}
                    </span>
                  </td>
                 <td className="py-3 px-3 text-gray-700">
  {emp.userType === 'POS Access'
    ? emp.email
    : 'No POS access'}
</td>
                  <td className="py-3 px-3">
  <span
    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
      emp.userType === 'POS Access'
        ? 'bg-blue-100 text-blue-800'
        : 'bg-gray-100 text-gray-700'
    }`}
  >
    {emp.userType}
  </span>
</td>
                  <td className="py-3 px-3 text-gray-600">
                    <div>{emp.phone}</div>
                    <div className="text-[10px] text-gray-400">{emp.email}</div>
                  </td>
                  <td className="py-3 px-3 font-semibold text-gray-700">{emp.gender || '-'}</td>
                  <td className="py-3 px-3">
                   <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        emp.status === 'Active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {emp.status}
                    </span>
                  </td>
                 <td className="py-3 px-3 text-right">
  <div className="flex items-center justify-end gap-1">
    <button
      type="button"
      onClick={() =>
        handleOpenEdit(emp)
      }
      title="Edit staff member"
      className="p-1.5 text-gray-500 hover:text-[#900910] hover:bg-amber-50 rounded-lg"
    >
      <Edit2 className="w-4 h-4" />
    </button>

    <button
      type="button"
      onClick={() =>
        void handleStatusChange(emp)
      }
      disabled={
        statusUpdatingId === emp.id
      }
      title={
        emp.status === 'Active'
          ? 'Deactivate account'
          : 'Reactivate account'
      }
      className={`p-1.5 rounded-lg disabled:opacity-50 ${
        emp.status === 'Active'
          ? 'text-gray-500 hover:text-red-600 hover:bg-red-50'
          : 'text-gray-500 hover:text-emerald-600 hover:bg-emerald-50'
      }`}
    >
      {emp.status === 'Active' ? (
        <UserX className="w-4 h-4" />
      ) : (
        <UserRoundCheck className="w-4 h-4" />
      )}
    </button>
    <button type="button" onClick={() => void handleDeleteEmployee(emp)}
      disabled={emp.id === currentUser?.id || statusUpdatingId === emp.id ||
        (emp.role === 'Admin' && emp.status === 'Active' && !employees.some(e => e.id !== emp.id && e.role === 'Admin' && e.status === 'Active'))}
      title="Delete staff member" aria-label="Delete staff member"
      className="p-1.5 rounded-lg text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/40 disabled:opacity-40 disabled:cursor-not-allowed">
      <Trash2 className="w-4 h-4" />
    </button>
  </div>
</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!employeesLoading && employees.length > 0 && (
          <div className="mt-4 flex flex-col gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] font-semibold text-gray-500">
              Showing{' '}
              <span className="font-black text-gray-800">
                {startRow}-{endRow}
              </span>{' '}
              of{' '}
              <span className="font-black text-gray-800">
                {employees.length}
              </span>{' '}
              staff · 10 per page
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setCurrentPage((page) =>
                    Math.max(1, page - 1),
                  )
                }
                disabled={currentPage === 1}
                className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-[11px] font-bold text-gray-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>

              <span className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-black text-amber-800">
                Page {currentPage} / {totalPages}
              </span>

              <button
                type="button"
                onClick={() =>
                  setCurrentPage((page) =>
                    Math.min(
                      totalPages,
                      page + 1,
                    ),
                  )
                }
                disabled={
                  currentPage === totalPages
                }
                className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-[11px] font-bold text-gray-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {isModalOpen&&createPortal(
        <div className="prem-staff-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)closeModal()}}>
          <div ref={modalRef} className="prem-staff-modal" role="dialog" aria-modal="true" aria-labelledby="prem-staff-title" tabIndex={-1}>
            <header className="prem-staff-header">
              <div className="prem-staff-header-icon"><UserRound size={23}/></div>
              <div className="prem-staff-heading"><h2 id="prem-staff-title">{editingId?'Edit staff member':'Add staff member'}</h2><p>{editingId?'Update personal details and access.':'Enter the staff details and select account access.'}</p></div>
              <button className="prem-staff-close" type="button" aria-label="Close modal" onClick={closeModal} disabled={isSaving}><X size={20}/></button>
            </header>
            <form className="prem-staff-form" onSubmit={handleSave} noValidate>
              <div className="prem-staff-body">
                <fieldset className="prem-staff-fields" disabled={isSaving}>
                  <section className="prem-staff-section">
                    <h3>Account type</h3>
                    <div className="prem-staff-types" role="group" aria-label="Account type">
                      <button type="button" className={'prem-staff-type '+(userType==='Normal'?'selected':'')} aria-pressed={userType==='Normal'} onClick={()=>chooseType('Normal')} disabled={!!editingId}><UserRound size={21}/><span><strong>Normal staff</strong><small>No POS login</small></span>{userType==='Normal'&&<Check size={17} className="prem-staff-type-check"/>}</button>
                      <button type="button" className={'prem-staff-type '+(userType==='POS Access'?'selected':'')} aria-pressed={userType==='POS Access'} onClick={()=>chooseType('POS Access')} disabled={!!editingId}><ShieldCheck size={21}/><span><strong>POS access</strong><small>Email and password sign-in</small></span>{userType==='POS Access'&&<Check size={17} className="prem-staff-type-check"/>}</button>
                    </div>
                    {editingId&&<p className="prem-staff-muted">Account type cannot be changed after creation.</p>}
                  </section>
                  <section className="prem-staff-section">
                    <div className="prem-staff-section-heading"><h3>Personal information</h3><span>Fields marked * are required</span></div>
                    <div className="prem-staff-grid">
                      <StaffField id="staff-name" label="Full name" required error={nameError}><input id="staff-name" autoComplete="name" placeholder="e.g. Nimal Perera" value={name} required aria-invalid={!!nameError} aria-describedby={nameError?'staff-name-error':undefined} onChange={e=>{setName(e.target.value);if(nameError)setNameError(e.target.value.trim()?'':'Full name is required.')}}/></StaffField>
                      <StaffField id="staff-phone" label="Phone number" required error={phoneError}><input id="staff-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0771234567" value={phone} required aria-invalid={!!phoneError} aria-describedby={phoneError?'staff-phone-error':undefined} onChange={e=>{const value=normalizeSriLankanPhone(e.target.value);setPhone(value);if(phoneError)setPhoneError(validatePhone(value))}} onBlur={()=>{if(phone)setPhoneError(validatePhone(phone))}}/></StaffField>
                      <StaffField id="staff-dob" label="Date of birth" required error={dateOfBirthError}><input id="staff-dob" type="date" value={dateOfBirth} min={minimumBirthDate} max={maximumBirthDate} required aria-invalid={!!dateOfBirthError} aria-describedby={dateOfBirthError?'staff-dob-error':undefined} onChange={e=>{setDateOfBirth(e.target.value);if(dateOfBirthError)setDateOfBirthError(validateDateOfBirth(e.target.value))}} onBlur={()=>{if(dateOfBirth)setDateOfBirthError(validateDateOfBirth(dateOfBirth))}}/></StaffField>
                      <StaffField id="staff-gender" label="Gender" required><select id="staff-gender" value={gender} onChange={e=>setGender(e.target.value as typeof gender)}><option>Male</option><option>Female</option><option>Other</option></select></StaffField>
                    </div>
                    <details className="prem-staff-photo-details" open={photo?true:undefined}><summary>Staff photo <span>(optional)</span></summary><div className="prem-staff-photo"><ImageUploader value={photo} onChange={setPhoto} label="Upload staff photo" aspectRatio="avatar"/><p>JPG, PNG or WebP, up to 5 MB.</p></div></details>
                  </section>
                  <section className="prem-staff-section">
                    <h3>Employment details</h3>
                    <div className="prem-staff-grid">
                      <StaffField id="staff-role" label="Staff role" required><select id="staff-role" value={builtInAdmin?'Admin':role} onChange={e=>changeRole(e.target.value as UserRole)} disabled={builtInAdmin}>{Object.entries(roleLabels).filter(([key])=>userType==='POS Access'||key!=='Admin'||role==='Admin').map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></StaffField>
                      <StaffField id="staff-work" label="Working type" required><select id="staff-work" value={workingType} onChange={e=>setWorkingType(e.target.value as typeof workingType)}><option>Full-time</option><option>Part-time</option></select></StaffField>
                      {editingId&&<StaffField id="staff-status" label="Account status" required><select id="staff-status" value={builtInAdmin?'Active':status} disabled={builtInAdmin} onChange={e=>setStatus(e.target.value as typeof status)}><option>Active</option><option>Inactive</option></select></StaffField>}
                    </div>
                  </section>
                  {userType==='POS Access'&&<section className="prem-staff-section prem-staff-login-section">
                    <h3><LockKeyhole size={17}/> POS login details</h3>
                    {builtInAdmin?<p className="prem-staff-muted">Manage the built-in administrator’s email and password in Settings. The administrator remains active with full access.</p>:<>
                      <div className="prem-staff-grid">
                        <StaffField id="staff-email" label="Login email" required error={emailError}><input id="staff-email" type="email" autoComplete="off" placeholder="staff@example.com" value={email} required aria-invalid={!!emailError} aria-describedby={emailError?'staff-email-error':undefined} onChange={e=>{setEmail(e.target.value);setEmailError('')}}/></StaffField>
                        <StaffField id="staff-password" label={editingId?'New password':'Password'} required={!editingId} error={passwordError} hint={editingId?'Leave blank to keep the current password.':'At least 8 characters.'}><div className="prem-staff-password"><input id="staff-password" type={showPassword?'text':'password'} autoComplete="new-password" placeholder={editingId?'Set a new password':'Enter password'} value={password} aria-invalid={!!passwordError} aria-describedby={passwordError?'staff-password-error':undefined} onChange={e=>{setPassword(e.target.value);setPasswordError('')}}/><button aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} type="button" onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></StaffField>
                      </div>
                      {role==='Admin'?<p className="prem-staff-muted">Administrators have full module access.</p>:<details className="prem-staff-permissions"><summary>Module access <span>{permissions.length} selected</span></summary><div className="prem-staff-permissions-grid">{permissionChoices.map(([key,label])=><label key={key}><input type="checkbox" checked={permissions.includes(key)} onChange={e=>setPermissions(prev=>e.target.checked?[...prev,key]:prev.filter(p=>p!==key))}/>{label}</label>)}</div></details>}
                      <p className="prem-staff-muted">Share the login details directly with the staff member. The POS creates a Supabase Auth account. Registration emails are not sent automatically.</p>
                    </>}
                  </section>}
                </fieldset>
                {formError&&<div className="prem-staff-alert" role="alert"><AlertCircle size={18}/><span>{formError}</span></div>}
                {successMessage&&<div role="status" className="prem-staff-success">{successMessage}</div>}
              </div>
              <footer className="prem-staff-footer"><button type="button" className="prem-staff-cancel" onClick={closeModal} disabled={isSaving}>Cancel</button><button type="submit" className="prem-staff-save" disabled={isSaving}>{isSaving?<><LoaderCircle size={18} className="prem-staff-spin"/> Saving…</>:<><Check size={18}/>{editingId?'Save changes':'Save staff'}</>}</button></footer>
            </form>
          </div>
        </div>,document.body
      )}
    </div>
  );
};
