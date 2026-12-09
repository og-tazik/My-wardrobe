import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {readLocalSources} from './storage';
import {addCloudItem, completedImports, importToCloud, loadWardrobe, removeCloudItem, setFavorite} from './cloud-wardrobe';
import {supabase} from './supabase';
import {WardrobePhoto} from './wardrobe-photo';
import {withExpandedDemo} from './demo-state';
import {AuthLogin, ProfileDialog} from './auth-login';
import {categories, colors, isDemoItem, outfitKey, shuffledOutfits, resizePhoto} from './wardrobe';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {NativeSelect, NativeSelectOption} from '@/components/ui/native-select';
import {Dialog, DialogContent, DialogTitle} from '@/components/ui/dialog';
import {AnimatePresence, MotionConfig, useIsPresent} from 'motion/react';
import {AnimatedCard, ContentTransition} from './motion-ui';
import {FavoriteHeart} from './motion-ui';
import {Badge} from '@/components/ui/badge';
import {Alert} from '@/components/ui/alert';
import {Shirt, PanelsTopLeft, Plus, X} from 'lucide-react';
import wardrobeLogo from '../docs/branding/wardrobe-logo.svg';
import './style.css';

function AddDialog({onClose,onAdd,initialCategory='',hint='',returnFocus}) {
  const photoInput = useRef(null);
  const photoButton = useRef(null);
  const fileVersion = useRef(0);
  const itemId = useRef(null);
  const present = useIsPresent();
  const [image,setImage] = useState(''); const [processing,setProcessing] = useState(false); const [busy,setBusy] = useState(false); const [error,setError] = useState('');
  const [photoError,setPhotoError] = useState('');
  useEffect(() => () => {fileVersion.current++;},[]);
  async function photo(event) {
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    const version = ++fileVersion.current;
    setPhotoError('');
    setError('');
    setProcessing(true);
    try {
      const result = await resizePhoto(file);
      if (version === fileVersion.current) {
        if (result !== image) itemId.current = null;
        setImage(result);
      }
    } catch (cause) {
      if (version === fileVersion.current) setPhotoError(cause.message);
    } finally {
      if (version === fileVersion.current) setProcessing(false);
    }
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || processing) return;
    const form = new FormData(event.currentTarget);
    const name = form.get('name').trim();
    if (!image) {
      setPhotoError('Выберите фото вещи.');
      photoButton.current?.focus();
      return;
    }
    if (!name) {setError('Добавьте название вещи.');return;}
    setBusy(true); setError('');
    itemId.current ??= crypto.randomUUID();
    try {await onAdd({id:itemId.current,name,category:form.get('category'),color:form.get('color'),image}); onClose();}
    catch {setError('Не удалось сохранить вещь. Проверьте подключение и попробуйте снова.');setBusy(false);}
  }
  return <Dialog open onOpenChange={open => {if(!open && !busy) onClose();}}>
    <DialogContent className="add-dialog" showCloseButton={false} aria-describedby={hint ? 'add-hint' : undefined}
      onPointerDownOutside={event => event.preventDefault()}
      onInteractOutside={event => event.preventDefault()}
      onEscapeKeyDown={event => {if(busy) event.preventDefault();}}
      onCloseAutoFocus={event => {event.preventDefault(); const target = returnFocus?.isConnected ? returnFocus : document.querySelector("[data-add-item]"); target?.focus();}}>

    <form onSubmit={submit} inert={present ? undefined : true}><div className="section-heading"><DialogTitle>Новая вещь</DialogTitle><Button variant="ghost" type="button" className="plain" onClick={onClose} disabled={busy} aria-label="Закрыть"><X aria-hidden="true"/></Button></div>
    {hint && <p id="add-hint" className="muted">{hint}</p>}
    <fieldset disabled={busy}>
    <div className="form-field" role="group" aria-labelledby="item-photo-label">
      <Label asChild><span id="item-photo-label">Фото</span></Label>
      <input ref={photoInput} type="file" accept="image/*" hidden onChange={photo}/>
      <Button ref={photoButton} variant="outline" type="button" onClick={() => photoInput.current?.click()}
        aria-describedby={photoError ? 'item-photo-error' : undefined}>{image ? 'Заменить фото' : 'Выбрать фото'}</Button>
      {processing && <p className="photo-status muted" role="status">Обрабатываем фото…</p>}
      {photoError && <p id="item-photo-error" className="field-error" role="alert">{photoError}</p>}
      {image && <img className="photo-preview" src={image} alt="Предпросмотр вещи"/>}
    </div>
    <div className="form-field"><Label htmlFor="item-name">Название</Label><Input id="item-name" name="name" required maxLength="100" placeholder="Например, белая футболка"/></div>
    <div className="form-field"><Label htmlFor="item-category">Категория</Label><NativeSelect id="item-category" name="category" required defaultValue={initialCategory}><NativeSelectOption value="" disabled hidden>Выберите категорию</NativeSelectOption>{Object.entries(categories).map(([key,value]) => <NativeSelectOption key={key} value={key}>{value}</NativeSelectOption>)}</NativeSelect></div>
    <div className="form-field"><Label htmlFor="item-color">Основной цвет</Label><NativeSelect id="item-color" name="color" required defaultValue=""><NativeSelectOption value="" disabled hidden>Выберите цвет</NativeSelectOption>{Object.entries(colors).map(([key,value]) => <NativeSelectOption key={key} value={key}>{value}</NativeSelectOption>)}</NativeSelect></div></fieldset>
    {error && <Alert className="error" variant="destructive" role="alert">{error}</Alert>}<div className="actions"><Button variant="outline" type="button" onClick={onClose} disabled={busy}>Отмена</Button><Button type="submit" variant="default" className="primary" disabled={busy || processing}>{busy?'Сохраняем…':'Добавить'}</Button></div></form>
  </DialogContent></Dialog>;
}
const guestWardrobe = withExpandedDemo();
const outfitsPerPage = 3;

