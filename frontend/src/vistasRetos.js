// Textos de cabecera de cada sección
// y agrega los de retos y progreso de app.jsx
export function encabezado(view, user) {
  const nombre = user?.nombre?.split(' ')[0] || 'bienvenido';
  switch (view) {
    case 'habitos':
      return { barra: 'MIS HÁBITOS', titulo: `Hola, ${nombre}`, subtitulo: 'Organiza tus hábitos desde un mismo lugar.' };
    case 'retos':
      return { barra: 'MIS RETOS', titulo: 'Mis retos', subtitulo: 'Crea retos y cumple la misión de hoy para ganar XP.' };
    case 'progreso':
      return { barra: 'MI PROGRESO', titulo: 'Mi progreso', subtitulo: 'Tu nivel, tu racha, tus insignias y tus recompensas.' };
    case 'grupos':
      return { barra: 'MIS GRUPOS', titulo: 'Grupos', subtitulo: 'Avanza en comunidad y compara los puntos de cada integrante.' };
    default:
      return { barra: 'MI PERFIL', titulo: 'Mi perfil', subtitulo: 'Consulta tu información y estadísticas personales.' };
  }
}