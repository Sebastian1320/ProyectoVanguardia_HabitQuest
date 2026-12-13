import React, { useEffect, useState } from 'react';
import { api } from './api.js';

const GRUPO_INICIAL = { nombre: '', descripcion: '', visibilidad: 'publico' };
const PERIODOS = [
  ['semanal', 'Esta semana'],
  ['mensual', 'Este mes'],
  ['general', 'Histórico']
];

function errorText(error) {
  return error instanceof Error ? error.message : 'No se pudo completar la operación';
}

export default function Grupos({ user }) {
  const [groups, setGroups] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [members, setMembers] = useState([]);
  const [ranking, setRanking] = useState(null);
  const [canViewRanking, setCanViewRanking] = useState(false);
  const [period, setPeriod] = useState('semanal');
  const [groupFilter, setGroupFilter] = useState('todos');
  const [groupSearch, setGroupSearch] = useState('');
  const [form, setForm] = useState(GRUPO_INICIAL);
  const [privateInvite, setPrivateInvite] = useState({ grupo_id: '', codigo_invitacion: '' });
  const [failure, setFailure] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [joiningId, setJoiningId] = useState(null);

  async function loadGroups(preferredId = null) {
    try {
      const result = await api('/grupos');
      setGroups(result);
      setSelectedId(current => {
        if (preferredId && result.some(group => group.id === preferredId)) return preferredId;
        if (current && result.some(group => group.id === current)) return current;
        return result[0]?.id ?? null;
      });
    } catch (error) {
      setFailure(errorText(error));
    }
  }

  useEffect(() => {
    loadGroups();
  }, []);

  useEffect(() => {
    if (selectedId === null) {
      setMembers([]);
      setRanking(null);
      setCanViewRanking(false);
      return undefined;
    }
    let active = true;
    const selectedGroup = groups.find(group => group.id === selectedId);
    const isMember = Boolean(user && selectedGroup?.miembros.includes(user.id));
    setLoadingDetails(true);
    setCanViewRanking(isMember);
    Promise.all([
      api(`/grupos/${selectedId}/miembros`),
      isMember ? api(`/grupos/${selectedId}/ranking?periodo=${period}`) : Promise.resolve(null)
    ]).then(([memberList, groupRanking]) => {
      if (!active) return;
      setMembers(memberList);
      setRanking(groupRanking);
      setFailure('');
    }).catch(error => {
      if (active) setFailure(errorText(error));
    }).finally(() => {
      if (active) setLoadingDetails(false);
    });
    return () => { active = false; };
  }, [selectedId, period, groups, user]);

  async function createGroup(event) {
    event.preventDefault();
    setFailure('');
    setMessage('');
    setLoading(true);
    try {
      const group = await api('/grupos', {
        method: 'POST',
        body: JSON.stringify({
          nombre: form.nombre.trim(),
          descripcion: form.descripcion.trim() || null,
          visibilidad: form.visibilidad
        })
      });
      setGroups(current => [group, ...current.filter(item => item.id !== group.id)]);
      setSelectedId(group.id);
      setForm(GRUPO_INICIAL);
      setMessage('Grupo creado. Ya formas parte de él.');
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setLoading(false);
    }
  }

  async function joinGroup(group) {
    setFailure('');
    setMessage('');
    setJoiningId(group.id);
    try {
      await api(`/grupos/${group.id}/unirse`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      await loadGroups(group.id);
      setMessage(`Te uniste a ${group.nombre}.`);
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setJoiningId(null);
    }
  }

  async function joinPrivateGroup(event) {
    event.preventDefault();
    setFailure('');
    setMessage('');
    const grupoId = Number(privateInvite.grupo_id);
    if (!Number.isSafeInteger(grupoId) || grupoId < 1) {
      setFailure('Ingresa un identificador de grupo válido.');
      return;
    }
    setJoiningId('private');
    try {
      await api(`/grupos/${grupoId}/unirse`, {
        method: 'POST',
        body: JSON.stringify({ codigo_invitacion: privateInvite.codigo_invitacion.trim() })
      });
      await loadGroups(grupoId);
      setPrivateInvite({ grupo_id: '', codigo_invitacion: '' });
      setMessage('Te uniste al grupo privado.');
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setJoiningId(null);
    }
  }

  const selected = groups.find(group => group.id === selectedId);
  const visibleGroups = groups.filter(group => {
    const member = Boolean(user && group.miembros.includes(user.id));
    const matchesFilter = groupFilter === 'todos'
      || (groupFilter === 'mios' && member)
      || (groupFilter === 'disponibles' && !member && group.visibilidad === 'publico');
    const search = groupSearch.trim().toLocaleLowerCase('es');
    return matchesFilter && `${group.nombre} ${group.descripcion || ''}`.toLocaleLowerCase('es').includes(search);
  });
  const podium = ranking?.participantes.slice(0, 3) || [];
  const otherParticipants = ranking?.participantes.slice(3) || [];

  return <div className="groups-theme"><div className="groups-layout">
    <section className="panel groups-browser">
      <div className="panel-title"><div><span className="eyebrow">COMUNIDAD</span><h2>Explorar grupos</h2></div><span className="counter">{visibleGroups.length} de {groups.length}</span></div>
      <label className="group-search"><span className="sr-only">Buscar grupos</span><span aria-hidden="true">⌕</span><input type="search" value={groupSearch} onChange={event => setGroupSearch(event.target.value)} placeholder="Buscar por nombre o descripción" /></label>
      <div className="group-filters" role="group" aria-label="Filtrar grupos">
        {[['todos', 'Todos'], ['mios', 'Mis grupos'], ['disponibles', 'Disponibles']].map(([value, label]) =>
          <button type="button" className={groupFilter === value ? 'active' : ''} aria-pressed={groupFilter === value} onClick={() => setGroupFilter(value)} key={value}>{label}</button>
        )}
      </div>
      {visibleGroups.length ? <ul className="groups-list">{visibleGroups.map(group => {
        const member = Boolean(user && group.miembros.includes(user.id));
        return <li className={`group-row${selectedId === group.id ? ' active' : ''}`} key={group.id}>
          <button type="button" className="group-select" onClick={() => setSelectedId(group.id)}>
            <span className="group-avatar" aria-hidden="true">{group.nombre.trim().charAt(0).toLocaleUpperCase('es')}</span>
            <span className="group-copy"><strong>{group.nombre}</strong>
              <span>{group.descripcion || 'Sin descripción'}</span>
              <small><span className={`visibility-label ${group.visibilidad}`}>{group.visibilidad === 'publico' ? 'Público' : 'Privado'}</span><span>·</span>{group.miembros.length} integrantes</small>
            </span>
          </button>
          {member
            ? <span className="tag">Integrante</span>
            : <button className="primary join-button" type="button" disabled={joiningId !== null} onClick={() => joinGroup(group)}>
              {joiningId === group.id ? 'Uniéndote...' : 'Unirme'}
            </button>}
        </li>;
      })}</ul> : <div className="empty"><strong>{groups.length ? 'No encontramos grupos' : 'Aún no hay grupos'}</strong><p>{groups.length ? 'Prueba con otro filtro o término de búsqueda.' : 'Crea uno o vuelve a consultar más tarde.'}</p></div>}
    </section>

    <section className="panel group-create">
      <h2>Crear un grupo</h2>
      <p className="muted">Invita a otras personas a avanzar juntas.</p>
      <form className="form-stack" onSubmit={createGroup}>
        <label className="field"><span>Nombre</span><input value={form.nombre} onChange={event => setForm(current => ({ ...current, nombre: event.target.value }))} minLength={3} maxLength={120} required placeholder="Ej. Los Madrugadores" /></label>
        <label className="field"><span>Descripción (opcional)</span><textarea value={form.descripcion} onChange={event => setForm(current => ({ ...current, descripcion: event.target.value }))} maxLength={500} rows={3} placeholder="¿Qué hábitos quieren construir?" /></label>
        <label className="field"><span>Visibilidad</span><select value={form.visibilidad} onChange={event => setForm(current => ({ ...current, visibilidad: event.target.value }))}><option value="publico">Público</option><option value="privado">Privado</option></select></label>
        <button className="primary full" disabled={loading}>{loading ? 'Creando...' : 'Crear grupo'}</button>
      </form>
      <div className="private-join">
        <h3>Unirse a un grupo privado</h3>
        <p className="muted">Necesitas el identificador del grupo y su código de invitación.</p>
        <form className="form-stack" onSubmit={joinPrivateGroup}>
          <label className="field"><span>Identificador del grupo</span><input type="number" min="1" step="1" value={privateInvite.grupo_id} onChange={event => setPrivateInvite(current => ({ ...current, grupo_id: event.target.value }))} required /></label>
          <label className="field"><span>Código de invitación</span><input value={privateInvite.codigo_invitacion} onChange={event => setPrivateInvite(current => ({ ...current, codigo_invitacion: event.target.value }))} maxLength={32} required /></label>
          <button className="secondary full" disabled={joiningId !== null}>{joiningId === 'private' ? 'Uniéndote...' : 'Unirme al grupo privado'}</button>
        </form>
      </div>
    </section>

    {failure && <p role="alert" className="notice error groups-notice">{failure}</p>}
    {message && <p role="status" className="notice success groups-notice">{message}</p>}

    <section className="panel group-details">
      {selected ? <>
        <div className="panel-title"><div><span className="eyebrow">DETALLE DEL GRUPO</span><h2>{selected.nombre}</h2></div>
          <label className="period-picker"><span>Ranking</span><select value={period} onChange={event => setPeriod(event.target.value)}>{PERIODOS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        </div>
        {selected.descripcion && <p className="muted">{selected.descripcion}</p>}
        {selected.codigo_invitacion && <p className="invite-code"><strong>Invita con grupo #{selected.id}:</strong> <code>{selected.codigo_invitacion}</code></p>}
        {loadingDetails ? <p role="status" className="notice neutral">Cargando integrantes y puntos...</p> : <>
          <div className="group-columns">
            <div><h3>Integrantes <span className="counter">{members.length}</span></h3>
              {members.length ? <ul className="member-list">{members.map(member => <li className={member.id === user?.id ? 'current-user' : ''} key={member.id}>
                <span className="member-avatar">{member.nombre.trim().charAt(0).toUpperCase()}</span>
                <span className="member-copy"><strong>{member.nombre}</strong><small>Nivel {member.nivel} · {member.xp} XP acumulada</small></span>
                {member.id === user?.id && <span className="you-badge">Tú</span>}
              </li>)}</ul> : <p className="muted">Este grupo todavía no tiene integrantes.</p>}
            </div>
            <div><h3>Ranking del grupo</h3>
              {!canViewRanking ? <p className="muted">Únete al grupo para consultar su ranking.</p> : ranking?.participantes.length ? <>
                <p className="ranking-caption">Quienes más avanzaron · {PERIODOS.find(([value]) => value === period)?.[1].toLocaleLowerCase('es')}</p>
                <ol className={`podium-grid podium-count-${podium.length}`} aria-label="Podio de participantes">
                  {[podium[1], podium[0], podium[2]].filter(Boolean).map(entry => <li className={`podium-card place-${entry.posicion}${entry.usuario_id === user?.id ? ' current-user' : ''}`} key={entry.usuario_id}>
                    <span className="podium-medal" aria-hidden="true">{entry.posicion === 1 ? '🥇' : entry.posicion === 2 ? '🥈' : '🥉'}</span>
                    <span className="podium-avatar">{entry.nombre.trim().charAt(0).toLocaleUpperCase('es')}</span>
                    <strong>{entry.nombre}</strong>
                    {entry.usuario_id === user?.id && <span className="you-badge">Tú</span>}
                    <span className="podium-points">{entry.puntos} <small>pts</small></span>
                  </li>)}
                </ol>
                {otherParticipants.length > 0 && <ol className="ranking-list" start={4}>{otherParticipants.map(entry => <li className={entry.usuario_id === user?.id ? 'current-user' : ''} key={entry.usuario_id}>
                  <span className="ranking-position">{entry.posicion}</span><strong>{entry.nombre}</strong>{entry.usuario_id === user?.id && <span className="you-badge">Tú</span>}<span>{entry.puntos} pts</span>
                </li>)}</ol>}
              </> : <p className="muted">Todavía no hay puntos en este período.</p>}
            </div>
          </div>
        </>}
      </> : <div className="empty"><strong>Selecciona un grupo</strong><p>Elige uno de la lista para ver sus integrantes y puntos.</p></div>}
    </section>
  </div></div>;
}