function containsOutfit(wardrobe, ids) {
  return ids.every(id => wardrobe.items.some(item => item.id === id));
}

const unavailableOutfit = 'В вашем профиле нет всех вещей из этого образа. Подберите новый комплект.';

function continueSelection(selection, items, savedIds) {
  const remaining = new Map(shuffledOutfits(items).map(ids => [outfitKey(ids), ids]));
  const previousOrder = selection.order.filter(ids => remaining.delete(outfitKey(ids)));
  const order = previousOrder.concat([...remaining.values()]);
  const savedKey = outfitKey(savedIds);
  const savedIndex = order.findIndex(ids => outfitKey(ids) === savedKey);
  return {order, page: Math.floor(Math.max(0, savedIndex) / outfitsPerPage)};
}

function App() {
  const [profile,setProfile] = useState(null);
  const [state,setState] = useState(guestWardrobe), [error,setError] = useState(''), [loading,setLoading] = useState(Boolean(supabase));
  const [tab,setTab] = useState('outfits'), [view,setView] = useState('suggested'), [filter,setFilter] = useState('all');
  const [selection,setSelection] = useState(null), [adding,setAdding] = useState(false), [busy,setBusy] = useState(false);
  const [login,setLogin] = useState(null), [transfer,setTransfer] = useState(false);
  const [sources,setSources] = useState([]), [sourceId,setSourceId] = useState('');
  const [transferError,setTransferError] = useState('');
  const [skippedOutfits,setSkippedOutfits] = useState([]);
  const [status,setStatus] = useState('');
  const saving = useRef(false);
  const sessionVersion = useRef(0);
  const loginIntent = useRef(null);
  const addTrigger = useRef(null);
  const outfitResults = useRef(null);
  const profileTrigger = useRef(null);
  function openLogin(intent = {}) {
    profileTrigger.current = document.activeElement;
    setLogin(intent);
  }
  function restoreProfileFocus() {
    const trigger = profileTrigger.current;
    requestAnimationFrame(() => {
      if (document.querySelector('[aria-modal="true"], [role="dialog"][data-state="open"]')) return;
      const target = trigger?.isConnected ? trigger : document.querySelector('[data-profile-action]');
      target?.focus();
    });
  }
  function openAdd(category='',hint='') {
    addTrigger.current = document.activeElement;
    if (profile) setAdding({category,hint});
    else openLogin({add:{category,hint}});
  }
  async function addItem(item) {
    const next = await commit(() => addCloudItem(profile.id, item));
    if (!next) return;
    setTab('wardrobe');
    setFilter(next.items.find(saved => saved.id === item.id)?.category ?? item.category);
    setStatus('Вещь сохранена.');
  }
  function generate() {
    setSelection({order: shuffledOutfits(state.items), page: 0});
    focusOutfitResults();
  }
  function changeOutfitPage(step) {
    setSelection(current => ({...current, page: current.page + step}));
    focusOutfitResults();
  }
  function focusOutfitResults() {
    requestAnimationFrame(() => {
      const results = outfitResults.current;
      results?.focus({preventScroll: true});
      results?.scrollIntoView({block: 'start'});
    });
  }
  const addLabels = {top:'Добавить верх',bottom:'Добавить низ',shoes:'Добавить обувь'};
  function missingActions(missing) {
    return <div className="empty-actions">{missing.map(category => <Button variant="outline" key={category} disabled={busy} onClick={() => openAdd(category)}>{addLabels[category]}</Button>)}</div>;
  }

  async function initialize(user, intent = loginIntent.current) {
    const version = sessionVersion.current;
    setLoading(true);
    setError('');
    try {
      let wardrobe = await loadWardrobe();
      if (version !== sessionVersion.current) return;
      let message = intent ? 'Вы вошли в аккаунт.' : '';
      let issue = '';
      if (intent?.save) {
        if (containsOutfit(wardrobe, intent.save)) {
          try {
            wardrobe = await setFavorite(intent.save, true);
            message = 'Образ сохранён в избранное.';
          } catch (cause) {
            issue = cause.code === '23503' ? unavailableOutfit : 'Не удалось сохранить образ. Попробуйте ещё раз.';
          }
        } else {
          issue = unavailableOutfit;
        }
      }
      if (version !== sessionVersion.current) return;
      setSelection(intent?.save && intent.selection && containsOutfit(wardrobe, intent.save)
        ? continueSelection(intent.selection, wardrobe.items, intent.save) : null);
      setState(wardrobe);
      setStatus(message);
      setError(issue);
      if (intent?.add) setAdding(intent.add);
      loginIntent.current = null;
      Promise.all([readLocalSources(user.email), completedImports(user.id)]).then(([local, completed]) => {
        if (version === sessionVersion.current) setSources(local.filter(source => !completed.has(source.id)));
      }).catch(() => {
        if (version === sessionVersion.current) setStatus('Не удалось проверить гардероб в этом браузере. Обновите страницу, чтобы повторить.');
      });
    } catch {
      if (version !== sessionVersion.current) return;
      setState(null);
      setError('Не удалось открыть гардероб. Проверьте подключение и попробуйте снова.');
    } finally {
      if (version === sessionVersion.current) setLoading(false);
    }
  }

  function clearSession() {
    sessionVersion.current++;
    loginIntent.current = null;
    setProfile(null);
    setState(guestWardrobe);
    setSelection(null);
    setSources([]);
    setSourceId('');
    setTransfer(false);
    setSkippedOutfits([]);
    setAdding(false);
    setLogin(null);
    setLoading(false);
    setView('suggested');
    setError('');
    setStatus('Вы вышли. Доступен демогардероб.');
  }

  useEffect(() => {
    if (!supabase) return;
    const version = sessionVersion.current;
    const {data: {subscription}} = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') clearSession();
    });
    supabase.auth.getSession().then(({data, error: issue}) => {
      if (version !== sessionVersion.current) return;
      if (issue) throw issue;
      const user = data.session?.user;
      if (user) {
        setProfile(user);
        initialize(user);
      } else {
        setLoading(false);
      }
    }).catch(() => {
      if (version !== sessionVersion.current) return;
      setLoading(false);
      setError('Не удалось восстановить сеанс. Войдите снова.');
    });
    return () => {
      sessionVersion.current++;
      subscription.unsubscribe();
    };
  }, []);

  function enter(user) {
    sessionVersion.current++;
    loginIntent.current = {...login, selection};
    setProfile(user);
    setLogin(null);
    initialize(user);
  }

  async function signOut() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      const {error: issue} = await supabase.auth.signOut({scope: 'local'});
      if (issue) throw issue;
    } catch {
      setError('Не удалось выйти. Попробуйте ещё раз.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function transferWardrobe(event) {
    event.preventDefault();
    const source = sources.find(entry => entry.id === sourceId);
    if (!source) return;
    setTransferError('');
    try {
      let result;
      const next = await commit(async () => {
        result = await importToCloud(profile.id, source);
        return result.wardrobe;
      });
      if (!next) return;
      const names = new Map(source.wardrobe.items.map(item => [item.id, item.name]));
      setSkippedOutfits(result.report.skipped.map(ids => ids.map(id => names.get(id) ?? id).join(' / ')));
      setSources(current => current.filter(entry => entry.id !== sourceId));
      setTransfer(false);
      setStatus(result.repeated ? 'Этот гардероб уже перенесён.' : 'Гардероб из этого браузера перенесён.');
    } catch {
      setTransferError('Не удалось перенести гардероб. Проверьте подключение и попробуйте снова.');
    }
  }

  async function commit(operation) {
    if (!profile || saving.current) throw new Error('Операция недоступна');
    const version = sessionVersion.current;
    saving.current = true;
    setBusy(true);
    try {
      const next = await operation();
      if (version !== sessionVersion.current) return null;
      if (next.items.length !== state.items.length || next.items.some((item, index) => item.id !== state.items[index].id)) {
        setSelection(null);
      }
      setState(next);
      setError('');
      return next;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function toggle(ids) {
    if (!profile) {openLogin({save:ids});return;}
    const saved = state.favorites.some(f => outfitKey(f) === outfitKey(ids));
    try {await commit(() => setFavorite(ids, !saved));}
    catch (cause) {
      setError(cause.code === '23503' ? unavailableOutfit : 'Не удалось сохранить изменение. Попробуйте снова.');
    }
  }

  async function remove(item) {
    if (!profile) return;
    const affected = state.favorites.filter(f => f.includes(item.id)).length;
    if (!window.confirm(`Удалить «${item.name}»?${affected ? ` Из избранного также будут удалены комплекты с этой вещью (${affected}).` : ''}`)) return;
    try {
      if (await commit(() => removeCloudItem(item.id))) setStatus('Вещь удалена.');
    } catch {
      setError('Не удалось удалить вещь. Попробуйте снова.');
    }
  }

  function outfitCard(ids,index,offset=0) {
    const saved = state.favorites.some(f => outfitKey(f) === outfitKey(ids));
    return <AnimatedCard outfit index={index} role="article" className="outfit-card" key={outfitKey(ids)}><div className="card-heading"><h3>Образ {offset+index+1}</h3></div><div className="outfit-items">{ids.map(id => {const item = state.items.find(i => i.id === id);return <div key={id}><WardrobePhoto item={item}/><small>{categories[item.category]}</small><p>{item.name}</p></div>;})}</div><Button variant="outline" aria-pressed={saved} className={saved?'saved':'save-button'} onClick={() => toggle(ids)} disabled={busy}><FavoriteHeart saved={saved}/>{saved?'Убрать из избранного':'Сохранить образ'}</Button></AnimatedCard>;
  }
  if(loading) return <main><p role="status">Открываем гардероб…</p></main>;
  if(!state) return <main><h1>Мой гардероб</h1><Alert className="error" variant="destructive" role="alert">{error}</Alert><div className="profile-actions"><Button variant="outline" onClick={() => initialize(profile)}>Попробовать снова</Button><Button variant="outline" onClick={signOut} disabled={busy}>Выйти</Button></div></main>;
  const missing = Object.keys(categories).filter(c => !state.items.some(i => i.category === c));
  const total = selection?.order.length ?? 0;
  const firstOutfit = (selection?.page ?? 0) * outfitsPerPage;
  const pageOutfits = selection?.order.slice(firstOutfit, firstOutfit + outfitsPerPage) ?? [];
  const lastOutfit = firstOutfit + pageOutfits.length;
  const range = pageOutfits.length > 1 ? `${firstOutfit + 1}–${lastOutfit}` : String(lastOutfit);
  const pageLabel = `${range} из ${total}`;
  const hasDemo = state.items.some(isDemoItem);
  const guestFavorites = !profile && tab === 'outfits' && view === 'favorites';
  return <><header><img className="brand" src={wardrobeLogo} alt="Мой гардероб" width="354" height="64"/></header>
  <nav className="bottom-navigation" aria-label="Основная навигация"><div className="navigation-group"><Button variant="ghost" aria-current={tab==='outfits'?'page':undefined} onClick={() => setTab('outfits')}><PanelsTopLeft aria-hidden="true"/><span>Образы</span></Button><Button variant="ghost" aria-current={tab==='wardrobe'?'page':undefined} onClick={() => setTab('wardrobe')}><Shirt aria-hidden="true"/><span>Гардероб <Badge>{state.items.length}</Badge></span></Button></div></nav>
  <main>{error && <Alert className="error" variant="destructive" role="alert">{error}</Alert>}
    {status && <p className="muted profile-status" role="status">{status}</p>}
    {skippedOutfits.length > 0 && <Alert role="status">
      <p>Эти образы не перенесены, потому что в гардеробе нет всех нужных вещей.</p>
      <ul>{skippedOutfits.map((outfit, index) => <li key={index}>{outfit}</li>)}</ul>
    </Alert>}
    {profile && sources.length > 0 && <aside className="demo-note">
      <p>В этом браузере есть ранее сохранённый гардероб.</p>
      <Button variant="outline" disabled={busy} onClick={event => {
        profileTrigger.current = event.currentTarget;
        setTransferError('');
        setSourceId(sources.find(source => source.preferred)?.id ?? '');
        setTransfer(true);
      }}>Перенести гардероб</Button>
    </aside>}
    {hasDemo && <aside className="demo-note"><p>{profile ? 'Это демовещи. Добавьте свои, чтобы подбирать образы.' : 'Попробуйте подбор с демовещами. Войдите, чтобы добавить свои вещи или сохранить образ.'}</p><Button variant="outline" disabled={busy} onClick={() => openAdd()}>Добавить вещь</Button></aside>}{tab==='outfits'?<>
    <div className="page-heading"><h1>Образы</h1></div>
    <div className="switcher" aria-label="Раздел образов"><Button variant="outline" aria-pressed={view==='suggested'} onClick={() => setView('suggested')}>Подбор</Button><Button variant="outline" aria-pressed={view==='favorites'} onClick={() => setView('favorites')}>Избранное <Badge>{state.favorites.length}</Badge></Button></div>
    <ContentTransition key={profile?.id} transitionKey={view}>{view==='favorites' ? !profile ? <div className="empty"><h2>Войдите, чтобы открыть избранное</h2><Button variant="outline" onClick={() => openLogin()}>Войти</Button></div>
    : state.favorites.length ? <div className="outfit-grid"><AnimatePresence mode="popLayout">{state.favorites.map((ids,index) => outfitCard(ids,index))}</AnimatePresence></div>:<div className="empty"><h2>Здесь будут любимые образы</h2><p>Сохраните понравившийся комплект из подбора.</p>{missing.length ? <><p>Сначала добавьте недостающие вещи для подбора.</p>{missingActions(missing)}</> : <Button variant="outline" onClick={() => setView('suggested')}>Перейти к подбору</Button>}</div>
    :missing.length?<div className="empty"><h2>Для образа не хватает вещей</h2><p>Добавьте вещи в категории: {missing.map(c => categories[c].toLowerCase()).join(', ')}.</p>{missingActions(missing)}</div>
    :selection===null?<div className="empty">
      <p>Соберём до трёх комплектов из вещей гардероба.</p>
      <Button className="primary" disabled={busy} onClick={generate}>Собрать образы</Button>
    </div>
    :pageOutfits.length?<><p className="muted results-note">Нейтральные цвета и не более одного дополнительного</p>
      <div ref={outfitResults} className="outfit-grid outfit-page" role="group" aria-label={`Образы ${pageLabel}`} tabIndex={-1}>
        <AnimatePresence mode="popLayout">{pageOutfits.map((ids,index) => outfitCard(ids,index,firstOutfit))}</AnimatePresence>
      </div>
      <nav className="outfit-pagination" aria-label="Страницы подбора">
        <Button variant="outline" disabled={busy || selection.page === 0} onClick={() => changeOutfitPage(-1)}>Назад</Button>
        <span className="muted">{pageLabel}</span>
        <Button className="primary" disabled={busy || lastOutfit === total} onClick={() => changeOutfitPage(1)}>Далее</Button>
      </nav>
    </>:<div className="empty"><h2 ref={outfitResults} tabIndex={-1}>Пока нет подходящих сочетаний</h2><p>Добавьте нейтральные вещи: белые, чёрные, серые, бежевые или тёмно-синие.</p><Button variant="outline" disabled={busy} onClick={() => openAdd('','Для новых сочетаний выберите нейтральный цвет: белый, чёрный, серый, бежевый или тёмно-синий.')}>Добавить нейтральную вещь</Button></div>}
    </ContentTransition></>:<><div className="page-heading"><div><h1>Гардероб</h1></div><Button data-add-item variant="default" className="primary" disabled={busy} onClick={() => openAdd(filter==='all'?'':filter)}><Plus aria-hidden="true"/>Добавить вещь</Button></div>
    <div className="filters" aria-label="Фильтр категории">{Object.entries({all:'Все',...categories}).map(([key,title]) => <Button variant="outline" key={key} aria-pressed={filter===key} onClick={() => setFilter(key)}>{title}</Button>)}</div>
    <ContentTransition key={profile?.id} transitionKey={filter}><div className="wardrobe-grid"><AnimatePresence initial={false} mode="popLayout">{state.items.filter(i => filter==='all'||i.category===filter).map(item => <AnimatedCard role="article" className="item-card" key={item.id}><WardrobePhoto item={item}/><div><small>{isDemoItem(item) && <Badge className="demo-badge">Демо ·</Badge>}{isDemoItem(item) && " "}{categories[item.category]} · {colors[item.color]}</small><h3>{item.name}</h3>{profile && <Button variant="ghost" className="delete" disabled={busy} onClick={() => remove(item)} aria-label={`Удалить ${item.name}`}>Удалить</Button>}</div></AnimatedCard>)}</AnimatePresence></div>
    {!state.items.some(i => filter==='all'||i.category===filter) && <div className="empty"><h2>{filter==='all'?'В гардеробе пока нет вещей':`В категории «${categories[filter]}» пока нет вещей`}</h2><p>{filter==='all'?'Добавьте первую вещь. Для образа понадобятся верх, низ и обувь.':'Добавьте вещь в эту категорию, чтобы использовать её в подборе.'}</p><Button variant="outline" disabled={busy} onClick={() => openAdd(filter==='all'?'':filter)}>{filter==='all'?'Добавить первую вещь':addLabels[filter]}</Button></div>}</ContentTransition></>}
    <footer>
      <p>{profile ? 'Гардероб и избранное доступны в вашем аккаунте.' : 'Войдите, чтобы сохранять гардероб и избранное в аккаунте.'}</p>
      {!guestFavorites && <div className="profile-actions">
        {profile && <span>{profile.email}</span>}
        <Button data-profile-action variant="outline" disabled={busy} onClick={profile ? signOut : () => openLogin()}>{profile ? 'Выйти' : 'Войти'}</Button>
      </div>}
    </footer>
  </main>
  {login && <AuthLogin onClose={() => setLogin(null)} onLogin={enter} onRestoreFocus={restoreProfileFocus}/>}
  {transfer && <ProfileDialog title="Перенести гардероб"
    description={`Выбранные вещи, фотографии и избранное будут перенесены в аккаунт ${profile.email}.`}
    busy={busy} onClose={() => setTransfer(false)} onRestoreFocus={restoreProfileFocus}>
    <form onSubmit={transferWardrobe}>
      <div className="form-field">
        <Label htmlFor="transfer-source">Гардероб из этого браузера</Label>
        <NativeSelect id="transfer-source" value={sourceId} onChange={event => setSourceId(event.target.value)} required disabled={busy}>
          <NativeSelectOption value="" disabled hidden>Выберите гардероб</NativeSelectOption>
          {sources.map(source => <NativeSelectOption key={source.id} value={source.id}>{source.label} · вещей {source.wardrobe.items.length}</NativeSelectOption>)}
        </NativeSelect>
      </div>
      {transferError && <p className="field-error" role="alert">{transferError}</p>}
      <div className="actions">
        <Button type="button" variant="outline" disabled={busy} onClick={() => setTransfer(false)}>Позже</Button>
        <Button type="submit" className="primary" disabled={busy || !sourceId}>{busy ? 'Переносим…' : 'Перенести'}</Button>
      </div>
    </form>
  </ProfileDialog>}
  <AnimatePresence>{adding && <AddDialog key="add-dialog" returnFocus={addTrigger.current} initialCategory={adding.category} hint={adding.hint} onClose={() => setAdding(false)} onAdd={addItem}/>}</AnimatePresence></>;
}
createRoot(document.getElementById('root')).render(<MotionConfig reducedMotion="user" transition={{type:"tween",ease:"easeOut"}}><App/></MotionConfig>);
