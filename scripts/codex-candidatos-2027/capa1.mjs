#!/usr/bin/env node
/**
 * Capa 1, gratis: Wikipedia (API y resumen), Commons y el Congreso por HTTP.
 * No usa Firecrawl ni Exa. No escribe en el Codex ni en los conjuntos.
 *
 * Las noticias ya guardadas no se consultan aquí por nombre: esa búsqueda
 * del servicio sale a la web. El pulso del día, si existe data/pulso-dia.json,
 * solo se cruza en local.
 *
 * Uso: node scripts/codex-candidatos-2027/capa1.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const roster = JSON.parse(readFileSync(join(root, 'data/roster.json'), 'utf8'));
const cruce = JSON.parse(readFileSync(join(root, 'data/cruce-codex.json'), 'utf8'));
const pulsoPath = join(root, 'data/pulso-dia.json');
const pulso = existsSync(pulsoPath) ? JSON.parse(readFileSync(pulsoPath, 'utf8')) : [];
const cachePath = join(root, 'data/cache-capa1.json');
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};

const UA = 'PulseJournalCapa1/1.0 (electoral-research; local)';
const GUATEMALA_Q = 'Q774';
const STOP = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'do', 'van', 'von']);

function guardarCache() {
  writeFileSync(cachePath, JSON.stringify(cache));
}

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function http(url, { json = true } = {}) {
  if (cache[url]?.status === 200) return cache[url];
  let espera = 1100;
  for (let intento = 0; intento < 5; intento += 1) {
    await esperar(espera);
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: json ? 'application/json' : 'text/html' },
      redirect: 'follow',
    });
    if (res.status === 429) {
      espera = Math.min(espera * 2, 8000);
      continue;
    }
    const body = json ? await res.json().catch(() => null) : await res.text();
    const rec = { status: res.status, body, finalUrl: res.url };
    if (res.status === 200) cache[url] = rec;
    return rec;
  }
  return { status: 429, body: null, finalUrl: url };
}

function norm(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

function tokens(nombre) {
  return norm(nombre)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOP.has(t));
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

function anclaEnTexto(fila, texto) {
  const partes = [fila.partido, fila.siglas, fila.distrito, fila.municipio]
    .map(norm)
    .filter((s) => s && s.length > 3 && s !== 's/d');
  if (partes.some((a) => texto.includes(a))) return true;
  const c = norm(fila.cargo);
  if (c.includes('diput') && texto.includes('diputad')) return true;
  if (c.includes('alcald') && texto.includes('alcalde')) return true;
  if (c.includes('presid') && (texto.includes('presidenc') || texto.includes('candidat'))) return true;
  if (c.includes('vice') && texto.includes('vicepresid')) return true;
  if (c.includes('parlacen') && texto.includes('parlacen')) return true;
  return false;
}

function pareceOtraNacionalidad(texto) {
  const t = norm(texto);
  const otras = ['cubano', 'mexicano', 'espanol', 'colombiano', 'argentino', 'peruano', 'hondureno', 'salvadoreno', 'estadounidense'];
  const esGt = t.includes('guatemal');
  return otras.some((o) => t.includes(o)) && !esGt;
}

function evaluar(fila, summary, extracto) {
  const texto = `${summary.title || ''}\n${summary.description || ''}\n${summary.extract || ''}\n${extracto || ''}`;
  const tn = norm(texto);
  const nombreTokens = tokens(fila.persona);
  const presentes = nombreTokens.filter((t) => tn.includes(t));
  const titulo = norm(summary.title);
  const tituloCubre = nombreTokens.filter((t) => titulo.includes(t)).length >= Math.min(2, nombreTokens.length);
  const lead = norm(`${summary.description || ''} ${(summary.extract || '').slice(0, 320)}`);
  const identidadGt = lead.includes('guatemaltec') || lead.includes('de guatemala') || lead.includes('en guatemala');
  const anclaOk = anclaEnTexto(fila, tn);
  const homonimo = pareceOtraNacionalidad(lead) || summary.type === 'disambiguation' || (pareceOtraNacionalidad(texto) && !identidadGt);
  const nombreCompletoEnTitulo = nombreTokens.length >= 3 && nombreTokens.every((t) => titulo.includes(t));
  const aceptar = !homonimo && identidadGt && (nombreCompletoEnTitulo || (tituloCubre && anclaOk && presentes.length >= 2));
  return { aceptar, homonimo, identidadGt, anclaOk, tituloCubre, presentes };
}

function fotoCommons(summary) {
  const src = summary.originalimage?.source || summary.thumbnail?.source || '';
  if (!src) return null;
  const limpia = src.split('?')[0];
  if (!/upload\.wikimedia\.org|commons\.wikimedia\.org/.test(limpia)) return null;
  return limpia;
}

function fechaNacimiento(claims) {
  const v = claims?.P569?.find((c) => c.mainsnak?.datavalue?.value?.time);
  const time = v?.mainsnak?.datavalue?.value?.time || '';
  const m = time.match(/\+(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}

function esGuatemala(claims) {
  const paises = (claims?.P27 || []).map((c) => c.mainsnak?.datavalue?.value?.id);
  if (!paises.length) return null;
  return paises.includes(GUATEMALA_Q);
}

function profesionDesde(summary) {
  const d = summary.description || '';
  if (!d) return '';
  if (!/guatemal|pol[ií]tic|diputad|alcalde|abogad|empresari|ministr/i.test(`${d} ${summary.extract || ''}`)) return '';
  return d.charAt(0).toUpperCase() + d.slice(1);
}

function ejeDesde(extracto, url) {
  const t = extracto || '';
  const vacio = { valor: '', base: '', url: '', confianza: '' };
  const m = t.match(/[^.]*decreto 18-2022[^.]*\./i);
  if (!m) return { sesgo: vacio, economico: vacio, social: vacio };
  return {
    sesgo: vacio,
    economico: vacio,
    social: {
      valor: 'Conservador',
      base: m[0].trim(),
      url,
      confianza: 'media',
    },
  };
}

async function buscarWikipedia(fila) {
  const variantes = [
    `${fila.persona} Guatemala`,
    fila.persona,
  ];
  const vistos = new Set();
  const candidatos = [];
  const descartados = [];
  for (const q of variantes) {
    const url = `https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3&format=json&utf8=1`;
    const rec = await http(url);
    const hits = rec.body?.query?.search || [];
    for (const hit of hits) {
      if (vistos.has(hit.title)) continue;
      vistos.add(hit.title);
      const previo = norm(`${hit.title} ${hit.snippet || ''}`);
      const coinciden = tokens(fila.persona).filter((t) => previo.includes(t)).length;
      if (coinciden < 2) continue;
      const sumUrl = `https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`;
      const sum = await http(sumUrl);
      if (sum.status !== 200 || !sum.body?.title) continue;
      const adelanto = norm(`${sum.body.title} ${sum.body.description || ''} ${sum.body.extract || ''}`);
      if (tokens(fila.persona).filter((t) => adelanto.includes(t)).length < 2) {
        descartados.push({ title: sum.body.title, url: sum.body.content_urls?.desktop?.page || '', motivo: 'el título no corresponde a esta persona' });
        continue;
      }
      const exUrl = `https://es.wikipedia.org/w/api.php?action=query&prop=extracts|extlinks&exchars=1500&explaintext=1&ellimit=20&titles=${encodeURIComponent(hit.title)}&format=json&utf8=1`;
      const ex = await http(exUrl);
      const page = Object.values(ex.body?.query?.pages || {})[0] || {};
      const juicio = evaluar(fila, sum.body, page.extract || '');
      const item = {
        title: sum.body.title,
        url: sum.body.content_urls?.desktop?.page || `https://es.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
        summary: sum.body,
        extract: page.extract || '',
        extlinks: (page.extlinks || []).map((l) => l['*'] || l.url).filter(Boolean),
        juicio,
      };
      if (juicio.aceptar) candidatos.push(item);
      else if (juicio.presentes.length >= 2 || juicio.homonimo) descartados.push({
        title: item.title,
        url: item.url,
        motivo: juicio.homonimo
          ? 'homónimo: la página no queda como la persona de esta fila'
          : 'no cruza partido, cargo o departamento',
      });
      if (candidatos.length) break;
    }
    if (candidatos.length) break;
  }
  return { elegido: candidatos[0] || null, descartados };
}

async function wikidata(qid) {
  if (!qid) return null;
  const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}&props=claims&format=json`;
  const rec = await http(url);
  return rec.body?.entities?.[qid]?.claims || null;
}

async function leerCongreso(url) {
  if (!url) return { ok: false, motivo: 'sin_url' };
  const rec = await http(url, { json: false });
  const html = typeof rec.body === 'string' ? rec.body : '';
  if (/Incapsula|_Incapsula_Resource|robots" CONTENT="noindex/i.test(html) || html.length < 500) {
    return { ok: false, motivo: 'filtro_imperva', status: rec.status, url };
  }
  const texto = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
  const nacimiento = texto.match(/Fecha de [Nn]acimiento:?\s*(\d{2}-\d{2}-\d{4}|\d{4}-\d{2}-\d{2})/);
  const partido = texto.match(/Partido[^:]{0,40}:\s*([^.]{5,80})/);
  const distrito = texto.match(/Distrito[^:]{0,40}:\s*([^.]{3,80})/);
  const foto = html.match(/https?:\/\/www\.congreso\.gob\.gt\/assets\/uploads\/diputados\/[^"'\s]+/i);
  return {
    ok: true,
    url,
    nacimiento: nacimiento?.[1] || '',
    partido: partido?.[1]?.trim() || '',
    distrito: distrito?.[1]?.trim() || '',
    foto: foto?.[0] || '',
    texto: texto.slice(0, 500),
  };
}

function noticiaLocal(fila) {
  const n = norm(fila.persona);
  const hits = pulso.filter((item) => norm(`${item.titulo} ${item.resumen}`).includes(n));
  return hits;
}

function fichaVacia(fila, extra) {
  return !extra.fecha_nacimiento && !extra.profesion && !extra.foto && !(extra.progresiones_extra || []).length && !extra.descripcion_extra;
}

function armar(fila, wiki, congreso, noticias) {
  const extra = {};
  const fuentes = [];
  if (wiki?.elegido) {
    const s = wiki.elegido.summary;
    const url = wiki.elegido.url;
    fuentes.push({ fuente: 'wikipedia', url });
    const claims = wiki.claims;
    const pais = claims ? esGuatemala(claims) : null;
    if (pais !== false) {
      const nac = fechaNacimiento(claims);
      if (nac) extra.fecha_nacimiento = { valor: nac, url: `https://www.wikidata.org/wiki/${s.wikibase_item}` };
      const prof = profesionDesde(s);
      if (prof) extra.profesion = { valor: prof, url };
      const foto = fotoCommons(s);
      if (foto) extra.foto = { valor: foto, url, nota: 'Wikimedia Commons, vía el resumen de Wikipedia' };
      extra.descripcion_extra = (s.extract || '').split('\n')[0].slice(0, 420);
      const textoPartido = norm(`${s.extract || ''} ${wiki.elegido.extract || ''}`);
      const partido = norm(fila.partido);
      const siglas = norm(fila.siglas);
      if (partido && !textoPartido.includes(partido) && !(siglas && siglas.length > 2 && textoPartido.includes(siglas))) {
        extra.conflicto_partido = `La página de Wikipedia no menciona al partido ${fila.partido}.`;
      }
      extra.ejes = ejeDesde(wiki.elegido.extract, url);
      extra.wikipedia = { titulo: s.title, url };
    } else {
      wiki.descartados.push({ title: s.title, url, motivo: 'Wikidata no la marca como de Guatemala' });
      delete extra.descripcion_extra;
    }
  }
  if (congreso?.ok) {
    fuentes.push({ fuente: 'congreso', url: congreso.url });
    if (congreso.nacimiento && !extra.fecha_nacimiento) {
      const [d, m, y] = congreso.nacimiento.split('-');
      const iso = y?.length === 4 ? `${y}-${m}-${d}` : congreso.nacimiento;
      extra.fecha_nacimiento = { valor: iso, url: congreso.url };
    }
    if (congreso.foto) extra.foto_congreso = { valor: congreso.foto, url: congreso.url, nota: 'El Congreso bloquea el uso directo de la imagen.' };
    if (!extra.foto && congreso.foto) extra.foto = extra.foto_congreso;
  }
  if (noticias.length) {
    fuentes.push({ fuente: 'noticias_vizta', url: '' });
    extra.noticias = noticias.map((n) => ({ titulo: n.titulo, resumen: n.resumen }));
  }
  return { extra, fuentes };
}

const salidaPersonas = [];
const homonimos = [];
const mejoras = [];
let congresoIntentos = 0;
let congresoOk = 0;
let congresoBloqueado = 0;

for (const fila of roster) {
  const wiki = await buscarWikipedia(fila);
  let claims = null;
  if (wiki.elegido?.summary?.wikibase_item) {
    claims = await wikidata(wiki.elegido.summary.wikibase_item);
    wiki.claims = claims;
    if (esGuatemala(claims) === false) {
      wiki.descartados.push({
        title: wiki.elegido.summary.title,
        url: wiki.elegido.url,
        motivo: 'Wikidata no la marca como de Guatemala',
      });
      wiki.elegido = null;
    }
  }
  let congreso = { ok: false, motivo: 'sin_enlace' };
  const enlace = (wiki.elegido?.extlinks || []).find((u) => /congreso\.gob\.gt\/perfil_diputado\//.test(u));
  if (enlace) {
    congresoIntentos += 1;
    congreso = await leerCongreso(enlace);
    if (congreso.ok) congresoOk += 1;
    else if (congreso.motivo === 'filtro_imperva') congresoBloqueado += 1;
  }
  const noticias = noticiaLocal(fila);
  const { extra, fuentes } = armar(fila, wiki, congreso, noticias);
  if (wiki.descartados.length) {
    homonimos.push({ persona: fila.persona, partido: fila.partido, descartados: wiki.descartados });
  }
  const mejoro = !fichaVacia(fila, extra);
  if (mejoro) {
    mejoras.push({
      persona: fila.persona,
      fuentes: fuentes.map((f) => f.fuente),
    });
  }
  salidaPersonas.push({ fila, extra, fuentes, mejoro, wiki, congreso, noticias });
  guardarCache();
  process.stderr.write(`capa1 ${salidaPersonas.length}/${roster.length} ${fila.persona}\n`);
}
guardarCache();

function celda(dato) {
  if (!dato?.valor) return { valor: '', url: '' };
  return { valor: dato.valor, url: dato.url || '', nota: dato.nota || '' };
}

const personas = salidaPersonas.map(({ fila, extra, fuentes, mejoro, wiki, congreso }) => {
  const rol = cargoTexto(fila);
  const urlProclama = (fila.fuente_url || '').split(' | ')[0];
  const cruceEstado = cruce.ya_tiene_ficha[fila.persona]
    ? 'ya_tiene_ficha'
    : cruce.dudosa[fila.persona]
      ? 'dudosa'
      : 'sin_ficha';
  const frases = [];
  if (extra.descripcion_extra) frases.push(extra.descripcion_extra);
  frases.push(`${fila.persona} figura como ${rol}, en estado ${fila.estado_proceso || 'proclamada en asamblea'}. No hay inscripción ante el TSE en esta carga.`);
  if (!mejoro) frases.push('Sin más información pública (capa 1).');
  if (extra.conflicto_partido) frases.push(extra.conflicto_partido);
  if (cruce.dudosa[fila.persona]) frases.push(cruce.dudosa[fila.persona]);
  const ejes = extra.ejes || { sesgo: {}, economico: {}, social: {} };
  const faltó = [];
  if (!extra.fecha_nacimiento) faltó.push('fecha de nacimiento');
  if (!extra.profesion) faltó.push('profesión');
  if (!extra.foto) faltó.push('foto');
  faltó.push('situación legal', 'patrimonio declarado');
  if (!ejes.sesgo?.valor) faltó.push('eje izquierda-derecha');
  if (!ejes.economico?.valor) faltó.push('eje económico');
  if (!ejes.social?.valor) faltó.push('eje social');
  return {
    persona: fila.persona,
    partido: fila.partido,
    cruce: cruceEstado,
    nombre_en_codex: cruce.ya_tiene_ficha[fila.persona] || '',
    nota_dudosa: cruce.dudosa[fila.persona] || '',
    descripcion: frases.slice(0, 3).join(' '),
    cargo: { valor: rol, url: urlProclama },
    rol_funcion: { valor: fila.estado_proceso || 'proclamada en asamblea', url: urlProclama },
    partido_campo: { valor: fila.partido, url: urlProclama },
    profesion: celda(extra.profesion),
    nacionalidad: extra.descripcion_extra && /guatemaltec/i.test(extra.descripcion_extra)
      ? { valor: 'Guatemala', url: extra.wikipedia?.url || '' }
      : { valor: '', url: '' },
    fecha_nacimiento: celda(extra.fecha_nacimiento),
    estado: { valor: 'Activo', url: urlProclama },
    periodo_activo: { valor: fila.fecha_hecho ? `desde ${fila.fecha_hecho}` : '', url: urlProclama },
    foto: celda(extra.foto),
    progresiones: [
      {
        titulo: `Proclamado en asamblea para ${rol}`,
        fecha: fila.fecha_hecho || '',
        url: urlProclama,
      },
    ],
    situacion_legal: { valor: '', url: '' },
    patrimonio_declarado: { valor: '', url: '' },
    eje_sesgo: ejes.sesgo?.valor ? ejes.sesgo : { valor: '', base: '', url: '', confianza: '' },
    eje_economico: ejes.economico?.valor ? ejes.economico : { valor: '', base: '', url: '', confianza: '' },
    eje_social: ejes.social?.valor ? ejes.social : { valor: '', base: '', url: '', confianza: '' },
    confianza: extra.fecha_nacimiento && extra.profesion ? 'media' : 'baja',
    faltó: faltó.join('; '),
    capa1: {
      mejoro,
      fuentes,
      wikipedia: extra.wikipedia || null,
      congreso: congreso.ok ? congreso.url : congreso.motivo,
      homonimos_descartados: (wiki.descartados || []).map((d) => d.title),
    },
  };
});

const pendientes = salidaPersonas
  .filter(({ extra }) => fichaVacia({}, extra))
  .map(({ fila }) => {
    const lugar = fila.distrito || fila.municipio || 'Guatemala';
    return {
      persona: fila.persona,
      partido: fila.partido,
      cargo: fila.cargo,
      distrito: fila.distrito || '',
      municipio: fila.municipio || '',
      casilla: fila.casilla || '',
      fuente_proclamacion: (fila.fuente_url || '').split(' | ')[0],
      marca: 'sin más información pública (capa 1)',
      consultas: [
        `"${fila.persona}" ${fila.partido} ${lugar}`,
        `"${fila.persona}" ${fila.partido} diputado OR alcalde OR asamblea`,
      ],
    };
  });

const meta = {
  generado: '2026-12-06',
  capa: 1,
  firecrawl: 0,
  exa: 0,
  personas: roster.length,
  mejoraron: mejoras.length,
  pendientes_capa2: pendientes.length,
  por_fuente: mejoras.reduce((acc, m) => {
    for (const f of m.fuentes) acc[f] = (acc[f] || 0) + 1;
    return acc;
  }, {}),
  congreso: { intentos: congresoIntentos, leidos: congresoOk, bloqueados: congresoBloqueado },
  homonimos: homonimos.length,
  mejoras,
};

mkdirSync(join(root, 'salida'), { recursive: true });
writeFileSync(join(root, 'salida/borrador-fichas.json'), JSON.stringify({ ...meta, personas, homonimos }, null, 2));
writeFileSync(join(root, 'salida/pendientes-capa2.json'), JSON.stringify({ ...meta, pendientes }, null, 2));
writeFileSync(join(root, 'salida/homonimos-capa1.json'), JSON.stringify(homonimos, null, 2));

const encabezado = [
  'persona', 'partido', 'cruce', 'nombre_en_codex', 'descripcion',
  'cargo', 'cargo_url', 'profesion', 'profesion_url', 'nacionalidad', 'nacionalidad_url',
  'fecha_nacimiento', 'fecha_nacimiento_url', 'foto', 'foto_url',
  'situacion_legal', 'patrimonio_declarado',
  'eje_sesgo', 'eje_sesgo_url', 'eje_sesgo_confianza',
  'eje_economico', 'eje_social', 'eje_social_url', 'eje_social_confianza',
  'confianza', 'falto', 'capa1_fuentes',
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
    p.confianza, p.faltó, (p.capa1.fuentes || []).map((f) => f.fuente).join('|'),
  ].map(esc).join(','));
}
writeFileSync(join(root, 'salida/borrador-fichas.csv'), `${lineas.join('\n')}\n`);
console.log(JSON.stringify({ ...meta, mejoras: undefined }, null, 2));
