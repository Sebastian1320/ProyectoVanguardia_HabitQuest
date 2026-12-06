import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { BarraXp, Icono } from './Gamificacion.jsx';
import './retos.css';

//Debe ser misma con con APP_TZ del backend (por defecto America/Tegucigalpa).
const ZONA = 'America/Tegucigalpa';
const fechaHoy = () => new Date().toLocaleDateString('en-CA', { timeZone: ZONA });
const horaAhora = () => new Date().toLocaleTimeString('en-GB', { timeZone: ZONA, hour: '2-digit', minute: '2-digit' });
function sumarDias(iso, dias) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return d.toLocaleDateString('en-CA');
}
const formularioInicial = () => ({
  titulo: '', descripcion: '', fecha_inicio: fechaHoy(), fecha_fin: sumarDias(fechaHoy(), 6),
  hora_habilitacion: '', puntos_base: 10
});
const errorText = e => (e instanceof Error ? e.message : 'No se pudo completar la operación');

function Campo({ label, ...props }) {
  return <label className="field"><span>{label}</span><input {...props} /></label>;
}

function botonDelReto(reto, completadoHoy) {
  if (completadoHoy) return { texto: 'Completado hoy ✓', bloqueado: true, hecho: true };
  if (reto.estado === 'programado') return { texto: `Desde ${reto.fecha_inicio}`, bloqueado: true };
  if (reto.estado === 'finalizado') return { texto: 'Finalizado', bloqueado: true };
  if (reto.hora_habilitacion && horaAhora() < reto.hora_habilitacion) return { texto: `Desde las ${reto.hora_habilitacion}`, bloqueado: true };
  return { texto: 'Cumplir hoy', bloqueado: false };
}

export default function Retos() {
  const [retos, setRetos] = useState([]);
  const [hechos, setHechos] = useState({});// retoId -> cumplimientos del usuario
  const [stats, setStats] = useState(null);
  const [form, setForm] = useState(formularioInicial);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [lista, est] = await Promise.all([api('/retos'), api('/usuarios/me/estadisticas')]);
      const individuales = lista.filter(r => r.modalidad === 'individual');
      const historiales = await Promise.all(individuales.map(r => api(`/retos/${r.id}/cumplimientos`).catch(() => [])));
      setRetos(individuales);
      setStats(est);
      setHechos(Object.fromEntries(individuales.map((r, i) => [r.id, historiales[i]])));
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
    if (!Number.isInteger(puntos) || puntos < 0 || puntos > 1000) { setFailure('Los puntos deben ser un número entero entre 0 y 1000.'); return; }
    setSaving(true);
    try {
      await api('/retos', { method: 'POST', body: JSON.stringify({
        titulo, descripcion: form.descripcion.trim() || null, modalidad: 'individual',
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
    setBusyId(reto.id); setFailure(''); setMessage('');
    try {
      const nivelPrevio = stats?.nivel ?? 1;
      const cumplimiento = await api(`/retos/${reto.id}/cumplimientos`, { method: 'POST', body: JSON.stringify({ fecha: fechaHoy() }) });
      setHechos(prev => ({ ...prev, [reto.id]: [cumplimiento, ...(prev[reto.id] || [])] }));
      const nuevas = await api('/usuarios/me/estadisticas').catch(() => null);
      if (nuevas) setStats(nuevas);
      const base = `¡Misión cumplida! +${cumplimiento.puntos_otorgados} XP`;
      setMessage(nuevas && nuevas.nivel > nivelPrevio ? `${base} · ¡Subiste al nivel ${nuevas.nivel}!` : base);
    } catch (e) { setFailure(errorText(e)); }
    finally { setBusyId(null); }
  }

  const hoy = fechaHoy();
  const cambiar = campo => e => setForm(v => ({ ...v, [campo]: e.target.value }));

  return <>
    {stats && <section className="panel rt-xp-panel" aria-label="Tu nivel">
      <span className="level-badge" aria-hidden="true">{stats.nivel}</span>
      <BarraXp stats={stats} />
    </section>}
    {failure && <p role="alert" className="notice error">{failure}</p>}
    {message && <p role="status" className={`notice ${message.includes('nivel') ? 'reward' : 'success'}`}>{message}</p>}

    <div className="main-grid">
      <section className="panel">
        <div className="panel-title"><h2>Mis retos</h2><span className="counter">{retos.length} registrados</span></div>
        {loading ? <p role="status" className="notice neutral">Cargando información...</p>
          : retos.length ? <ul className="habit-list">{retos.map(r => {
            const completadoHoy = (hechos[r.id] || []).some(c => c.fecha === hoy);
            const boton = botonDelReto(r, completadoHoy);
            const dias = (hechos[r.id] || []).length;
            return <li className="habit-row" key={r.id}>
              <Icono tipo="reto" />
              <div className="habit-description">
                <strong>{r.titulo}</strong>
                <small>{r.descripcion || 'Sin descripción'}</small>
                <span className="reto-meta">{r.fecha_inicio} → {r.fecha_fin} · {dias} {dias === 1 ? 'día cumplido' : 'días cumplidos'}</span>
              </div>
              <span className={`frequency estado-${r.estado}`}>{r.estado}</span>
              <span className="reto-xp">+{r.puntos_base} XP</span>
              <button type="button" className={`complete-btn${boton.hecho ? ' done' : ''}`}
                disabled={boton.bloqueado || busyId === r.id} onClick={() => cumplir(r)}
                aria-label={`${boton.texto}: ${r.titulo}`}>{busyId === r.id ? '...' : boton.texto}</button>
            </li>;
          })}</ul>
            : <div className="empty"><span className="empty-symbol" aria-hidden="true">＋</span><strong>Aún no tienes retos</strong><p>Crea tu primer reto con el formulario.</p></div>}
      </section>

      <section className="panel form-panel">
        <h2>Nuevo reto</h2>
        <p className="muted">Un reto individual dura varios días: cada día que lo cumples, ganas sus puntos.</p>
        <form onSubmit={crearReto} className="form-stack">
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