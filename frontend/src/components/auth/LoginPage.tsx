import React, {useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, AlertCircle, Boxes, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, ReceiptText, Truck} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import logo from '../../assets/logo.png';
import './LoginPage.css';

export function LoginPage(){
  const {loginWithCredentials, requestPasswordReset, settings} = useApp();
  const [email,setEmail] = useState('ppirem41@gmail.com');
  const [password,setPassword] = useState('');
  const [visible,setVisible] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [assistance,setAssistance] = useState(false);
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);

  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy) return;
    setError('');
    const username=email.trim();
    if(!username){setError('Enter your email address.');emailInput.current?.focus();return;}
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username)){setError('Enter a valid email address.');emailInput.current?.focus();return;}
    if(!password.trim()){setError('Enter your password.');passwordInput.current?.focus();return;}
    setBusy(true);
    try{
      const result=await loginWithCredentials(username,password);
      if(!result.success)setError(result.message||'Incorrect email or password.');
    }catch{
      setError('Unable to sign in. Please try again.');
    }finally{setBusy(false);}
  }

  const [resetMessage,setResetMessage]=useState('');
  const reset=async()=>{setBusy(true);setError('');setResetMessage('');try{const r=await requestPasswordReset(email);if(r.success)setResetMessage(r.message);else setError(r.message);}finally{setBusy(false);}};
  return (
    <main className="prem-login">
      <div className="prem-login-frame">
        <aside className="prem-login-visual" aria-label="Chicken and egg supply">
          <div className="prem-login-visual-photo" aria-hidden="true"/>
          <div className="prem-login-visual-body">
            <div className="prem-login-visual-copy">
              <h2>From farm<br/>to shop.</h2>
              <p>Manage daily sales, wholesale deliveries and stock in one place.</p>
              <div className="prem-login-features">
                <span><ReceiptText size={18}/> Billing</span>
                <span><Truck size={18}/> Deliveries</span>
                <span><Boxes size={18}/> Inventory</span>
              </div>
            </div>
          </div>
        </aside>
        <section className="prem-login-main" aria-label="Staff login">
          <header className="prem-login-brand">
            <div className="prem-login-logo"><img src={settings.logo||logo} alt="Pirem Farm logo" draggable={false}/></div>
            <div><strong>{settings.storeName||'Pirem Farm'}</strong><span>Chicken &amp; Egg Supply</span></div>
          </header>
          <div className="prem-login-content" key={assistance?'help':'login'}>
            <div className="prem-login-heading">
              <h1>{assistance?'Password assistance':'Welcome back'}</h1>
              <p>{assistance?'Need help accessing your account?':'Sign in to your staff workspace.'}</p>
            </div>
            {assistance ? (
              <div className="prem-login-help">
                <div className="prem-login-help-icon"><LockKeyhole size={23}/></div>
                <p>Enter your registered email to request a secure password reset link.</p>
                <div className="prem-login-input"><Mail size={19}/><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email address"/></div>{error&&<p role="alert">{error}</p>}{resetMessage&&<p role="status">{resetMessage}</p>}<button className="prem-login-submit" type="button" disabled={busy} onClick={reset}>{busy?"Sending…":"Send reset link"}</button><button type="button" className="prem-login-submit" onClick={()=>{setAssistance(false);setError('')}}><ArrowLeft size={18}/> Back to sign in</button>
              </div>
            ) : (
              <form className="prem-login-form" aria-busy={busy} noValidate onSubmit={submit}>
                <div className="prem-login-field">
                  <label htmlFor="prem-email">Email address</label>
                  <div className="prem-login-input">
                    <Mail size={19} aria-hidden="true"/>
                    <input id="prem-email" ref={emailInput} name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} disabled={busy} onChange={e=>{setEmail(e.target.value);if(error)setError('')}} placeholder="Enter email address" required/>
                  </div>
                </div>
                <div className="prem-login-field">
                  <div className="prem-login-password-label"><label htmlFor="prem-password">Password</label><button className="prem-login-link" type="button" disabled={busy} onClick={()=>{setAssistance(true);setError('')}}>Forgot password?</button></div>
                  <div className="prem-login-input">
                    <LockKeyhole size={19} aria-hidden="true"/>
                    <input id="prem-password" ref={passwordInput} name="password" autoComplete="current-password" value={password} disabled={busy} onChange={e=>{setPassword(e.target.value);if(error)setError('')}} placeholder="Enter password" type={visible?'text':'password'} required/>
                    <button className="prem-login-eye" type="button" onClick={()=>setVisible(v=>!v)} aria-label={visible?'Hide password':'Show password'} aria-pressed={visible} disabled={busy}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>
                  </div>
                </div>
                {error&&<div className="prem-login-error" role="alert"><AlertCircle size={18}/><span>{error}</span></div>}
                <button className="prem-login-submit" type="submit" disabled={busy}>{busy?<><LoaderCircle className="prem-login-spin" size={20}/> Signing in…</>:<>Sign in <ArrowRight size={19}/></>}</button>

              </form>
            )}
          </div>
          <footer className="prem-login-footer"><span className="prem-login-status-dot"/> Secure cloud workspace <span className="prem-login-footer-divider"/> Supabase authentication</footer>
        </section>
      </div>
    </main>
  );
}
