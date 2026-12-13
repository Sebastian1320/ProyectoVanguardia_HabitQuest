import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { Icono, TarjetasResumen, plural } from './Gamificacion.jsx';
import './retos.css';

// Debe coincidir con APP_TZ del backend (por defecto America/Tegucigalpa).
const ZONA = 'America/Tegucigalpa';
const fechaHoy = () => new Date().toLocaleDateString('en-CA', { timeZone: ZONA });
const horaAhora = () => new Date().toLocaleTimeString('en-GB', { timeZone: ZONA, hour: '2-digit', minute: '2-digit' });
const aFecha = iso => new Date(`${iso}T12:00:00`);
function sumarDias(iso, dias) {
  const d = aFecha(iso);
  d.setDate(d.getDate() + dias);
  return d.toLocaleDateString('en-CA');
}
function fechaCorta(iso) {
  const f = aFecha(iso);
  const opciones = { day: 'numeric', month: 'short' };
  if (f.getFullYear() !== aFecha(fechaHoy()).getFullYear()) opciones.year = 'numeric';
  return f.toLocaleDateString('es', opciones).replace(/\./g, '');
}
const diasEntre = (inicio, fin) => Math.round((aFecha(fin) - aFecha(inicio)) / 86400000) + 1;

const formularioInicial = () => ({
  titulo: '', descripcion: '', fecha_inicio: fechaHoy(), fecha_fin: sumarDias(fechaHoy(), 6),
  hora_habilitacion: '', puntos_base: 10, modalidad: 'individual', grupo_id: ''
});
const errorText = e => (e instanceof Error ? e.message : 'No se pudo completar la operación');

function Campo({ label, ...props }) {
  return <label className="field"><span>{label}</span><input {...props} /></label>;
}

const iniciales = nombre => nombre.split(' ').filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('');

function PanelEquipo({ progreso, yoId }) {
  if (!progreso) return null;
  const completo = progreso.total_miembros > 0 && progreso.cumplieron_hoy === progreso.total_miembros;
  const porcentaje = progreso.total_miembros ? Math.round((progreso.cumplieron_hoy / progreso.total_miembros) * 100) : 0;
  return <div className={`equipo${completo ? ' completo' : ''}`}>
    <div className="equipo-cabecera">
      <span>👥 {progreso.grupo_nombre}</span>
      <span>{progreso.cumplieron_hoy} de {progreso.total_miembros} cumplieron hoy</span>
    </div>
    <ul className="equipo-miembros" aria-label="Miembros del equipo">{progreso.miembros.map(m =>
      <li key={m.usuario_id} className={`${m.cumplio_hoy ? 'hecho' : ''}${m.usuario_id === yoId ? ' yo' : ''}`}
        title={`${m.nombre}${m.usuario_id === yoId ? ' (tú)' : ''}: ${m.cumplio_hoy ? 'ya cumplió hoy' : 'falta por cumplir'}`}>
        <span className="equipo-avatar" aria-hidden="true">{iniciales(m.nombre)}{m.cumplio_hoy && <b>✓</b>}</span>
        <span className="equipo-nombre">{m.usuario_id === yoId ? 'Tú' : m.nombre.split(' ')[0]}</span>
        <span className="sr-only">{m.cumplio_hoy ? 'ya cumplió hoy' : 'falta por cumplir'}</span>
      </li>)}</ul>
    <div className="equipo-barra" role="progressbar" aria-label="Miembros que cumplieron hoy"
      aria-valuemin={0} aria-valuemax={progreso.total_miembros} aria-valuenow={progreso.cumplieron_hoy}><span style={{ width: `${porcentaje}%` }} /></div>
    <span className="reto-meta">🔥 Racha del grupo: {progreso.racha_grupo} {plural(progreso.racha_grupo, 'día', 'días')} · mejor: {progreso.racha_grupo_maxima}</span>
  </div>;
}

