import { INITIAL_EMPLOYEES } from '../data/mockData';
import { api } from '../lib/cloudApi';
import { generateLocalId, readLocal, writeLocal } from '../lib/localStore';
import {
  CreateEmployeeInput,
  CreateEmployeeResult,
  Employee,
  SetEmployeeStatusResult,
  UpdateEmployeeInput,
  UpdateEmployeeResult,
} from '../types';

const KEY = 'employees';

const loadAll = (): Employee[] => readLocal<Employee[]>(KEY, INITIAL_EMPLOYEES);
function assertUniqueLogin(email:string,except?:string){
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Enter a valid login email address.');
  if(except!=='emp-admin'&&email==='ppirem41@gmail.com')throw new Error('This email belongs to the administrator.');
  if(loadAll().some(e=>e.id!==except&&e.userType==='POS Access'&&(e.email.toLowerCase()===email||e.username.toLowerCase()===email)))throw new Error('A POS staff member already uses this email.');
}


export const employeeService = {
  async getAll(): Promise<Employee[]> {
    return loadAll();
  },

  async create(input: CreateEmployeeInput): Promise<CreateEmployeeResult> {
    const items = loadAll();
    const now = new Date().toISOString();
    const email=input.userType==='POS Access'?(input.email||'').trim().toLowerCase():'';
    if(input.userType==='POS Access')assertUniqueLogin(email);
    const credential=input.userType==='POS Access'?await api<{id:string}>('/staff/credentials','POST',{email,password:input.password}):undefined;
    const employee: Employee = {
      id: generateLocalId('emp'),
      userType: input.userType,
      name: input.name.trim(),
      username: email || input.name.trim().toLowerCase().replace(/\s+/g, '.'),
      email,
      phone: input.phone.trim(),
      role: input.role,
      pin: '',
      ...(credential?{authUserId:credential.id}:{}),
      photo: input.photo || '',
      salary: Number(input.salary ?? 0),
      dateOfBirth: input.dateOfBirth,
      gender: input.gender,
      workingType: input.workingType,
      attendance: 'Present',
      status: 'Active',
      permissions: input.permissions ?? [],
      createdAt: now.slice(0, 10),
      updatedAt: now,
    };
    writeLocal(KEY, [employee, ...items]);
    return {
      employee,
      emailSent: false,
    };
  },

  async update(
    employeeId: string,
    input: UpdateEmployeeInput
  ): Promise<UpdateEmployeeResult> {
    const items = loadAll();
    const idx = items.findIndex((e) => e.id === employeeId);
    if (idx === -1) throw new Error('Employee not found.');

    const previous=items[idx];
    const email=input.email?.trim().toLowerCase();
    if(previous.userType==='POS Access'&&employeeId!=='emp-admin'&&email!==undefined){
      assertUniqueLogin(email,employeeId);
      if(email!==previous.email.toLowerCase()&&!input.newPassword)throw new Error('Enter a new password when changing the login email.');
    }
    if(previous.userType==='POS Access'&&employeeId!=='emp-admin'&&input.newPassword){await api('/staff/credentials','POST',{employeeId,email:email||previous.email,password:input.newPassword});}
    const updated: Employee = {
      ...previous,
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.email !== undefined
        ? { email: input.email.trim().toLowerCase(), username: input.email.trim().toLowerCase() }
        : {}),
      ...(input.phone !== undefined ? { phone: input.phone.trim() } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.photo !== undefined ? { photo: input.photo } : {}),
      ...(input.salary !== undefined ? { salary: Number(input.salary) } : {}),
      ...(input.dateOfBirth !== undefined ? { dateOfBirth: input.dateOfBirth } : {}),
      ...(input.gender !== undefined ? { gender: input.gender } : {}),
      ...(input.workingType !== undefined ? { workingType: input.workingType } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.permissions !== undefined ? { permissions: input.permissions } : {}),
      updatedAt: new Date().toISOString(),
    };
    const next = [...items];
    next[idx] = updated;
    writeLocal(KEY, next);
    return {
      employee: updated,
      emailSent: false,
    };
  },

  async setStatus(
    employeeId: string,
    status: Employee['status']
  ): Promise<SetEmployeeStatusResult> {
    const items = loadAll();
    const idx = items.findIndex((e) => e.id === employeeId);
    if (idx === -1) throw new Error('Employee not found.');

    const updated: Employee = {
      ...items[idx],
      status,
      updatedAt: new Date().toISOString(),
    };
    const next = [...items];
    next[idx] = updated;
    writeLocal(KEY, next);
    return { employee: updated };
  },

  async delete(employeeId: string, actingEmployeeId: string): Promise<void> {
    const items = loadAll();
    const target = items.find(e => e.id === employeeId);
    if (!target) throw new Error('Employee not found.');
    if (employeeId === actingEmployeeId) throw new Error('You cannot delete your own account.');
    if (target.role === 'Admin' && target.status === 'Active' &&
      !items.some(e => e.id !== employeeId && e.role === 'Admin' && e.status === 'Active')) {
      throw new Error('The last active administrator cannot be deleted.');
    }
    writeLocal(KEY, items.filter(e => e.id !== employeeId));
  },

  async updatePermissions(
    employeeId: string,
    permissions: string[]
  ): Promise<SetEmployeeStatusResult> {
    const items = loadAll();
    const idx = items.findIndex((e) => e.id === employeeId);
    if (idx === -1) throw new Error('Employee not found.');

    const updated: Employee = {
      ...items[idx],
      permissions,
      updatedAt: new Date().toISOString(),
    };
    const next = [...items];
    next[idx] = updated;
    writeLocal(KEY, next);
    return { employee: updated };
  },
};
