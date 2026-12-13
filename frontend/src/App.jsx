import React, { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import Retos from './Retos.jsx';
import Progreso from './Gamificacion.jsx';
import Grupos from './Grupos.jsx';
import { encabezado } from './vistasRetos.js';

const INITIAL_AUTH = { nombre: '', correo: '', contrasena: '' };
const INITIAL_HABIT = { nombre: '', descripcion: '', frecuencia: 'diaria' };

function VisualMark() {
  return <div className="visual-mark" aria-hidden="true"><span/><span/><span/><span/></div>;
}

function HabitIcon({ nombre = '' }) {
  const n = nombre.toLocaleLowerCase('es');
  const tipo = /agua|beber|hidrata/.test(n) ? 'agua' : /leer|libro|estudi/.test(n) ? 'libro' : /ejercicio|correr|entren|caminar|gym/.test(n) ? 'actividad' : /dormir|descans|sueño/.test(n) ? 'descanso' : 'meta';
  const trazos = {
    agua: <><path d="M12 3C10 6 6 10 6 14a6 6 0 0 0 12 0c0-4-4-8-6-11Z"/><path d="M9 15a3 3 0 0 0 3 3"/></>,
    libro: <><path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1m0-14c3-2 6-2 9-1v14c-3-1-6-1-9 1V6Z"/></>,
    actividad: <><path d="m4 17 5-5 3 3 7-8"/><path d="M15 7h4v4"/><path d="M3 21h18"/></>,
    descanso: <><path d="M19 16A8 8 0 0 1 8 5a8 8 0 1 0 11 11Z"/><path d="M18 4v4m-2-2h4"/></>,
    meta: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>
  };
  return <span className={`habit-icon habit-icon-${tipo}`} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{trazos[tipo]}</svg></span>;
}

function PasswordField({ label, value, onChange, autoComplete, minLength }) {
  const [visible, setVisible] = useState(false);
  return <label className="field"><span>{label}</span><div className="password-wrap">
    <input name="contrasena" type={visible ? 'text' : 'password'} value={value}
      onChange={onChange} autoComplete={autoComplete} minLength={minLength} maxLength={128}
      required placeholder="Tu contraseña" />
    <button className="password-toggle" type="button" aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
      aria-pressed={visible} onClick={() => setVisible(v => !v)}>{visible ? 'Ocultar' : 'Ver'}</button>
  </div></label>;
}

function Field({ label, ...props }) {
  return <label className="field"><span>{label}</span><input {...props} /></label>;
}

function errorText(error) { return error instanceof Error ? error.message : 'No se pudo completar la operación'; }

export default function App() {
  const [token, updateToken] = useState(getToken());
  const [view, setView] = useState('habitos');
  const [mode, setMode] = useState('login');
  const [auth, setAuth] = useState(INITIAL_AUTH);
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [habits, setHabits] = useState([]);
  const [habit, setHabit] = useState(INITIAL_HABIT);
  const [search, setSearch] = useState('');
  const [frequency, setFrequency] = useState('todas');
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [loadingData, setLoadingData] = useState(false);

  function switchMode(next) {
    setMode(next);
    setAuth({ ...INITIAL_AUTH });
    setFailure('');
    setMessage('');
  }

  function signOut() {
    setToken(null);
    updateToken(null);
    setUser(null); setStats(null); setHabits([]);
    setSearch(''); setFrequency('todas');
    setAuth({ ...INITIAL_AUTH }); setHabit({ ...INITIAL_HABIT }); setEditingId(null);
    setFailure(''); setMessage(''); setMode('login'); setView('habitos');
  }

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoadingData(true);
    Promise.allSettled([api('/usuarios/me'), api('/usuarios/me/estadisticas'), api('/habitos')])
      .then(([perfil, estadisticas, listaHabitos]) => {
        if (!active) return;
        if (perfil.status === 'fulfilled') setUser(perfil.value);
        else if (/401|autoriz|token|sesión/i.test(errorText(perfil.reason))) {
          signOut();
          return;
        }
        if (estadisticas.status === 'fulfilled') setStats(estadisticas.value);
        if (listaHabitos.status === 'fulfilled') setHabits(listaHabitos.value);

        const errores = [];
        if (perfil.status === 'rejected') errores.push('perfil');
        if (estadisticas.status === 'rejected') errores.push('estadísticas');
        if (listaHabitos.status === 'rejected') errores.push('hábitos');
        if (errores.length) setFailure(`No se pudo cargar: ${errores.join(', ')}. Comprueba las rutas en Swagger.`);
      })
      .finally(() => { if (active) setLoadingData(false); });
    return () => { active = false; };
    }, [token, view === 'perfil']); // se recarga al abrir el perfil para mostrar el XP al día

  async function submitAuth(event) {
    event.preventDefault();
    setFailure(''); setMessage('');
    const correo = auth.correo.trim().toLowerCase();
    if (!correo || !auth.contrasena || (mode === 'registro' && auth.nombre.trim().length < 2)) {
      setFailure('Completa los campos requeridos. El nombre necesita al menos 2 caracteres.'); return;
    }
    if (mode === 'registro' && auth.nombre.trim().length > 120) { setFailure('El nombre no debe superar los 120 caracteres.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) { setFailure('Ingresa un correo electrónico válido.'); return; }
    if (auth.contrasena.length > 128) { setFailure('La contraseña no debe superar los 128 caracteres.'); return; }
    if (mode === 'registro' && auth.contrasena.length < 8) {
      setFailure('La contraseña necesita al menos 8 caracteres.'); return;
    }
    setLoading(true);
    try {
      if (mode === 'registro') {
        await api('/auth/registro', {method:'POST', body:JSON.stringify({nombre:auth.nombre.trim(),correo,contrasena:auth.contrasena})});
        setAuth({ ...INITIAL_AUTH });
        setMode('login');
        setMessage('Cuenta creada. Ahora inicia sesión.');
      } else {
        const data = await api('/auth/login', {method:'POST',body:JSON.stringify({correo,contrasena:auth.contrasena})});
        setToken(data.access_token);
        updateToken(data.access_token);
        setAuth({ ...INITIAL_AUTH });
      }
    } catch (e) { setFailure(errorText(e)); }
    finally { setLoading(false); }
  }

  function startEdit(h) {
    setEditingId(h.id);
    setHabit({ nombre: h.nombre, descripcion: h.descripcion || '', frecuencia: h.frecuencia });
    setFailure(''); setMessage('');
  }

  function cancelEdit() {
    setEditingId(null); setHabit({ ...INITIAL_HABIT }); setFailure('');
  }

  async function saveHabit(event) {
    event.preventDefault(); setFailure(''); setMessage('');
    if (habit.nombre.trim().length < 3 || habit.nombre.trim().length > 120) { setFailure('El hábito debe contener entre 3 y 120 caracteres.'); return; }
    if (habit.descripcion.length > 500) { setFailure('La descripción no puede superar los 500 caracteres.'); return; }
    if (!['diaria', 'semanal'].includes(habit.frecuencia)) { setFailure('Elige una frecuencia válida.'); return; }
    setLoading(true);
    try {
      const payload = {nombre:habit.nombre.trim(), descripcion:habit.descripcion.trim() || null, frecuencia:habit.frecuencia};
      if (editingId !== null) {
        const updated = await api(`/habitos/${editingId}`, {method:'PATCH',body:JSON.stringify(payload)});
        setHabits(prev => prev.map(h => h.id === editingId ? updated : h));
        setMessage('Hábito actualizado correctamente.');
      } else {
        const item = await api('/habitos', {method:'POST',body:JSON.stringify(payload)});
        setHabits(prev => [item, ...prev]);
        setMessage('Hábito creado correctamente.');
      }
      setEditingId(null); setHabit({ ...INITIAL_HABIT });
    } catch (e) { setFailure(errorText(e)); }
    finally { setLoading(false); }
  }

  async function deleteHabit(id) {
    if (!window.confirm('¿Eliminar este hábito?')) return;
    setBusyId(id); setFailure(''); setMessage('');
    try {
      await api(`/habitos/${id}`, {method:'DELETE'});
      setHabits(prev => prev.filter(h => h.id !== id));
      if (editingId === id) cancelEdit();
      setMessage('Hábito eliminado.');
    } catch (e) { setFailure(errorText(e)); }
    finally { setBusyId(null); }
  }

  const filteredHabits = habits.filter(h =>
    (frequency === 'todas' || h.frecuencia === frequency) &&
    `${h.nombre} ${h.descripcion || ''}`.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')));
  const badges = (stats?.catalogo_insignias ?? []).filter(i => i.desbloqueada);

  if (!token) return (
    <main className="auth-shell">
      <section className="auth-brand">
        <span className="logo">HQ<span>.</span> HabitQuest</span>
        <div className="auth-intro"><div className="brand-art"><VisualMark/><span className="art-label">CONSTRUYE TU RUTINA</span></div><h1>Un hábito<br/>a la vez.</h1><p>Organiza tus hábitos y consulta tu progreso personal.</p><div className="brand-features"><span>01 · Organiza</span><span>02 · Construye</span><span>03 · Avanza</span></div></div>
        <small>HabitQuest · Plataforma de hábitos</small>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <div className="eyebrow">BIENVENIDO</div>
          <h2>{mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}</h2>
          <p className="muted">{mode === 'login' ? 'Ingresa con tu correo y contraseña.' : 'Registra tus datos para comenzar.'}</p>
          <div className="tabs"><button type="button" className={mode==='login'?'active':''} onClick={()=>switchMode('login')}>Ingresar</button><button type="button" className={mode==='registro'?'active':''} onClick={()=>switchMode('registro')}>Registrarse</button></div>
          {message && <p role="status" className="notice success">{message}</p>}
          {failure && <p role="alert" className="notice error">{failure}</p>}
          <form onSubmit={submitAuth} className="form-stack">
            {mode==='registro' && <Field label="Nombre completo" name="nombre" value={auth.nombre} onChange={e=>setAuth(v=>({...v,nombre:e.target.value}))} minLength={2} maxLength={120} required autoComplete="name" placeholder="Tu nombre" />}
            <Field label="Correo electrónico" name="correo" type="email" value={auth.correo} onChange={e=>setAuth(v=>({...v,correo:e.target.value}))} required autoComplete="email" placeholder="correo@ejemplo.com" />
            <PasswordField key={mode} label="Contraseña" value={auth.contrasena} onChange={e=>setAuth(v=>({...v,contrasena:e.target.value}))} minLength={mode==='registro'?8:undefined} autoComplete={mode==='registro'?'new-password':'current-password'} />
            <button className="primary full" disabled={loading}>{loading?'Procesando...':mode==='registro'?'Crear cuenta':'Ingresar'}</button>
          </form>
        </div>
      </section>
    </main>
  );

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="logo">HQ<span>.</span> HabitQuest</div>
      <div className="side-label">MI ESPACIO</div>
      <nav aria-label="Secciones de usuario">
        <button className={view==='habitos'?'selected':''} onClick={()=>{setView('habitos');setFailure('');setMessage('');}}>Mis hábitos</button>
        <button className={view==='retos'?'selected':''} onClick={()=>{setView('retos');setFailure('');setMessage('');}}>Mis retos</button>
        <button className={view==='progreso'?'selected':''} onClick={()=>{setView('progreso');setFailure('');setMessage('');}}>Mi progreso</button>
        <button className={view==='grupos'?'selected':''} onClick={()=>{setView('grupos');setFailure('');setMessage('');}}>Mis grupos</button>
        <button className={view==='perfil'?'selected':''} onClick={()=>{setView('perfil');setFailure('');setMessage('');}}>Mi perfil</button>
      </nav>
      <div className="side-bottom"><div className="side-note"><span className="note-marker">HQ / 01</span><strong>El progreso comienza con constancia.</strong></div><button className="logout" onClick={signOut}>Cerrar sesión</button></div>
    </aside>
    <div className="main-area">
      <header className="topbar"><span>HABITQUEST / {encabezado(view, user).barra}</span><span className="initial-avatar">{user?.nombre?.trim()?.charAt(0)?.toUpperCase() || '—'}</span></header>
      <main className="content">
        <div className="heading"><div><span className="eyebrow">TU ESPACIO PERSONAL</span><h1>{encabezado(view, user).titulo}</h1><p className="muted">{encabezado(view, user).subtitulo}</p></div></div>
        {failure && <p role="alert" className="notice error">{failure}</p>}
        {message && <p role="status" className="notice success">{message}</p>}
        {loadingData && <p role="status" className="notice neutral">Cargando información...</p>}
        {view==='grupos' ? <Grupos user={user} /> : view==='retos' ? <Retos /> : view==='progreso' ? <Progreso /> : view==='habitos' ? <div className="main-grid">
          <section className="panel"><div className="panel-title"><h2>Mis hábitos</h2><span className="counter">{filteredHabits.length} de {habits.length}</span></div>
            <div className="habit-filters">
              <Field label="Buscar hábitos" type="search" placeholder="Nombre o descripción" value={search} onChange={e=>setSearch(e.target.value)} />
              <label className="field"><span>Frecuencia</span><select value={frequency} onChange={e=>setFrequency(e.target.value)}><option value="todas">Todas</option><option value="diaria">Diaria</option><option value="semanal">Semanal</option></select></label>
            </div>
            {loadingData ? null : filteredHabits.length ? <ul className="habit-list">{filteredHabits.map(h=><li className="habit-row" key={h.id}><HabitIcon nombre={h.nombre} /><div className="habit-description"><strong>{h.nombre}</strong><small>{h.descripcion || 'Sin descripción'}</small></div><span className="frequency">{h.frecuencia}</span><button className="edit-text" type="button" disabled={loading || busyId===h.id} onClick={()=>startEdit(h)} aria-label={`Editar ${h.nombre}`}>Editar</button><button className="danger-text" type="button" disabled={busyId===h.id} onClick={()=>deleteHabit(h.id)} aria-label={`Eliminar ${h.nombre}`}>{busyId===h.id?'...':'Eliminar'}</button></li>)}</ul> : <div className="empty"><span className="empty-symbol" aria-hidden="true">＋</span><strong>{habits.length ? 'No encontramos hábitos' : 'Tu lista está vacía'}</strong><p>{habits.length ? 'Prueba con otra búsqueda o frecuencia.' : 'Agrega tu primer hábito con el formulario.'}</p></div>}
          </section>
          <section className="panel form-panel habit-create"><div className="habit-create-heading"><HabitIcon nombre={habit.nombre}/><div><span className="eyebrow">CONSTRUYE TU RUTINA</span><h2>{editingId !== null ? 'Editar hábito' : 'Nuevo hábito'}</h2></div></div><p className="muted">{editingId !== null ? 'Modifica los datos del hábito seleccionado.' : 'Define el hábito que deseas organizar.'}</p><form onSubmit={saveHabit} className="form-stack"><Field label="Nombre del hábito" value={habit.nombre} onChange={e=>setHabit(v=>({...v,nombre:e.target.value}))} minLength={3} maxLength={120} required placeholder="Ej. Leer 20 minutos"/><label className="field"><span>Descripción (opcional)</span><textarea value={habit.descripcion} maxLength={500} rows={3} onChange={e=>setHabit(v=>({...v,descripcion:e.target.value}))} placeholder="Escribe una breve descripción"/></label><fieldset className="habit-frequency"><legend>Frecuencia</legend><div>{['diaria','semanal'].map(f=><label key={f} className={habit.frecuencia===f?'active':''}><input type="radio" name="frecuencia" value={f} checked={habit.frecuencia===f} onChange={()=>setHabit(v=>({...v,frecuencia:f}))}/><span><strong>{f==='diaria'?'Diaria':'Semanal'}</strong><small>{f==='diaria'?'Cada día':'Cada semana'}</small></span></label>)}</div></fieldset><button className="primary full" disabled={loading}>{loading?'Guardando...':editingId !== null?'Guardar cambios':'Guardar hábito'}</button>{editingId !== null && <button className="secondary full" type="button" onClick={cancelEdit} disabled={loading}>Cancelar edición</button>}</form></section>
        </div> : <div className="profile-grid"><section className="panel profile-card"><span className="profile-avatar">{user?.nombre?.trim()?.charAt(0)?.toUpperCase() || '—'}</span><h2>{user?.nombre || 'Cargando perfil...'}</h2><p>{user?.correo}</p><span className="frequency profile-title">Nivel {stats?.nivel ?? user?.nivel ?? 1} · {stats?.titulo_nivel ?? 'Novato'}</span>
          <div className="profile-badges"><h3>Mis insignias</h3>{badges.length ? <ul>{badges.slice(0,3).map(b=><li key={b.nombre} title={b.descripcion}><span aria-hidden="true">{b.icono}</span><small>{b.nombre}</small></li>)}</ul> : <p className="muted">{loadingData ? 'Cargando insignias...' : 'Completa retos para ganar tus primeras insignias.'}</p>}
          <button type="button" className="secondary full" onClick={()=>{setView('progreso');setFailure('');setMessage('');}}>Ver catálogo de insignias ({badges.length}/{stats?.catalogo_insignias?.length ?? 0})</button></div></section><section className="panel"><h2>Mis estadísticas</h2><div className="stats-list"><div><span>XP acumulada</span><strong>{stats?.xp_total ?? user?.xp ?? 0}</strong></div><div><span>Nivel</span><strong>{stats?.nivel ?? user?.nivel ?? 1}</strong></div><div><span>Racha de días</span><strong>{stats?.racha_dias ?? 0}</strong></div><div><span>Retos completados</span><strong>{stats?.retos_completados ?? 0}</strong></div></div><p className="muted stat-foot">Completa tus retos para ganar experiencia, desbloquear recompensas y aumentar tu nivel.</p></section></div>}
      </main>
    </div>
  </div>;
}
