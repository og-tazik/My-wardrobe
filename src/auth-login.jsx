import React, {useEffect, useRef, useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/components/ui/dialog';

import {supabase} from './supabase';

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

export function AuthLogin({onClose, onLogin, onRestoreFocus}) {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const emailInput = useRef(null);
  const codeInput = useRef(null);

  useEffect(() => {
    if (sentTo) codeInput.current?.focus();
    else emailInput.current?.focus();
  }, [sentTo, busy]);

  async function sendCode(address) {
    if (!supabase) {
      setError('Вход станет доступен после настройки Supabase.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const {error: issue} = await supabase.auth.signInWithOtp({email: address, options: {shouldCreateUser: true}});
      if (issue) throw issue;
      setSentTo(address);
      setValue('');
    } catch (issue) {
      setError(issue.status === 429
        ? 'Подождите немного и запросите код ещё раз.'
        : 'Не удалось отправить код. Проверьте адрес и попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!sentTo) {
      const input = emailInput.current;
      if (!input.validity.valid) {
        setError('Введите адрес электронной почты.');
        input.focus();
        return;
      }
      await sendCode(input.value.trim().toLowerCase());
      return;
    }
    if (!/^\d{6}$/.test(value.trim())) {
      setError('Введите шестизначный код из письма.');
      codeInput.current?.focus();
      return;
    }
    setError('');
    setBusy(true);
    try {
      const {data, error: issue} = await supabase.auth.verifyOtp({email: sentTo, token: value.trim(), type: 'email'});
      if (issue || !data.session?.user) throw issue || new Error('Missing session');
      onLogin(data.session.user);
    } catch (issue) {
      setError(issue.code === 'otp_expired'
        ? 'Код неверен или истёк. Проверьте письмо или запросите новый код.'
        : 'Не удалось проверить код. Попробуйте ещё раз.');
      setBusy(false);
    }
  }

  return <ProfileDialog title="Вход по почте" busy={busy} onClose={onClose} onRestoreFocus={onRestoreFocus}>
    <form noValidate onSubmit={submit} aria-busy={busy}>
      {sentTo ? <>
        <div className="demo-mail">
          <p>Код отправлен на <strong>{sentTo}</strong>.</p>
        </div>
        <div className="form-field">
          <Label htmlFor="auth-code">Код из письма</Label>
          <Input id="auth-code" ref={codeInput} type="text" inputMode="numeric" autoComplete="one-time-code"
            maxLength={6} value={value} disabled={busy} aria-invalid={Boolean(error) && !busy}
            aria-describedby={error ? 'auth-login-error' : undefined}
            onChange={event => {setValue(event.target.value); setError('');}}/>
        </div>
      </> : <div className="form-field">
        <Label htmlFor="auth-email">Почта</Label>
        <Input id="auth-email" ref={emailInput} type="email" required autoComplete="email" disabled={busy}
          placeholder="name@example.com" value={email} aria-invalid={Boolean(error)}
          aria-describedby={error ? 'auth-login-error' : undefined}
          onChange={event => {setEmail(event.target.value); setError('');}}/>
      </div>}
      {error && <p id="auth-login-error" className="field-error" role="alert">{error}</p>}
      {sentTo && <div className="profile-actions">
        <Button type="button" variant="ghost" disabled={busy}
          onClick={() => {setSentTo(''); setValue(''); setError('');}}>Изменить почту</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => sendCode(sentTo)}>Получить новый код</Button>
      </div>}
      <div className="actions">
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Отмена</Button>
        <Button type="submit" className="primary" disabled={busy}>{busy ? (sentTo ? 'Подождите…' : 'Отправляем…') : sentTo ? 'Войти' : 'Получить код'}</Button>
      </div>
    </form>
  </ProfileDialog>;
}
