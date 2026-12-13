import React, { useEffect, useState } from 'react';
import { api } from './api.js';
import './retos.css';

const ICONOS = {
  reto: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
  insignia: <><circle cx="12" cy="9" r="5"/><path d="m9 13-2 8 5-3 5 3-2-8"/></>,
  recompensa: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>
};
const COLORES = { reto: 'meta', insignia: 'actividad', recompensa: 'libro' };

export const plural = (n, uno, varios) => (n === 1 ? uno : varios);

export function Icono({ tipo }) {
  return <span className={`habit-icon habit-icon-${COLORES[tipo]}`} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONOS[tipo]}</svg>
  </span>;
}

export function Anillo({ valor, total }) {
  const radio = 30;
  const circunferencia = 2 * Math.PI * radio;
  const fraccion = total > 0 ? Math.min(1, valor / total) : 0;
  return <svg className="ring" viewBox="0 0 76 76" role="img" aria-label={`${valor} de ${total} misiones de hoy`}>
    <circle className="ring-track" cx="38" cy="38" r={radio} />
    <circle className="ring-fill" cx="38" cy="38" r={radio} strokeDasharray={circunferencia}
      strokeDashoffset={circunferencia * (1 - fraccion)} transform="rotate(-90 38 38)" />
    <text className="ring-text" x="38" y="43" textAnchor="middle">{Math.round(fraccion * 100)}%</text>
  </svg>;
}

function textoXp(stats) {
  const total = stats.xp_para_siguiente || 100;
  const actual = stats.xp_nivel_actual ?? 0;
  if (actual === 0 && stats.xp_total > 0) return `¡Nivel nuevo! Faltan ${total} XP para el nivel ${stats.nivel + 1}`;
  return `${actual} / ${total} XP para el nivel ${stats.nivel + 1}`;
}

// Fila de tarjetas de resumen. Si recibe `misiones` muestra el anillo de misiones de hoy;
// si no, muestra la XP acumulada (así se reutiliza en Retos y en Progreso).
export function TarjetasResumen({ stats, misiones }) {
  const insignias = stats.catalogo_insignias ?? [];
  const ganadas = insignias.filter(i => i.desbloqueada).length;
  const total = stats.xp_para_siguiente || 100;
  const porcentaje = Math.min(100, Math.round(((stats.xp_nivel_actual ?? 0) / total) * 100));
  const faltan = misiones ? misiones.total - misiones.hechas : 0;

  return <section className="rt-summary" aria-label="Resumen de tu progreso">
    {misiones ? <article className="panel rt-card">
      <Anillo valor={misiones.hechas} total={misiones.total} />
      <div>
        <span className="rt-card-label">MISIONES DE HOY</span>
        <strong className="rt-card-value">{misiones.hechas}/{misiones.total}</strong>
        <small>{misiones.total === 0 ? 'No tienes retos activos' : faltan === 0 ? '¡Todo listo por hoy! 🎉' : `Te ${plural(faltan, 'falta', 'faltan')} ${faltan} por cumplir`}</small>
      </div>
    </article> : <article className="panel rt-card">
      <span className="rt-card-emoji" aria-hidden="true">⭐</span>
      <div>
        <span className="rt-card-label">XP ACUMULADA</span>
        <strong className="rt-card-value">{stats.xp_total}</strong>
        <small>{stats.retos_completados} {plural(stats.retos_completados, 'reto completado', 'retos completados')}</small>
      </div>
    </article>}

    <article className="panel rt-card">
      <span className="level-badge" aria-hidden="true">{stats.nivel}</span>
      <div>
        <span className="rt-card-label">NIVEL {stats.nivel}</span>
        <strong className="rt-card-value">{stats.titulo_nivel ?? 'Novato'}</strong>
        <div className="xp-bar mini" role="progressbar" aria-label="Progreso hacia el siguiente nivel"
          aria-valuemin={0} aria-valuemax={total} aria-valuenow={stats.xp_nivel_actual ?? 0}><span style={{ width: `${porcentaje}%` }} /></div>
        <small>{textoXp(stats)}</small>
      </div>
    </article>

    <article className="panel rt-card">
      <span className="rt-card-emoji" aria-hidden="true">🔥</span>
      <div>
        <span className="rt-card-label">RACHA</span>
        <strong className="rt-card-value">{stats.racha_dias} {plural(stats.racha_dias, 'día', 'días')}</strong>
        <small>Mejor racha: {stats.racha_maxima ?? 0} {plural(stats.racha_maxima ?? 0, 'día', 'días')}</small>
      </div>
    </article>

    <article className="panel rt-card">
      <span className="rt-card-emoji" aria-hidden="true">🏅</span>
      <div>
        <span className="rt-card-label">INSIGNIAS</span>
        <strong className="rt-card-value">{ganadas}/{insignias.length}</strong>
        <small>{ganadas === insignias.length && insignias.length > 0 ? '¡Las tienes todas!' : `${insignias.length - ganadas} por ganar`}</small>
      </div>
    </article>
  </section>;
}

