import React, {useEffect, useRef, useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/components/ui/dialog';

import {startGoogleLogin, supabase} from './supabase';

export function ProfileDialog({title, description, busy, onClose, onRestoreFocus, children}) {
  return <Dialog open onOpenChange={open => {if (!open && !busy) onClose();}}>
    <DialogContent className="add-dialog profile-dialog" showCloseButton={false}
      {...(!description && {'aria-describedby': undefined})}
      onInteractOutside={event => event.preventDefault()}
      onEscapeKeyDown={event => {if (busy) event.preventDefault();}}
      onCloseAutoFocus={event => {event.preventDefault(); onRestoreFocus();}}>
      <DialogTitle>{title}</DialogTitle>
      {description && <DialogDescription className="muted">{description}</DialogDescription>}
      {children}
    </DialogContent>
  </Dialog>;
}

export function AuthLogin({intent, onClose, onLogin, onRestoreFocus}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [googleError, setGoogleError] = useState('');
  const [pending, setPending] = useState(null);
  const busy = pending !== null;
  const emailInput = useRef(null);
  const passwordInput = useRef(null);

  useEffect(() => { emailInput.current?.focus(); }, []);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setGoogleError('');
    if (!emailInput.current.validity.valid) {
      setError('Введите адрес электронной почты.');
      emailInput.current.focus();
      return;
    }
    if (!password) {
      setError('Введите пароль.');
      passwordInput.current?.focus();
      return;
    }
    if (!supabase) {
      setError('Вход станет доступен после настройки Supabase.');
      return;
    }
    setError('');
    setPending('password');
    try {
      const {data, error: issue} = await supabase.auth.signInWithPassword({email: email.trim().toLowerCase(), password});
      if (issue || !data.session?.user) throw issue || new Error('Missing session');
      setPassword('');
      onLogin(data.session.user);
    } catch (issue) {
      setError(issue.status === 400 ? 'Неверная почта или пароль. Проверьте данные и попробуйте снова.' : 'Не удалось войти. Проверьте соединение и попробуйте снова.');
      setPending(null);
      requestAnimationFrame(() => passwordInput.current?.focus());
    }
  }

  async function signInWithGoogle() {
    if (busy) return;
    setError('');
    if (!supabase) {
      setGoogleError('Вход станет доступен после настройки Supabase.');
      return;
    }
    setGoogleError('');
    setPending('google');
    try {
      await startGoogleLogin(intent);
    } catch {
      setGoogleError('Не удалось открыть вход через Google. Попробуйте ещё раз.');
    } finally {
      setPending(null);
    }
  }

  return <ProfileDialog title="Вход" busy={busy} onClose={onClose} onRestoreFocus={onRestoreFocus}>
    <form noValidate onSubmit={submit} aria-busy={busy}>
      <div className="form-field">
        <Label htmlFor="auth-email">Почта</Label>
        <Input id="auth-email" ref={emailInput} type="email" required autoComplete="email" disabled={busy}
          placeholder="name@example.com" value={email} aria-describedby={error ? 'auth-login-error' : undefined}
          onChange={event => {setEmail(event.target.value); setError('');}}/>
      </div>
      <div className="form-field">
        <Label htmlFor="auth-password">Пароль</Label>
        <Input id="auth-password" ref={passwordInput} type="password" required autoComplete="current-password" disabled={busy}
          value={password} aria-describedby={error ? 'auth-login-error' : undefined}
          onChange={event => {setPassword(event.target.value); setError('');}}/>
      </div>
      <p className="muted" id="auth-test-note">Вход по почте и паролю — только для тестирования администратором.</p>
      {error && <p id="auth-login-error" className="field-error" role="alert">{error}</p>}
      <div className="actions">
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Отмена</Button>
        <Button type="submit" className="primary" disabled={busy}>{pending === 'password' ? 'Входим…' : 'Войти'}</Button>
      </div>
      <Button type="button" variant="outline" className="google-login" disabled={busy} onClick={signInWithGoogle}>
        {pending === 'google' ? 'Открываем Google…' : 'Войти через Google'}
      </Button>
      {googleError && <p className="field-error" role="alert">{googleError}</p>}
    </form>
  </ProfileDialog>;
}
