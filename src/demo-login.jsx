import React, {useEffect, useRef, useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/components/ui/dialog';

const sessionKey = 'wardrobe-demo-profile';

export function readDemoSession() {
  try {return sessionStorage.getItem(sessionKey);}
  catch {return null;}
}

export function writeDemoSession(email) {
  if (email) sessionStorage.setItem(sessionKey, email);
  else sessionStorage.removeItem(sessionKey);
}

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

export function DemoLogin({onClose, onLogin, onRestoreFocus}) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const emailInput = useRef(null);
  const codeInput = useRef(null);
  const previousCode = useRef('');

  useEffect(() => {
    if (code) codeInput.current?.focus();
    else emailInput.current?.focus();
  }, [code]);

  function generateCode() {
    const random = crypto.getRandomValues(new Uint32Array(1))[0];
    const digits = random % 1000000;
    const next = digits === previousCode.current ? (digits + 1) % 1000000 : digits;
    previousCode.current = next;
    setCode(String(next).padStart(6, '0'));
    setValue('');
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!code) {
      const input = emailInput.current;
      if (!input.validity.valid) {
        setError('Введите адрес в формате name@example.test.');
        input.focus();
        return;
      }
      setEmail(input.value.trim().toLowerCase());
      generateCode();
      return;
    }
    if (value.trim() !== code) {
      setError('Код не совпал. Проверьте код и попробуйте ещё раз.');
      codeInput.current?.focus();
      return;
    }
    setError('');
    setBusy(true);
    try {await onLogin(email);}
    catch {
      setError('Не удалось открыть демо-профиль. Попробуйте войти ещё раз.');
      setBusy(false);
    }
  }

  return <ProfileDialog title="Демо-вход" busy={busy} onClose={onClose} onRestoreFocus={onRestoreFocus}>
    <form noValidate onSubmit={submit} aria-busy={busy}>
      {code ? <>
        <div className="demo-mail">
          <strong>Имитация письма</strong>
          <p>Адрес: {email}</p>
          <p>Код: <strong>{code}</strong></p>
        </div>
        <div className="form-field">
          <Label htmlFor="demo-code">Код из письма</Label>
          <Input id="demo-code" ref={codeInput} type="text" inputMode="numeric" autoComplete="off"
            maxLength={6} value={value} disabled={busy} aria-invalid={Boolean(error) && !busy}
            aria-describedby={error ? 'demo-login-error' : undefined}
            onChange={event => {setValue(event.target.value); setError('');}}/>
        </div>
      </> : <div className="form-field">
        <Label htmlFor="demo-email">Почта</Label>
        <Input id="demo-email" ref={emailInput} type="email" required autoComplete="off"
          placeholder="anna@example.test" value={email} aria-invalid={Boolean(error)}
          aria-describedby={error ? 'demo-login-error' : undefined}
          onChange={event => {setEmail(event.target.value); setError('');}}/>
      </div>}
      {error && <p id="demo-login-error" className="field-error" role="alert">{error}</p>}
      {code && <div className="profile-actions">
        <Button type="button" variant="ghost" disabled={busy}
          onClick={() => {setCode(''); setValue(''); setError('');}}>Изменить почту</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={generateCode}>Получить новый код</Button>
      </div>}
      <div className="actions">
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Отмена</Button>
        <Button type="submit" className="primary" disabled={busy}>{busy ? 'Проверяем код…' : code ? 'Войти' : 'Получить демо-код'}</Button>
      </div>
    </form>
  </ProfileDialog>;
}