export default function Progreso() {
  const [stats, setStats] = useState(null);
  const [failure, setFailure] = useState('');

  useEffect(() => {
    let active = true;
    api('/usuarios/me/estadisticas')
      .then(data => { if (active) setStats(data); })
      .catch(e => { if (active) setFailure(e instanceof Error ? e.message : 'No se pudo cargar tu progreso'); });
    return () => { active = false; };
  }, []);

  if (failure) return <p role="alert" className="notice error">{failure}</p>;
  if (!stats) return <p role="status" className="notice neutral">Cargando información...</p>;

  const insignias = stats.catalogo_insignias ?? [];
  const recompensas = stats.catalogo_recompensas ?? [];
  const ganadas = insignias.filter(i => i.desbloqueada).length;
  const desbloqueadas = recompensas.filter(r => r.desbloqueada).length;
  const siguiente = recompensas.find(r => !r.desbloqueada);
  const nivelesFaltantes = siguiente ? siguiente.nivel - stats.nivel : 0;

  return <>
    <TarjetasResumen stats={stats} />
    <div className="main-grid">
      <section className="panel">
        <div className="panel-title"><h2>Insignias</h2><span className="counter">{ganadas}/{insignias.length} ganadas</span></div>
        {insignias.length ? <ul className="insignia-grid">{insignias.map(i =>
          <li className={`insignia-card ${i.desbloqueada ? 'ganada' : 'bloqueada'}`} key={i.nombre}>
            <span className="insignia-icono" aria-hidden="true">{i.icono}</span>
            <div><strong>{i.nombre}</strong><small>{i.descripcion}</small></div>
            <span className="tag">{i.desbloqueada ? 'Ganada' : 'Bloqueada'}</span>
          </li>)}</ul>
          : <div className="empty"><span className="empty-symbol" aria-hidden="true">★</span><strong>Aún no hay insignias para mostrar</strong><p>Cumple retos para empezar a ganarlas.</p></div>}
      </section>

      <section className="panel">
        <div className="panel-title"><h2>Recompensas</h2><span className="counter">{desbloqueadas}/{recompensas.length} desbloqueadas</span></div>
        {siguiente && <p className="rt-siguiente">Siguiente: <strong>{siguiente.icono} {siguiente.nombre}</strong> en el nivel {siguiente.nivel}. Te {plural(nivelesFaltantes, 'falta', 'faltan')} {nivelesFaltantes} {plural(nivelesFaltantes, 'nivel', 'niveles')}.</p>}
        {recompensas.length ? <ul className="habit-list">{recompensas.map(r =>
          <li className={`habit-row reto-reward ${r.desbloqueada ? 'desbloqueada' : 'bloqueada'}`} key={r.nombre}>
            <span className="habit-icon" aria-hidden="true">{r.icono}</span>
            <div className="habit-description"><strong>{r.nombre}</strong><small>{r.desbloqueada ? 'Desbloqueada' : `Se desbloquea en el nivel ${r.nivel}`}</small></div>
            <span className="frequency">nivel {r.nivel}</span>
          </li>)}</ul>
          : <div className="empty"><span className="empty-symbol" aria-hidden="true">★</span><strong>Sin recompensas todavía</strong><p>La primera se desbloquea al llegar al nivel 2.</p></div>}
      </section>
    </div>
  </>;
}