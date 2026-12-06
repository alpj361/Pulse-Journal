#!/usr/bin/env node
/**
 * Armado anterior, a partir de notas ya escritas.
 * La pasada vigente es capa1.mjs (Wikipedia, Commons y Congreso por HTTP).
 * Uso histórico: node scripts/codex-candidatos-2027/armar-borrador.mjs
 *
 * Lee data/roster.json, data/cruce-codex.json y data/fuentes-verificadas.json.
 * Para quien no tiene un dato en esas fuentes, la celda queda vacía.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const roster = JSON.parse(readFileSync(join(root, 'data/roster.json'), 'utf8'));
const cruce = JSON.parse(readFileSync(join(root, 'data/cruce-codex.json'), 'utf8'));
const fuentes = JSON.parse(readFileSync(join(root, 'data/fuentes-verificadas.json'), 'utf8'));

const FUENTES_PERMITIDAS = [
  'congreso.gob.gt',
  'tse.org.gt',
  'contraloria.gob.gt',
  'wikipedia.org',
  'wikimedia.org',
  'prensalibre.com',
  'plazapublica.com.gt',
  'no-ficcion.com',
  'ojoconmipisto.com',
  'epinvestiga.com',
  'soy502.com',
  'republica.gt',
  'agn.gt',
];

function dominioPermitido(url) {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return FUENTES_PERMITIDAS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

function cargoTexto(fila) {
  const casilla = fila.casilla && fila.casilla !== 's/d' ? `, casilla ${fila.casilla}` : '';
  const distrito = fila.distrito ? ` por ${fila.distrito}` : '';
  const municipio = fila.municipio ? ` de ${fila.municipio}` : '';
  if (fila.cargo === 'presidencia') return `Candidato a la presidencia por ${fila.partido}`;
  if (fila.cargo === 'vicepresidencia') return `Candidato a la vicepresidencia por ${fila.partido}`;
  if (fila.cargo === 'alcaldía') return `Candidato a alcalde${municipio}`;
  if (fila.cargo === 'diputación Parlacen') return `Candidato al Parlacen${casilla}`;
  return `Candidato a diputado${distrito}${casilla}`;
}

function estadoCruce(nombre) {
  if (cruce.ya_tiene_ficha[nombre]) return 'ya_tiene_ficha';
  if (cruce.dudosa[nombre]) return 'dudosa';
  return 'sin_ficha';
}

function celda(dato) {
  if (!dato || !dato.valor) return { valor: '', url: '' };
  return { valor: dato.valor, url: dato.url || '' };
}

const personas = roster.map((fila) => {
  const extra = fuentes[fila.persona] || {};
  const cruceEstado = estadoCruce(fila.persona);
  const rol = cargoTexto(fila);
  const proclamacion = {
    titulo: `Proclamado en asamblea para ${rol}`,
    fecha: fila.fecha_hecho || '',
    url: (fila.fuente_url || '').split(' | ')[0],
  };
  const progresiones = [...(extra.progresiones_extra || []), proclamacion];
  const frases = [];
  if (extra.descripcion_extra) frases.push(extra.descripcion_extra);
  frases.push(
    `${fila.persona} figura como ${rol}, en estado ${fila.estado_proceso || 'proclamada en asamblea'}. No hay inscripción ante el TSE en esta carga.`
  );
  if (cruce.dudosa[fila.persona]) frases.push(cruce.dudosa[fila.persona]);
  const descripcion = frases.slice(0, 3).join(' ');
  const faltó = [];
  if (!extra.fecha_nacimiento) faltó.push('fecha de nacimiento');
  if (!extra.profesion) faltó.push('profesión');
  if (!extra.foto) faltó.push('foto');
  faltó.push('situación legal');
  faltó.push('patrimonio declarado');
  if (!extra.ejes?.sesgo) faltó.push('eje izquierda-derecha');
  if (!extra.ejes?.economico) faltó.push('eje económico');
  if (!extra.ejes?.social) faltó.push('eje social');
  const confianza = extra.fecha_nacimiento && extra.profesion ? 'media' : 'baja';
  return {
    persona: fila.persona,
    partido: fila.partido,
    cruce: cruceEstado,
    nombre_en_codex: cruce.ya_tiene_ficha[fila.persona] || '',
    nota_dudosa: cruce.dudosa[fila.persona] || extra.dudosa_fuente?.valor || '',
    nota_dudosa_url: extra.dudosa_fuente?.url || '',
    descripcion,
    cargo: { valor: rol, url: proclamacion.url },
    rol_funcion: { valor: fila.estado_proceso || 'proclamada en asamblea', url: proclamacion.url },
    partido_campo: { valor: fila.partido, url: proclamacion.url },
    profesion: celda(extra.profesion),
    nacionalidad: celda(extra.nacionalidad),
    fecha_nacimiento: celda(extra.fecha_nacimiento),
    estado: { valor: 'Activo', url: proclamacion.url, nota: 'Se marca activo porque la proclamación está vigente en el conjunto. No hay otra fuente de estado civil o vital.' },
    periodo_activo: { valor: fila.fecha_hecho ? `desde ${fila.fecha_hecho}` : '', url: proclamacion.url },
    foto: celda(extra.foto),
    progresiones,
    situacion_legal: { valor: '', url: '' },
    patrimonio_declarado: { valor: '', url: '' },
    eje_sesgo: extra.ejes?.sesgo || { valor: '', base: '', url: '', confianza: '' },
    eje_economico: extra.ejes?.economico || { valor: '', base: '', url: '', confianza: '' },
    eje_social: extra.ejes?.social || { valor: '', base: '', url: '', confianza: '' },
    confianza,
    faltó: faltó.join('; '),
    fuente_proclamacion_permitida: dominioPermitido(proclamacion.url),
    busquedas_esta_pasada: extra._busquedas || 0,
    scrapes_esta_pasada: extra._scrapes || 0,
  };
});

const partidos = Object.entries(cruce.partidos).map(([sigla, ficha]) => ({
  sigla,
  cruce: ficha.estado,
  nombre_en_codex: ficha.nombre_codex,
  nota: ficha.nota || '',
  tipo_de_entidad: 'No se rellena de nuevo: la ficha existente ya trae Tipo de entidad o queda vacío si la ficha corta no lo tiene.',
  sector_ambito: 'Político',
  sitio_web: '',
  fecha_fundacion: '',
  logo: '',
  actores_vinculados: 'No se copian en este borrador. Están en la ficha cuando la búsqueda los devolvió.',
}));

const llamadas = {
  firecrawl_search: 3,
  firecrawl_scrape: 2,
  noticias_vizta: 1,
  nota: 'No se hizo un scrape por persona. Las 85 personas sin ficha y sin página propia quedaron solo con la proclamación ya leída. Erika Agustín se buscó y no apareció una biografía en las fuentes fijas. Nery Mazariegos se buscó en el Congreso y el perfil trae un apellido de más, así que queda dudoso.',
};

const salida = { generado: '2026-12-05', personas, partidos, llamadas };
mkdirSync(join(root, 'salida'), { recursive: true });
writeFileSync(join(root, 'salida/borrador-fichas.json'), JSON.stringify(salida, null, 2));

const encabezado = [
  'persona', 'partido', 'cruce', 'nombre_en_codex', 'descripcion',
  'cargo', 'cargo_url', 'profesion', 'profesion_url', 'nacionalidad', 'nacionalidad_url',
  'fecha_nacimiento', 'fecha_nacimiento_url', 'foto', 'foto_url',
  'situacion_legal', 'patrimonio_declarado',
  'eje_sesgo', 'eje_sesgo_url', 'eje_sesgo_confianza',
  'eje_economico', 'eje_social', 'eje_social_url', 'eje_social_confianza',
  'confianza', 'falto',
];
const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
const lineas = [encabezado.join(',')];
for (const p of personas) {
  lineas.push([
    p.persona, p.partido, p.cruce, p.nombre_en_codex, p.descripcion,
    p.cargo.valor, p.cargo.url, p.profesion.valor, p.profesion.url,
    p.nacionalidad.valor, p.nacionalidad.url, p.fecha_nacimiento.valor, p.fecha_nacimiento.url,
    p.foto.valor, p.foto.url, p.situacion_legal.valor, p.patrimonio_declarado.valor,
    p.eje_sesgo.valor, p.eje_sesgo.url, p.eje_sesgo.confianza,
    p.eje_economico.valor, p.eje_social.valor, p.eje_social.url, p.eje_social.confianza,
    p.confianza, p.faltó,
  ].map(esc).join(','));
}
writeFileSync(join(root, 'salida/borrador-fichas.csv'), lineas.join('\n'));

const conteo = personas.reduce((acc, p) => {
  acc[p.cruce] = (acc[p.cruce] || 0) + 1;
  return acc;
}, {});
console.log(JSON.stringify({ filas: personas.length, conteo, llamadas }, null, 2));
