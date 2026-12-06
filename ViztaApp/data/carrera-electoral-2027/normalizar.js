'use strict';

/**
 * Normaliza los archivos verificados del corte 2026-12-05
 * a nueve conjuntos de la Carrera Electoral 2027.
 *
 * No escribe en Supabase ni en Vizta. Solo produce JSON.
 * Uso: node normalizar.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const FUENTES = path.join(ROOT, 'fuentes');
const OUT = path.join(ROOT, 'normalizado');

const CONSULTA = '2026-12-05';
const TSE_COMITES = 'https://tse.org.gt/images/descargas/LC30112026.pdf';
const CRONOGRAMA = 'https://tse.org.gt/images/2026/11/Cronograma_preliminar.pdf';

const COMUNES = [
  'clave_fila',
  'fuente_url',
  'fuente_tipo',
  'fecha_publicacion_fuente',
  'fecha_precision_publicacion',
  'fecha_consulta',
  'nivel_verificacion',
  'atribucion',
  'clasificacion_wardle',
  'ficha_codex',
  'vigente',
  'nota',
  'resumen',
  'resumen_fuente',
  'necesita_revision',
  'revision_motivo',
  'ultima_verificacion',
];

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += c;
      }
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (c !== '\r') cell += c;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => String(v).trim() !== ''));
}

function csvObjects(file) {
  const rows = parseCsv(fs.readFileSync(path.join(FUENTES, file), 'utf8'));
  const header = rows.shift().map((h) => h.trim());
  return rows.map((r) => {
    const obj = {};
    header.forEach((h, i) => {
      obj[h] = (r[i] || '').trim();
    });
    return obj;
  });
}

function dmyToIso(value) {
  const m = String(value || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return '';
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

function base(extra) {
  return {
    clave_fila: '',
    fuente_url: '',
    fuente_tipo: '',
    fecha_publicacion_fuente: '',
    fecha_precision_publicacion: '',
    fecha_consulta: CONSULTA,
    nivel_verificacion: '',
    atribucion: '',
    clasificacion_wardle: '',
    ficha_codex: '',
    vigente: 'sí',
    nota: '',
    resumen: '',
    resumen_fuente: '',
    necesita_revision: 'no',
    revision_motivo: '',
    ultima_verificacion: CONSULTA,
    ...extra,
  };
}

function splitSecretario(raw) {
  const text = String(raw || '').trim();
  const match = text.match(/^(.*?)\s*\(el listado añade:\s*(.+?)\)\s*$/i);
  if (!match) {
    return { secretario_general_tse: text, secretario_en_funciones: '', periodo_secretario_en_funciones: '' };
  }
  const principal = match[1].trim();
  const añadido = match[2].trim();
  const persona = añadido.split(',')[0].trim();
  const delAl = añadido.match(/del\s+(\d{1,2}\/\d{1,2}\/\d{4})\s+al\s+(\d{1,2}\/\d{1,2}\/\d{4})/i);
  const desde = añadido.match(/desde el\s+(\d{1,2}\/\d{1,2}\/\d{4})/i);
  let periodo = '';
  if (delAl) periodo = `${dmyToIso(delAl[1])} a ${dmyToIso(delAl[2])}`;
  else if (desde) periodo = `desde ${dmyToIso(desde[1])}`;
  return {
    secretario_general_tse: principal,
    secretario_en_funciones: persona,
    periodo_secretario_en_funciones: periodo,
  };
}

function partidos() {
  const filas = csvObjects('partidos_tse_30nov2026.csv');
  if (filas.length !== 28) throw new Error(`Se esperaban 28 partidos y hay ${filas.length}`);
  const out = filas.map((p) => {
    const sec = splitSecretario(p.secretario_general_tse_30nov2026);
    const nombreAnterior = p.nombre_anterior_09oct2026 || '';
    const notaTse = p.nota || '';
    let necesita = 'no';
    let motivo = '';
    if (p.id_tse === 'GX') {
      necesita = 'sí';
      motivo = 'Un medio reporta otro secretario general. El listado TSE del 30-nov-2026 sigue registrando a Samuel Andrés Pérez Álvarez.';
    }
    const resumen = nombreAnterior
      ? `El listado del TSE al 30-nov-2026 registra a ${p.nombre_tse} (${p.siglas_tse}, id ${p.id_tse}) como partido vigente, antes ${nombreAnterior}, con ${Number(p.afiliados_30nov2026).toLocaleString('es-GT')} afiliados.`
      : `El listado del TSE al 30-nov-2026 registra a ${p.nombre_tse} (${p.siglas_tse}, id ${p.id_tse}) como partido vigente, con ${Number(p.afiliados_30nov2026).toLocaleString('es-GT')} afiliados.`;
    return base({
      clave_fila: `partido:${p.id_tse}`,
      id_tse: p.id_tse,
      nombre: p.nombre_tse,
      nombre_anterior: nombreAnterior,
      siglas: p.siglas_tse,
      tipo: 'partido',
      estado_tse: 'vigente',
      secretario_general_tse: sec.secretario_general_tse,
      secretario_en_funciones: sec.secretario_en_funciones,
      periodo_secretario_en_funciones: sec.periodo_secretario_en_funciones,
      afiliados: Number(p.afiliados_30nov2026),
      afiliados_09oct2026: p.afiliados_09oct2026 === '' ? null : Number(p.afiliados_09oct2026),
      variacion_afiliados: p.variacion === '' ? null : Number(p.variacion),
      fecha_dato: '2026-11-30',
      fecha_precision: 'dia',
      fuente_url: p.fuente_url,
      fuente_tipo: 'oficial_tse',
      fecha_publicacion_fuente: '2026-11-30',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'documento_oficial',
      atribucion: 'Tribunal Supremo Electoral, listado de partidos al 30-nov-2026',
      nota: notaTse,
      resumen,
      resumen_fuente: 'Listado TSE LPP30112026.pdf',
      necesita_revision: necesita,
      revision_motivo: motivo,
    });
  });

  out.push(base({
    clave_fila: 'partido:GP',
    id_tse: 'GP',
    nombre: 'SOMOS DIGNIDAD GUATEMALA',
    nombre_anterior: '',
    siglas: 'SDG',
    tipo: 'comité pro formación',
    estado_tse: 'en formación',
    secretario_general_tse: '',
    secretario_en_funciones: '',
    periodo_secretario_en_funciones: '',
    afiliados: 31547,
    afiliados_09oct2026: null,
    variacion_afiliados: null,
    fecha_dato: '2026-11-30',
    fecha_precision: 'dia',
    fuente_url: TSE_COMITES,
    fuente_tipo: 'oficial_tse',
    fecha_publicacion_fuente: '2026-11-30',
    fecha_precision_publicacion: 'dia',
    nivel_verificacion: 'documento_oficial',
    atribucion: 'Tribunal Supremo Electoral, listado de comités al 30-nov-2026',
    nota: 'Entidad distinta de Dignidad (id GÑ), que ya es partido. No entra en la suma de afiliados de los 28 partidos.',
    resumen: 'El listado del TSE al 30-nov-2026 registra a Somos Dignidad Guatemala (SDG, id GP) como comité pro formación, con 31,547 afiliados.',
    resumen_fuente: 'Listado TSE LC30112026.pdf',
  }));

  const suma = out
    .filter((f) => f.tipo === 'partido')
    .reduce((n, f) => n + f.afiliados, 0);
  if (suma !== 933565) throw new Error(`La suma de afiliados de partidos es ${suma}, no 933565`);
  if (out.some((f) => /frente amplio/i.test(f.nombre))) throw new Error('Frente Amplio no debe entrar');
  return out;
}

function limpiarPersona(nombre) {
  return String(nombre || '')
    .replace(/\s*\(«[^»]+»\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function nivelPorFuentes(url) {
  const partes = String(url || '').split('|').map((s) => s.trim()).filter(Boolean);
  if (partes.length >= 2) return { nivel: 'corroborado_2_medios', n: partes.length };
  if (partes.length === 1) return { nivel: 'un_medio', n: 1 };
  return { nivel: 'no_verificado', n: 0 };
}

function fechasHecho(raw) {
  const text = String(raw || '');
  const fechas = [...text.matchAll(/20\d{2}-\d{2}-\d{2}/g)].map((m) => m[0]);
  if (fechas.length >= 2 && fechas[0] !== fechas[1]) {
    return { fecha_hecho: fechas[0], fecha_hecho_fin: fechas[1], fecha_precision: 'rango' };
  }
  if (fechas.length === 1) {
    return { fecha_hecho: fechas[0], fecha_hecho_fin: '', fecha_precision: 'dia' };
  }
  return { fecha_hecho: '', fecha_hecho_fin: '', fecha_precision: 'desconocida' };
}

function candidaturas() {
  const ejemplo = JSON.parse(fs.readFileSync(path.join(FUENTES, 'ejemplo_observador.json'), 'utf8'));
  const nuevas = csvObjects('filas_anadir_candidatos_diputado.csv');
  if (nuevas.length !== 17) throw new Error(`Se esperaban 17 candidaturas nuevas y hay ${nuevas.length}`);

  const binomio = ejemplo.candidaturas.filter((c) => c.cargo === 'presidencia' || c.cargo === 'vicepresidencia');
  const filas = [];

  for (const c of binomio) {
    const urls = (c.fuentes || []).join(' | ');
    const cargo = c.cargo === 'presidencia' ? 'presidencia' : 'vicepresidencia';
    filas.push(base({
      clave_fila: `cand:${c.persona}|CABAL|${cargo}`,
      persona: c.persona,
      partido: 'CABAL',
      siglas: 'CABAL',
      cargo,
      distrito: '',
      municipio: '',
      casilla: 's/d',
      estado_proceso: 'proclamada en asamblea',
      fecha_hecho: '2026-11-29',
      fecha_hecho_fin: '',
      fecha_precision: 'dia',
      diputado_actual: 'no consta',
      inscrita_tse: 'no',
      numero_resolucion_inscripcion: '',
      fuente_url: urls,
      fuente_tipo: 'medio',
      fecha_publicacion_fuente: '2026-11-30',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'corroborado_2_medios',
      atribucion: 'Infobae y La Red 106.1',
      nota: 'Proclamación en asamblea nacional. No es inscripción ante el TSE. La inscripción de candidatos abre el 23-ene-2027.',
      resumen: `La asamblea nacional de Cabal del 29-nov-2026 proclamó a ${c.persona} para la ${cargo}. No consta inscripción del TSE.`,
      resumen_fuente: 'Infobae (30-nov-2026) y La Red 106.1',
    }));
  }

  for (const row of nuevas) {
    const persona = limpiarPersona(row.nombre);
    if (/montenegro/i.test(persona) || /montenegro/i.test(row.notas || '')) {
      throw new Error(`Apellido no verificado en ${persona}`);
    }
    const fechas = fechasHecho(row.fecha_asamblea);
    const { nivel } = nivelPorFuentes(row.fuente_url);
    const casilla = /^s\/d/i.test(row.casilla) ? 's/d' : String(row.casilla);
    const cargo = row.tipo_listado === 'nacional' ? 'diputación nacional' : 'diputación distrital';
    const distrito = row.distrito === 'Listado Nacional' ? 'Listado Nacional' : 'Guatemala';
    const municipio = /municipio/i.test(row.distrito) ? 'Guatemala' : '';
    const siglas = row.partido.toUpperCase() === 'CABAL' ? 'CABAL' : 'TODOS';
    let nota = row.notas || '';
    if (/johnny josué ayala/i.test(persona)) {
      nota = `${nota} Alias de la fuente: «El Johnny». El segundo apellido no consta en Infobae ni en La Red; no se completa.`.trim();
    }
    const revision = nivel === 'un_medio' || casilla === 's/d' || fechas.fecha_precision === 'rango';
    filas.push(base({
      clave_fila: `cand:${persona}|${siglas}|${cargo}|${distrito}|${casilla}`,
      persona,
      partido: siglas,
      siglas,
      cargo,
      distrito,
      municipio,
      casilla,
      estado_proceso: 'proclamada en asamblea',
      ...fechas,
      diputado_actual: row.diputado_actual || 'no consta',
      inscrita_tse: 'no',
      numero_resolucion_inscripcion: '',
      fuente_url: row.fuente_url,
      fuente_tipo: 'medio',
      fecha_publicacion_fuente: fechas.fecha_hecho || CONSULTA,
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: nivel,
      atribucion: nivel === 'corroborado_2_medios' ? 'Dos medios coinciden en el nombre' : 'Un solo medio',
      nota,
      resumen: casilla === 's/d'
        ? `${persona} figura entre las personas proclamadas por ${siglas} para diputación distrital de Guatemala. La fuente no asigna casilla.`
        : `La asamblea proclamó a ${persona}, de ${siglas}, en la casilla ${casilla} (${distrito}). No consta inscripción del TSE.`,
      resumen_fuente: nivel === 'corroborado_2_medios' ? 'Dos medios citados en fuente_url' : 'Un medio citado en fuente_url',
      necesita_revision: revision ? 'sí' : 'no',
      revision_motivo: revision
        ? (casilla === 's/d'
          ? 'Un solo medio y la casilla no está numerada.'
          : 'Las fuentes no coinciden en el día; se guarda el rango.')
        : '',
    }));
  }

  const claves = new Set();
  for (const f of filas) {
    if (claves.has(f.clave_fila)) throw new Error(`Clave duplicada ${f.clave_fila}`);
    claves.add(f.clave_fila);
    if (f.estado_proceso === 'inscrita' || f.inscrita_tse === 'sí') {
      throw new Error(`Inscripción sin documento TSE: ${f.persona}`);
    }
    if (/pozuelos|torres\s*\/|carlos raúl morales|frente amplio|alta verapaz/i.test(`${f.persona} ${f.nota} ${f.distrito}`)) {
      throw new Error(`Dato no verificado colado: ${f.persona}`);
    }
  }
  if (filas.length !== 19) throw new Error(`Se esperaban 19 candidaturas y hay ${filas.length}`);
  return filas;
}

function asambleas() {
  return [
    base({
      clave_fila: 'asamblea:CABAL|nacional|2026-11-29',
      partido: 'CABAL',
      siglas: 'CABAL',
      tipo: 'nacional',
      lugar: 'hotel de la zona 11, Ciudad de Guatemala',
      fecha: '2026-11-29',
      fecha_fin: '',
      fecha_precision: 'dia',
      estado: 'realizada',
      resultado: 'Proclamó binomio presidencial y las casillas 1 a 6 del Listado Nacional.',
      fuente_url: 'https://www.infobae.com/guatemala/2026/11/30/elecciones-guatemala-2027-cabal-proclama-binomio-presidencial-y-lista-de-diputados-con-senalamientos-de-corrupcion-y-sanciones-internacionales/ | https://www.lared1061.com/posts/cabal-oficializa-binomio-presidencial-y-primeras-casillas-al-congreso',
      fuente_tipo: 'medio',
      fecha_publicacion_fuente: '2026-11-30',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'corroborado_2_medios',
      atribucion: 'Infobae y La Red 106.1',
      resumen: 'Cabal realizó su asamblea nacional el 29-nov-2026 y proclamó binomio y seis casillas del Listado Nacional.',
      resumen_fuente: 'Infobae y La Red 106.1',
    }),
    base({
      clave_fila: 'asamblea:TODOS|departamental|2026-11-28',
      partido: 'TODOS',
      siglas: 'TODOS',
      tipo: 'departamental',
      lugar: 'Guatemala',
      fecha: '2026-11-28',
      fecha_fin: '2026-11-29',
      fecha_precision: 'rango',
      estado: 'realizada',
      resultado: 'Proclamó candidaturas a diputación distrital. Las fuentes fijan las casillas 1 y 2 y nombran a otras nueve personas sin casilla.',
      fuente_url: 'https://www.tn23.tv/partido-todos-proclamo-candidatos/ | https://lahora.gt/nacionales/hloarca/2026/12/01/reciclaje-politico-todos-lanza-a-ex-semilla-y-a-ex-vamos-en-casillas-metropolitanas/',
      fuente_tipo: 'medio',
      fecha_publicacion_fuente: '2026-11-28',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'corroborado_2_medios',
      atribucion: 'TN23 y La Hora. TN23 habla del departamento de Guatemala; La Hora mezcla municipio y departamento.',
      nota: 'TN23 publicó el 28-nov-2026 a las 17:20, hora de Guatemala. La Hora sitúa la asamblea el domingo 29-nov-2026. La propuesta del 5-dic mencionó el sitio del partido para las casillas 1 y 2, sin incluir la URL: no se agregó.',
      resumen: 'TODOS proclamó candidaturas distritales de Guatemala entre el 28 y el 29-nov-2026, según la fuente.',
      resumen_fuente: 'TN23 y La Hora',
      necesita_revision: 'sí',
      revision_motivo: 'Las fuentes no coinciden en el día ni en si el distrito es municipal o departamental.',
    }),
    base({
      clave_fila: 'asamblea:SERVIR|nacional|2026-12-05',
      partido: 'SERVIR',
      siglas: 'SERVIR',
      tipo: 'nacional',
      lugar: '',
      fecha: '2026-12-05',
      fecha_fin: '',
      fecha_precision: 'dia',
      estado: 'programada',
      resultado: '',
      fuente_url: 'https://www.publinews.gt/noticias/2026/12/04/servir-celebrara-su-asamblea-nacional-de-proclamacion-este-sabado-5-de-diciembre/ | https://www.prensalibre.com/guatemala/politica/elecciones-2027-al-menos-13-partidos-presentaran-a-candidatos-presidenciales-antes-de-terminar-el-ano/',
      fuente_tipo: 'medio',
      fecha_publicacion_fuente: '2026-12-04',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'corroborado_2_medios',
      atribucion: 'Publinews y Prensa Libre',
      nota: 'Al corte de las fuentes (4-dic-2026) era una convocatoria, no un resultado. No se carga ningún binomio.',
      resumen: 'Servir tenía convocada su asamblea nacional de proclamación para el 5-dic-2026. El resultado no consta en estas fuentes.',
      resumen_fuente: 'Publinews (4-dic-2026) y Prensa Libre',
      necesita_revision: 'sí',
      revision_motivo: 'Falta el resultado de la asamblea.',
    }),
    base({
      clave_fila: 'asamblea:RAICES|nacional|publicada-2026-11-23',
      partido: 'RAÍCES',
      siglas: 'RAÍCES',
      tipo: 'nacional',
      lugar: '',
      fecha: '',
      fecha_fin: '',
      fecha_precision: 'desconocida',
      estado: 'realizada',
      resultado: 'Infobae reporta que Román Castellanos fue electo secretario general (88 votos, según el medio). El listado TSE del 30-nov-2026 aún registra a Samuel Andrés Pérez Álvarez.',
      fuente_url: 'https://infobae.com/guatemala/2026/11/23/el-nuevo-secretario-general-de-raices-y-la-estrategia-del-partido-guatemalteco-para-competir-en-las-presidenciales-de-2027/',
      fuente_tipo: 'medio',
      fecha_publicacion_fuente: '2026-11-23',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'un_medio',
      atribucion: 'Infobae. El TSE no ha reflejado el cambio en el listado del 30-nov-2026.',
      nota: 'La fecha de la asamblea no consta. La nota se publicó el 23-nov-2026. No sustituye al secretario del listado TSE.',
      resumen: 'Un medio reporta asamblea nacional de Raíces y elección de Román Castellanos como secretario general. El TSE, al 30-nov-2026, no lo registra así.',
      resumen_fuente: 'Infobae, 23-nov-2026',
      necesita_revision: 'sí',
      revision_motivo: 'Un solo medio y el listado TSE posterior no refleja el cambio.',
    }),
  ];
}

function calendario() {
  const filas = csvObjects('calendario_tse.csv');
  if (filas.length !== 15) throw new Error(`Se esperaban 15 hitos y hay ${filas.length}`);
  return filas.map((h) => {
    const soloFin = !h.fecha_inicio && !!h.fecha_fin;
    const notaExtra = h.nota || '';
    return base({
      clave_fila: `cal:${h.hito}`,
      hito: h.hito,
      fecha_inicio: h.fecha_inicio || '',
      fecha_fin: h.fecha_fin || '',
      fecha_precision: soloFin ? 'solo_fin' : 'dia',
      estado_fecha: 'preliminar',
      base_legal: '',
      documento_tse: CRONOGRAMA,
      fuente_url: h.fuente_url,
      fuente_tipo: 'oficial_tse',
      fecha_publicacion_fuente: '2026-11-01',
      fecha_precision_publicacion: 'mes',
      nivel_verificacion: 'documento_oficial',
      atribucion: 'Tribunal Supremo Electoral. El Pleno aprobó el cronograma preliminar el 10-jun-2026. Las fechas están estimadas.',
      nota: [
        'Cronograma preliminar. La ruta del PDF indica noviembre 2026, sin día: la fecha de publicación usa el día 01 y precisión de mes.',
        notaExtra,
      ].filter(Boolean).join(' '),
      resumen: soloFin
        ? `${h.hito}: la fecha de cierre en el cronograma preliminar es ${h.fecha_fin}.`
        : `${h.hito}: ${h.fecha_inicio}${h.fecha_fin && h.fecha_fin !== h.fecha_inicio ? ` a ${h.fecha_fin}` : ''}, según el cronograma preliminar del TSE.`,
      resumen_fuente: 'Cronograma preliminar del TSE (PDF de noviembre 2026)',
      necesita_revision: 'sí',
      revision_motivo: 'Es un cronograma preliminar, no la convocatoria definitiva.',
    });
  });
}

function resoluciones() {
  return [
    base({
      clave_fila: 'res:SRC-R-151-2026',
      numero: 'SRC-R-151-2026',
      fecha: '2026-10-09',
      fecha_notificacion: '2026-10-16',
      fecha_fin: '',
      fecha_precision: 'dia',
      organo: 'Tribunal Supremo Electoral',
      sujeto: 'URNG-MAIZ',
      tipo: 'sanción de financiamiento',
      decision: 'Amonestación pública',
      motivo: 'Auditoría APP-019-2025 al financiamiento del proceso electoral 2023. La resolución consigna 7 hallazgos.',
      fuente_url: 'https://tse.org.gt/images/Sanciones2026/resolucion_05112026.pdf',
      fuente_tipo: 'oficial_tse',
      fecha_publicacion_fuente: '2026-11-05',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'documento_oficial',
      atribucion: 'Resolución del TSE',
      resumen: 'El TSE amonestó públicamente a URNG-MAIZ por la auditoría de financiamiento del proceso 2023. Resolución SRC-R-151-2026, notificada el 16-oct-2026.',
      resumen_fuente: 'Resolución publicada por el TSE',
    }),
    base({
      clave_fila: 'res:convocatoria-jed-2026-12',
      numero: '',
      fecha: '2026-12-04',
      fecha_notificacion: '',
      fecha_fin: '2026-12-11',
      fecha_precision: 'rango',
      organo: 'Tribunal Supremo Electoral',
      sujeto: 'Juntas Electorales Departamentales',
      tipo: 'convocatoria',
      decision: 'Convocatoria ciudadana para integrar las Juntas Electorales Departamentales, del 4 al 11-dic-2026.',
      motivo: 'Cinco integrantes por departamento (3 titulares y 2 suplentes), ad honorem. Las juntas departamentales nombran después a las juntas municipales.',
      fuente_url: 'https://www.prensalibre.com/guatemala/politica/elecciones-generales-2027-tse-convoca-a-interesados-en-integrar-juntas-electorales-departamentales/ | https://www.infobae.com/guatemala/2026/12/04/el-tribunal-electoral-abre-la-convocatoria-para-integrar-juntas-electorales-departamentales-de-guatemala-rumbo-a-los-comicios-de-2027/',
      fuente_tipo: 'medio',
      fecha_publicacion_fuente: '2026-12-04',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'corroborado_2_medios',
      atribucion: 'Prensa Libre e Infobae. No se abrió un PDF del TSE de esta convocatoria.',
      nota: 'Infobae escribió que la convocatoria abrió «el jueves»; el 4-dic-2026 fue viernes. Se usa la fecha de las notas, no ese día de la semana.',
      resumen: 'Dos medios reportan que el TSE abrió, del 4 al 11-dic-2026, la convocatoria para integrar las Juntas Electorales Departamentales.',
      resumen_fuente: 'Prensa Libre e Infobae, 4-dic-2026',
      necesita_revision: 'sí',
      revision_motivo: 'No se cotejó el documento del TSE. El día de la semana citado por un medio no coincide.',
    }),
  ];
}

function financiamiento() {
  return [
    base({
      clave_fila: 'fin:asignacion-proceso-decreto-32-2026',
      concepto: 'Asignación del Congreso para el proceso electoral 2027 (Decreto 32-2026)',
      monto_q: 1970000000,
      periodo: '2027',
      decision_o_estado: 'Asignado en el decreto. El Ejecutivo anunció veto.',
      documento: 'Decreto 32-2026',
      fecha: '2026-11-25',
      fecha_precision: 'dia',
      fuente_url: 'https://lahora.gt/nacionales/kmonzon/2026/11/26/elecciones-2027-esto-fue-lo-que-el-congreso-asigno-al-voto-en-el-extranjero-now/',
      fuente_tipo: 'medio',
      fecha_publicacion_fuente: '2026-11-26',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'un_medio',
      atribucion: 'La Hora',
      nota: 'La nota dice que el monto incluye Q50 millones para el voto en el extranjero, y aparte Q293.2 millones de funcionamiento y Q20 millones de deuda política. El TSE había pedido Q2,776 millones. No se suma con las otras filas.',
      resumen: 'La Hora reporta que el Decreto 32-2026 asignó Q1,970 millones al proceso electoral 2027.',
      resumen_fuente: 'La Hora, 26-nov-2026',
      necesita_revision: 'sí',
      revision_motivo: 'Un solo medio. No se cotejó el texto del decreto.',
    }),
    base({
      clave_fila: 'fin:total-tse-decreto-32-2026',
      concepto: 'Total asignado al TSE en el Decreto 32-2026',
      monto_q: 2333251302,
      periodo: '2027',
      decision_o_estado: 'Cifra reportada del decreto. El veto estaba anunciado.',
      documento: 'Decreto 32-2026',
      fecha: '2026-11-26',
      fecha_precision: 'dia',
      fuente_url: 'https://www.prensalibre.com/guatemala/politica/veto-al-presupuesto-2027-podria-afectar-recursos-para-las-elecciones-generales-advierte-el-tse/',
      fuente_tipo: 'medio',
      fecha_publicacion_fuente: '2026-11-26',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'un_medio',
      atribucion: 'Prensa Libre',
      nota: 'No se suma con la fila de Q1,970 millones: cada monto queda atribuido a su fuente.',
      resumen: 'Prensa Libre reporta que el Decreto 32-2026 asignó Q2,333,251,302 al TSE.',
      resumen_fuente: 'Prensa Libre, 26-nov-2026',
      necesita_revision: 'sí',
      revision_motivo: 'Un solo medio. No se cotejó el texto del decreto.',
    }),
    base({
      clave_fila: 'fin:estado-presupuesto-2027',
      concepto: 'Estado del presupuesto 2027 y traslado anunciado al TSE',
      monto_q: null,
      periodo: '2026-2027',
      decision_o_estado: 'Veto anunciado el 26-nov-2026. El 3-dic-2026 el presidente instruyó trasladar fondos al TSE. El Congreso aplazó a enero la discusión del veto. Si no hay presupuesto aprobado, rige el de 2026 desde el 1-ene-2027.',
      documento: 'Decreto 32-2026',
      fecha: '2026-12-04',
      fecha_precision: 'dia',
      fuente_url: 'https://www.prensalibre.com/guatemala/politica/presidente-bernardo-arevalo-ordena-traslado-de-fondos-al-tse-para-las-elecciones-del-2027/ | https://agn.gt/congreso-aplaza-discusion-del-veto-presupuestario-para-enero',
      fuente_tipo: 'medio',
      fecha_publicacion_fuente: '2026-12-04',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'un_medio',
      atribucion: 'Prensa Libre. AGN es la voz oficial del Ejecutivo y del registro del aplazamiento; no cuenta como verificación independiente.',
      nota: 'La estimación de que la discusión sería el 14 o 15 de enero no se guarda como fecha. No se incluye un primer desembolso de fines de diciembre: el monto no está en los archivos de esta carga.',
      resumen: 'Al 4-dic-2026 el presupuesto 2027 seguía con veto anunciado, una instrucción presidencial de trasladar fondos al TSE y la discusión del veto aplazada a enero.',
      resumen_fuente: 'Prensa Libre y AGN',
      necesita_revision: 'sí',
      revision_motivo: 'El desenlace del veto no está cerrado. AGN no se trata como segunda verificación.',
    }),
  ];
}

function legislacion() {
  return [
    base({
      clave_fila: 'ley:decreto-32-2026',
      tipo: 'decreto',
      numero: '32-2026',
      tema: 'Presupuesto General de Ingresos y Egresos del Estado para 2027',
      vinculo_electoral: 'Asignación al TSE y al proceso electoral 2027',
      estado: 'Aprobado por el Congreso. Veto anunciado. Discusión del veto aplazada a enero.',
      enlace_congreso: '',
      fecha: '2026-11-26',
      fecha_precision: 'dia',
      fuente_url: 'https://canalantigua.tv/2026/12/04/arevalo-ya-tiene-el-decreto-sobre-presupuesto-2027-que-implica-su-veto/ | https://agn.gt/congreso-aplaza-discusion-del-veto-presupuestario-para-enero',
      fuente_tipo: 'legislacion',
      fecha_publicacion_fuente: '2026-12-04',
      fecha_precision_publicacion: 'dia',
      nivel_verificacion: 'un_medio',
      atribucion: 'Canal Antigua. AGN es voz oficial sobre el aplazamiento, no verificación independiente.',
      nota: 'No se guardó el resultado numérico de la votación: las notas no coinciden. No se guardó la cifra de corporaciones municipales citada por un medio.',
      resumen: 'El Decreto 32-2026 es el presupuesto 2027. Está aprobado por el Congreso, con veto anunciado y la discusión de ese veto aplazada a enero.',
      resumen_fuente: 'Canal Antigua y AGN, 4-dic-2026',
      necesita_revision: 'sí',
      revision_motivo: 'Falta el texto oficial del decreto y el enlace al punto del Congreso.',
    }),
  ];
}

function plantilla(columnas) {
  const row = {};
  for (const col of columnas) {
    if (col === 'clave_fila') row[col] = '__plantilla_esquema__';
    else if (col === 'vigente') row[col] = 'sí';
    else if (col === 'fecha_consulta' || col === 'ultima_verificacion') row[col] = CONSULTA;
    else row[col] = '';
  }
  return row;
}

function columnasDe(filas) {
  const keys = [];
  const seen = new Set();
  for (const fila of filas) {
    for (const key of Object.keys(fila)) {
      if (!seen.has(key)) {
        seen.add(key);
        keys.push(key);
      }
    }
  }
  return keys;
}

function dataset(def) {
  const columnas = def.filas.length ? columnasDe(def.filas) : def.columnas;
  for (const fila of def.filas) {
    for (const col of columnas) {
      if (!Object.prototype.hasOwnProperty.call(fila, col)) {
        throw new Error(`${def.clave} fila ${fila.clave_fila} sin columna ${col}`);
      }
    }
  }
  return {
    clave: def.clave,
    nombre: def.nombre,
    descripcion: def.descripcion,
    source: 'Fuentes verificadas, corte 2026-12-05',
    tags: ['carrera-electoral-2027', 'observador', 'corte-2026-12-05'],
    visibility: 'private',
    espacio: 'Carrera Electoral 2027',
    row_codex_type: def.row_codex_type,
    match_column: def.match_column,
    columnas,
    filas: def.filas,
    plantilla_si_vacio: def.filas.length ? null : plantilla(columnas),
  };
}

function main() {
  const partidosFilas = partidos();
  const candFilas = candidaturas();
  const conjuntos = [
    dataset({
      clave: 'partidos',
      nombre: 'Carrera Electoral 2027 — Partidos',
      descripcion: 'Partidos vigentes y un comité pro formación según los listados del TSE al 30-nov-2026. 28 partidos (933,565 afiliados) y Somos Dignidad Guatemala como comité. Frente Amplio queda fuera: no está en esos listados. Una fila no se borra si deja de estar vigente; se marca.',
      row_codex_type: 'Entidad',
      match_column: 'nombre',
      filas: partidosFilas,
    }),
    dataset({
      clave: 'candidaturas',
      nombre: 'Carrera Electoral 2027 — Candidaturas',
      descripcion: 'Candidaturas con fuente verificada al 5-dic-2026. «Inscrita» solo con documento del TSE. Lo proclamado por asamblea o por un medio no pasa de «proclamada en asamblea». Ninguna fila de esta carga está inscrita. No incluye Frente Amplio ni las casillas de Nuevos Tiempos en Alta Verapaz.',
      row_codex_type: 'Actor',
      match_column: 'persona',
      filas: candFilas,
    }),
    dataset({
      clave: 'asambleas',
      nombre: 'Carrera Electoral 2027 — Asambleas',
      descripcion: 'Asambleas con fuente verificada al 5-dic-2026. Una asamblea programada no trae resultado. Lo que dice un medio no cambia el secretario que el TSE todavía registra.',
      row_codex_type: 'Entidad',
      match_column: 'partido',
      filas: asambleas(),
    }),
    dataset({
      clave: 'calendario_tse',
      nombre: 'Carrera Electoral 2027 — Calendario TSE',
      descripcion: '15 hitos del cronograma preliminar del TSE. El Pleno lo aprobó el 10-jun-2026. Las fechas son estimadas, no la convocatoria definitiva. Si la fuente solo da mes, el día 01 va con precisión de mes.',
      row_codex_type: null,
      match_column: null,
      filas: calendario(),
    }),
    dataset({
      clave: 'resoluciones_tse',
      nombre: 'Carrera Electoral 2027 — Resoluciones TSE',
      descripcion: 'Resoluciones y convocatorias del TSE con fuente. La sanción se guarda como decisión y expediente, sin ampliar acusaciones. La convocatoria de juntas departamentales está corroborada por dos medios, no por un PDF del TSE.',
      row_codex_type: 'Entidad',
      match_column: 'sujeto',
      filas: resoluciones(),
    }),
    dataset({
      clave: 'impugnaciones',
      nombre: 'Carrera Electoral 2027 — Impugnaciones',
      descripcion: 'Expedientes de impugnación. Vacío al 5-dic-2026: no había un expediente verificado en esta carga. Si aparece uno, se guarda número, instancia y estado, sin acusaciones.',
      row_codex_type: null,
      match_column: null,
      filas: [],
      columnas: [
        ...COMUNES,
        'expediente', 'instancia', 'accionante', 'contra', 'motivo', 'estado', 'fecha', 'fecha_precision',
      ],
    }),
    dataset({
      clave: 'financiamiento',
      nombre: 'Carrera Electoral 2027 — Financiamiento',
      descripcion: 'Montos del proceso electoral 2027, cada uno con su fuente. No se suman entre sí. AGN es voz oficial, no verificación independiente.',
      row_codex_type: null,
      match_column: null,
      filas: financiamiento(),
    }),
    dataset({
      clave: 'legislacion',
      nombre: 'Carrera Electoral 2027 — Legislación electoral',
      descripcion: 'Normas con vínculo electoral verificado. En esta carga solo el Decreto 32-2026, el presupuesto 2027, con el veto todavía abierto.',
      row_codex_type: 'Artefacto',
      match_column: 'numero',
      filas: legislacion(),
    }),
    dataset({
      clave: 'senales',
      nombre: 'Carrera Electoral 2027 — Señales',
      descripcion: 'Pistas de medios y redes. Vacío a propósito: lo no verificado de esta revisión no entra ni como pista cargada. Una señal futura se marca «usar como pista, no como fuente».',
      row_codex_type: null,
      match_column: null,
      filas: [],
      columnas: [
        ...COMUNES,
        'tipo', 'texto', 'hecho_relacionado', 'veredicto', 'usar_como',
      ],
    }),
  ];

  if (conjuntos.length !== 9) throw new Error('Deben ser 9 conjuntos');

  fs.mkdirSync(OUT, { recursive: true });
  const resumen = {
    corte: CONSULTA,
    espacio: 'Carrera Electoral 2027',
    reglas: [
      'Solo entra lo verificado en los archivos de esta carga.',
      'Frente Amplio y las casillas de Nuevos Tiempos en Alta Verapaz no entran.',
      'Ninguna candidatura queda inscrita: no hay resolución de inscripción del TSE.',
      'AGN se atribuye como voz oficial.',
      'Las fechas usan AAAA-MM-DD. Si la fuente da mes o rango, fecha_precision lo dice.',
      'Los conjuntos ya existentes no se reemplazan aquí.',
    ],
    no_cargado: [
      {
        tema: 'Padrón al 16-nov-2026 (10,330,995 empadronados)',
        motivo: 'Está verificado en el ejemplo, pero no hay un décimo conjunto aprobado para el padrón.',
        fuente_url: 'https://tse.org.gt/comunicacion/noticias/tse-avanza-en-empadronamiento-de-ciudadanos-para-las-elecciones-generales-2027',
      },
      {
        tema: 'Primer desembolso al TSE a fines de diciembre 2026',
        motivo: 'La propuesta lo menciona, sin monto ni URL en los archivos de esta carga.',
      },
      {
        tema: 'Señal del binomio UNE y el resto de no_verificado',
        motivo: 'Quedan fuera. El conjunto de señales se crea vacío.',
      },
      {
        tema: 'URL del sitio de TODOS para las casillas 1 y 2',
        motivo: 'La propuesta pide añadirla y no trae la dirección.',
      },
    ],
    conjuntos: conjuntos.map((c) => ({
      clave: c.clave,
      nombre: c.nombre,
      filas: c.filas.length,
      columnas: c.columnas.length,
      row_codex_type: c.row_codex_type,
      match_column: c.match_column,
    })),
  };

  for (const c of conjuntos) {
    fs.writeFileSync(path.join(OUT, `${c.clave}.json`), `${JSON.stringify(c, null, 2)}\n`);
  }
  fs.writeFileSync(path.join(OUT, 'resumen.json'), `${JSON.stringify(resumen, null, 2)}\n`);
  for (const c of resumen.conjuntos) {
    process.stdout.write(`${c.nombre}: ${c.filas} filas, ${c.columnas} columnas\n`);
  }
}

main();