function botonDelReto(reto, completadoHoy) {
  if (completadoHoy) return { texto: 'Completado hoy ✓', bloqueado: true, hecho: true };
  if (reto.estado === 'programado') return { texto: `Desde ${fechaCorta(reto.fecha_inicio)}`, bloqueado: true };
  if (reto.estado === 'finalizado') return { texto: 'Finalizado', bloqueado: true };
  if (reto.hora_habilitacion && horaAhora() < reto.hora_habilitacion) return { texto: `Desde las ${reto.hora_habilitacion}`, bloqueado: true };
  return { texto: 'Cumplir hoy', bloqueado: false };
}

// Compara las estadísticas de antes y después para avisar de subida de nivel y premios nuevos.
function armarCelebracion(xp, antes, despues) {
  const celebracion = { xp, nivel: null, titulo: null, premios: [] };
  if (!despues) return celebracion;
  if (antes && despues.nivel > antes.nivel) { celebracion.nivel = despues.nivel; celebracion.titulo = despues.titulo_nivel; }
  const yaTenia = new Set([...(antes?.catalogo_insignias ?? []), ...(antes?.catalogo_recompensas ?? [])]
    .filter(x => x.desbloqueada).map(x => x.nombre));
  celebracion.premios = [
    ...(despues.catalogo_insignias ?? []).map(x => ({ ...x, tipo: 'Insignia' })),
    ...(despues.catalogo_recompensas ?? []).map(x => ({ ...x, tipo: 'Recompensa' }))
  ].filter(x => x.desbloqueada && !yaTenia.has(x.nombre));
  return celebracion;
}

