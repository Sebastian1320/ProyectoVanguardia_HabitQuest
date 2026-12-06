import React, { useEffect, useState } from 'react';
import { api } from './api.js';
import './retos.css';

const ICONOS = {
  reto: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
  insignia: <><circle cx="12" cy="9" r="5"/><path d="m9 13-2 8 5-3 5 3-2-8"/></>,
  recompensa: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>
};
const COLORES = { reto: 'meta', insignia: 'actividad', recompensa: 'libro' };

export function Icono({ tipo }) {
  return <span className={`habit-icon habit-icon-${COLORES[tipo]}`} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONOS[tipo]}</svg>
  </span>;
}

export function BarraXp({ stats }) {
  const total = stats.xp_para_siguiente || 100;
  const actual = stats.xp_nivel_actual ?? 0;
  const porcentaje = Math.min(100, Math.round((actual / total) * 100));
  return <div className="xp-bar-wrap">
    <div className="xp-bar-head">
      <span className="xp-level">Nivel {stats.nivel}</span>
      <span className="muted">{actual} / {total} XP para el nivel {stats.nivel + 1}</span>
    </div>
    <div className="xp-bar" role="progressbar" aria-label="Progreso hacia el siguiente nivel"
      aria-valuemin={0} aria-valuemax={total} aria-valuenow={actual}><span style={{ width: `${porcentaje}%` }} /></div>
  </div>;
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

  const insignias = stats.insignias ?? [];
  const recompensas = stats.recompensas ?? [];

  return <div className="main-grid">
    <section className="panel">
      <div className="rt-level-head">
        <span className="level-badge" aria-hidden="true">{stats.nivel}</span>
        <div><span className="eyebrow">TU NIVEL</span><h2>Nivel {stats.nivel}</h2></div>
      </div>
      <BarraXp stats={stats} />
      <div className="stats-list rt-gap">
        <div><span>XP acumulada</span><strong>{stats.xp_total}</strong></div>
        <div><span>Racha actual (días)</span><strong>{stats.racha_dias}</strong></div>
        <div><span>Mejor racha (días)</span><strong>{stats.racha_maxima ?? 0}</strong></div>
        <div><span>Retos completados</span><strong>{stats.retos_completados}</strong></div>
      </div>
      <p className="muted stat-foot">Cada reto cumplido suma XP. Cada 100 XP subes un nivel.</p>
    </section>

    <div className="rt-stack">
      <section className="panel">
        <div className="panel-title"><h2>Insignias</h2><span className="counter">{insignias.length} {insignias.length === 1 ? 'ganada' : 'ganadas'}</span></div>
        {insignias.length ? <ul className="habit-list">{insignias.map(nombre =>
          <li className="habit-row" key={nombre}><Icono tipo="insignia" /><div className="habit-description"><strong>{nombre}</strong></div></li>)}</ul>
          : <div className="empty"><span className="empty-symbol" aria-hidden="true">★</span><strong>Aún no tienes insignias</strong><p>Cumple tu primer reto para ganar la primera.</p></div>}
      </section>

      <section className="panel">
        <div className="panel-title"><h2>Recompensas</h2><span className="counter">{recompensas.length} {recompensas.length === 1 ? 'desbloqueada' : 'desbloqueadas'}</span></div>
        {recompensas.length ? <ul className="habit-list">{recompensas.map(nombre =>
          <li className="habit-row" key={nombre}><Icono tipo="recompensa" /><div className="habit-description"><strong>{nombre}</strong><small>Desbloqueada por tu nivel</small></div><span className="frequency">nivel {stats.nivel}</span></li>)}</ul>
          : <div className="empty"><span className="empty-symbol" aria-hidden="true">★</span><strong>Sin recompensas todavía</strong><p>La primera se desbloquea al llegar al nivel 2.</p></div>}
      </section>
    </div>
  </div>;
}