export default function Retos() {
  const [retos, setRetos] = useState([]);
  const [hechos, setHechos] = useState({});      // retoId -> cumplimientos del usuario
  const [stats, setStats] = useState(null);
  const [misGrupos, setMisGrupos] = useState([]);
  const [progresos, setProgresos] = useState({});   // retoId -> progreso del equipo
  const [form, setForm] = useState(formularioInicial);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [celebracion, setCelebracion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [lista, est, grupos] = await Promise.all([api('/retos'), api('/usuarios/me/estadisticas'), api('/grupos').catch(() => [])]);
      const [historiales, equipos] = await Promise.all([
        Promise.all(lista.map(r => api(`/retos/${r.id}/cumplimientos`).catch(() => []))),
        Promise.all(lista.map(r => (r.modalidad === 'grupal' ? api(`/retos/${r.id}/progreso-grupal`).catch(() => null) : null)))
      ]);
      setRetos(lista);
      setStats(est);
      setMisGrupos(grupos.filter(g => g.miembros.includes(est.usuario_id)));
      setHechos(Object.fromEntries(lista.map((r, i) => [r.id, historiales[i]])));
      setProgresos(Object.fromEntries(lista.map((r, i) => [r.id, equipos[i]])));
    } catch (e) {
      setFailure(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  async function crearReto(event) {
    event.preventDefault(); setFailure(''); setMessage('');
    const titulo = form.titulo.trim();
    const puntos = Number(form.puntos_base);
    if (titulo.length < 3 || titulo.length > 120) { setFailure('El título debe contener entre 3 y 120 caracteres.'); return; }
    if (form.descripcion.length > 500) { setFailure('La descripción no puede superar los 500 caracteres.'); return; }
    if (!form.fecha_inicio || !form.fecha_fin) { setFailure('Elige la fecha de inicio y la fecha de fin.'); return; }
    if (form.fecha_fin < form.fecha_inicio) { setFailure('La fecha de fin no puede ser anterior a la de inicio.'); return; }
    if (form.modalidad === 'grupal' && !form.grupo_id) { setFailure('Elige el grupo al que pertenece el reto.'); return; }
    if (!Number.isInteger(puntos) || puntos < 0 || puntos > 1000) { setFailure('Los puntos deben ser un número entero entre 0 y 1000.'); return; }
    setSaving(true);
    try {
      await api('/retos', { method: 'POST', body: JSON.stringify({
        titulo, descripcion: form.descripcion.trim() || null, modalidad: form.modalidad,
        grupo_id: form.modalidad === 'grupal' ? Number(form.grupo_id) : null,
        fecha_inicio: form.fecha_inicio, fecha_fin: form.fecha_fin,
        hora_habilitacion: form.hora_habilitacion || null, puntos_base: puntos
      }) });
      setForm(formularioInicial());
      setMessage('Reto creado correctamente.');
      await cargar();
    } catch (e) { setFailure(errorText(e)); }
    finally { setSaving(false); }
  }

  async function cumplir(reto) {
    setBusyId(reto.id); setFailure(''); setMessage(''); setCelebracion(null);
    try {
      const antes = stats;
      const cumplimiento = await api(`/retos/${reto.id}/cumplimientos`, { method: 'POST', body: JSON.stringify({ fecha: fechaHoy() }) });
      setHechos(prev => ({ ...prev, [reto.id]: [cumplimiento, ...(prev[reto.id] || [])] }));
      const nuevas = await api('/usuarios/me/estadisticas').catch(() => null);
      if (nuevas) setStats(nuevas);
      const celebr = armarCelebracion(cumplimiento.puntos_otorgados, antes, nuevas);
      if (reto.modalidad === 'grupal') {
        const equipo = await api(`/retos/${reto.id}/progreso-grupal`).catch(() => null);
        if (equipo) {
          setProgresos(prev => ({ ...prev, [reto.id]: equipo }));
          celebr.equipo = equipo.total_miembros > 1 && equipo.cumplieron_hoy === equipo.total_miembros;
        }
      }
      setCelebracion(celebr);
    } catch (e) { setFailure(errorText(e)); }
    finally { setBusyId(null); }
  }

  const hoy = fechaHoy();
  const cambiar = campo => e => setForm(v => ({ ...v, [campo]: e.target.value }));
  const cumplidoHoy = r => (hechos[r.id] || []).some(c => c.fecha === hoy);
  const activos = retos.filter(r => r.estado === 'activo');
  const misiones = { hechas: activos.filter(cumplidoHoy).length, total: activos.length };

  return <>
    {stats && <TarjetasResumen stats={stats} misiones={misiones} />}
    {failure && <p role="alert" className="notice error">{failure}</p>}
    {message && <p role="status" className="notice success">{message}</p>}
    {celebracion && <section role="status" className="celebracion">
      <span className="celebracion-emoji" aria-hidden="true">{celebracion.nivel ? '🏆' : '🎉'}</span>
      <div>
        <h3>¡Misión cumplida! +{celebracion.xp} XP</h3>
        {celebracion.equipo && <p>🙌 ¡Todo el equipo cumplió hoy!</p>}
        {celebracion.nivel && <p>¡Subiste al nivel {celebracion.nivel} · {celebracion.titulo}!</p>}
        {celebracion.premios.length > 0 && <ul>{celebracion.premios.map(p =>
          <li key={p.nombre}><span aria-hidden="true">{p.icono}</span> {p.tipo} nueva: {p.nombre}</li>)}</ul>}
      </div>
      <button type="button" className="celebracion-cerrar" aria-label="Cerrar mensaje" onClick={() => setCelebracion(null)}>×</button>
    </section>}

    <div className="main-grid">
      <section className="panel">
        <div className="panel-title"><h2>Mis retos</h2><span className="counter">{retos.length} registrados</span></div>
        {loading ? <p role="status" className="notice neutral">Cargando información...</p>
          : retos.length ? <ul className="habit-list">{retos.map(r => {
            const completadoHoy = cumplidoHoy(r);
            const boton = botonDelReto(r, completadoHoy);
            const dias = (hechos[r.id] || []).length;
            const totalDias = diasEntre(r.fecha_inicio, r.fecha_fin);
            const porcentaje = Math.min(100, Math.round((dias / totalDias) * 100));
            return <li className={`habit-row reto-card reto-${completadoHoy ? 'hecho' : r.estado}`} key={r.id}>
              <Icono tipo="reto" />
              <div className="habit-description">
                <strong>{r.titulo}</strong>
                {r.descripcion && <small>{r.descripcion}</small>}
                <span className="reto-meta">{fechaCorta(r.fecha_inicio)} → {fechaCorta(r.fecha_fin)}{r.hora_habilitacion ? ` · ⏰ desde las ${r.hora_habilitacion}` : ''}</span>
                <span className="reto-progreso" role="progressbar" aria-label={`Días cumplidos de ${r.titulo}`}
                  aria-valuemin={0} aria-valuemax={totalDias} aria-valuenow={dias}><span style={{ width: `${porcentaje}%` }} /></span>
                <span className="reto-meta">{dias} de {totalDias} {plural(totalDias, 'día cumplido', 'días cumplidos')}</span>
              </div>
              {r.modalidad === 'grupal' && <span className="frequency grupal">grupal</span>}
              <span className={`frequency estado-${r.estado}`}>{r.estado}</span>
              <span className="reto-xp">+{r.puntos_base} XP</span>
              <button type="button" className={`complete-btn${boton.hecho ? ' done' : ''}`}
                disabled={boton.bloqueado || busyId === r.id} onClick={() => cumplir(r)}
                aria-label={`${boton.texto}: ${r.titulo}`}>{busyId === r.id ? '...' : boton.texto}</button>
              {r.modalidad === 'grupal' && <PanelEquipo progreso={progresos[r.id]} yoId={stats?.usuario_id} />}
            </li>;
          })}</ul>
            : <div className="empty"><span className="empty-symbol" aria-hidden="true">＋</span><strong>Aún no tienes retos</strong><p>Crea tu primer reto con el formulario.</p></div>}
      </section>

      <section className="panel form-panel">
        <h2>Nuevo reto</h2>
        <p className="muted">Un reto dura varios días: cada día que lo cumples, ganas sus puntos. En uno grupal, todo tu equipo lo cumple y suma a la racha del grupo.</p>
        <form onSubmit={crearReto} className="form-stack">
          <div className="form-row">
            <label className="field"><span>Tipo de reto</span>
              <select value={form.modalidad} onChange={cambiar('modalidad')}>
                <option value="individual">Individual</option>
                <option value="grupal" disabled={!misGrupos.length}>Grupal{misGrupos.length ? '' : ' (únete a un grupo primero)'}</option>
              </select></label>
            {form.modalidad === 'grupal' && <label className="field"><span>Grupo</span>
              <select value={form.grupo_id} onChange={cambiar('grupo_id')} required>
                <option value="">Elige un grupo</option>
                {misGrupos.map(g => <option key={g.id} value={g.id}>{g.nombre}</option>)}
              </select></label>}
          </div>
          <Campo label="Título del reto" value={form.titulo} onChange={cambiar('titulo')} minLength={3} maxLength={120} required placeholder="Ej. Despertarse temprano" />
          <label className="field"><span>Descripción (opcional)</span><textarea value={form.descripcion} maxLength={500} rows={3} onChange={cambiar('descripcion')} placeholder="Escribe una breve descripción" /></label>
          <div className="form-row">
            <Campo label="Fecha de inicio" type="date" value={form.fecha_inicio} onChange={cambiar('fecha_inicio')} required />
            <Campo label="Fecha de fin" type="date" value={form.fecha_fin} min={form.fecha_inicio} onChange={cambiar('fecha_fin')} required />
          </div>
          <div className="form-row">
            <Campo label="Puntos por día (XP)" type="number" min={0} max={1000} step={1} value={form.puntos_base} onChange={cambiar('puntos_base')} required />
            <Campo label="Hora desde la que se puede cumplir (opcional)" type="time" value={form.hora_habilitacion} onChange={cambiar('hora_habilitacion')} />
          </div>
          <button className="primary full" disabled={saving}>{saving ? 'Guardando...' : 'Crear reto'}</button>
        </form>
      </section>
    </div>
  </>;
}