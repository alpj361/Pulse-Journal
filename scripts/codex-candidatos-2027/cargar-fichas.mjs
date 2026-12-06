#!/usr/bin/env node
/**
 * Prepara la carga idempotente de fichas. No escribe en Supabase por sí solo:
 * deja salida/plan-carga.json. La aplicación usa la misma forma que
 * codex_universe_items, codex_progresiones, codex_relations y
 * dataset_row_codex_links.
 *
 * Uso: node scripts/codex-candidatos-2027/cargar-fichas.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const capa2 = JSON.parse(readFileSync(join(root, 'salida/capa2-tinyfish.json'), 'utf8'));
const capa1 = JSON.parse(readFileSync(join(root, 'salida/borrador-fichas.json'), 'utf8'));
const roster = JSON.parse(readFileSync(join(root, 'data/roster.json'), 'utf8'));

const PARTIDOS = {
  CABAL: { id: 'ea3383cb-2ba5-4520-9aee-1b2bc796f0f8', name: 'Cabal (CABAL)', tipo: 'Entidad' },
  CREO: { id: '8105fa84-486f-4753-a527-0e82ab173449', name: 'Compromiso, Renovación y Orden (CREO)', tipo: 'Entidad' },
  TODOS: { id: '0b16f60a-ec02-43cf-a871-b97a57afc7db', name: 'TODOS - TODOS', tipo: 'Entidad' },
  VIVA: { id: '59612b1a-b02a-46fb-aaba-b551a4484ece', name: 'Visión con Valores (VIVA)', tipo: 'Entidad' },
  SERVIR: { id: '629b82ff-7b0b-4523-9912-7f19bd4bc5e2', name: 'Servir (SERVIR)', tipo: 'Entidad' },
  UNE: { id: 'f2fd3674-5167-410e-ba23-de06f795f517', name: 'Unidad Nacional de la Esperanza (UNE)', tipo: 'Entidad' },
  Victoria: { id: '8f751160-138d-4ec7-9b93-eca18ac2bfd2', name: 'VICTORIA', tipo: 'Entidad' },
  'Nuevos Tiempos': { id: '04086bae-e967-41aa-a43d-f35e4a1f9665', name: 'Nuevos Tiempos (NT)', tipo: 'Entidad' },
};

const YA_TIENE = new Set([
  'Luis Fernando Aguirre Estrada',
  'Ivanna María Luján Padilla',
  'Héctor Adolfo Aldana Reyes',
  'Leonel Rodríguez Samayoa',
  'Armando Damián Castillo Alvarado',
  'Luis Miguel Ralda Moreno',
  'Carlos Pineda',
  'Shirley Rivera',
  'Manuel de Jesús Archila Cordón',
  'José Pablo Mendoza Franco',
  'Rafael Ernesto Díaz Aitkenhead',
  'Jazmín de la Vega',
  'Cristian Rodolfo Álvarez Y Álvarez',
]);

const DUDOSOS = new Set([
  'César Roberto Dávila',
  'Nery René Mazariegos',
  'Neto Bran',
]);

const porCapa2 = new Map(capa2.personas.map((p) => [p.persona, p]));
const porCapa1 = new Map((capa1.personas || []).map((p) => [p.persona, p]));

function valor(campo) {
  if (!campo) return '';
  if (typeof campo === 'string') return campo.trim();
  return String(campo.valor || '').trim();
}

function urlDe(campo) {
  if (!campo || typeof campo === 'string') return '';
  return campo.url || '';
}

function limpiarLegal(persona, texto, url) {
  if (persona === 'Ivanna María Luján Padilla') return { valor: '', url: '', nota: texto };
  if (persona === 'Selvin Boanerges García') {
    return {
      valor: 'El Ministerio Público lo señaló en el caso «plazas fantasma» del Congreso (2015-2016) y por presuntas contrataciones irregulares en el Registro de Información Catastral (2012-2015). El caso de plazas fantasma quedó sobreseído a su favor en 2022. En el del Registro de Información Catastral hubo falta de mérito en 2019. La prisión fue preventiva: estuvo privado de libertad más de un año y luego obtuvo un beneficio ambulatorio. Estas fuentes no registran una condena. Presunción de inocencia.',
      url: url || 'https://www.infobae.com/guatemala/2026/11/30/elecciones-guatemala-2027-cabal-proclama-binomio-presidencial-y-lista-de-diputados-con-senalamientos-de-corrupcion-y-sanciones-internacionales/',
      nota: '',
    };
  }
  if (!texto) return { valor: '', url: '', nota: '' };
  return { valor: texto, url, nota: '' };
}

function eje(campo, polos) {
  const v = valor(campo);
  if (!v || !campo?.base || !campo?.url) return null;
  const haciaDerecha = /derecha/i.test(v);
  const haciaIzq = /izquierda/i.test(v);
  const numero = haciaDerecha ? 35 : haciaIzq ? -35 : 0;
  if (!numero) return null;
  return {
    value: numero,
    nota: `${polos[0]} ↔ ${polos[1]}. Valor ${numero} (positivo hacia ${polos[1]}). Confianza ${campo.confianza || 'baja'}. Base: ${campo.base} Fuente: ${campo.url}`,
  };
}

function armar(fila) {
  const c2 = porCapa2.get(fila.persona) || {};
  const c1 = porCapa1.get(fila.persona) || {};
  const base = Object.keys(c2).length ? c2 : c1;
  const partido = PARTIDOS[fila.partido];
  const rol = valor(base.cargo) || `Proclamación por ${fila.partido}`;
  const fecha = fila.fecha_hecho || '';
  const fuente = (fila.fuente_url || '').split(' | ')[0];
  const mejoro = Boolean(c2.mejoro_capa2) || Boolean(c1.capa1?.mejoro);
  const corto = !mejoro;
  const legal = limpiarLegal(fila.persona, valor(base.situacion_legal), urlDe(base.situacion_legal));
  const notas = [];
  if (corto) notas.push('sin más información pública');
  if (legal.nota) notas.push(`Dato laboral, no es proceso penal: ${legal.nota}`);
  for (const s of base.senalamientos_no_judiciales || []) {
    if (s?.valor) notas.push(`Señalamiento no judicial: ${s.valor}${s.url ? ` Fuente: ${s.url}` : ''}`);
  }
  for (const conflicto of base.conflictos_fuentes || []) {
    const texto = typeof conflicto === 'string' ? conflicto : JSON.stringify(conflicto);
    notas.push(`Choque de fuentes: ${texto}`);
  }
  if (fila.persona === 'Neto Bran') {
    notas.push('No se unió a la ficha de Ernesto Bran Colindres: es otra persona. La identidad Ernest Steve Bran Montenegro sale de Wikipedia.');
  }
  if (fila.persona === 'César Roberto Dávila') {
    notas.push('No se unió a las fichas «César Roberto Dávila Córdova» ni «César Dávila». Esta ficha es nueva para la fila de 2027.');
  }
  if (fila.persona === 'Nery René Mazariegos') {
    notas.push('No se unió a otra ficha. El perfil del Congreso a nombre de Nery René Mazariegos López queda como duda de identidad.');
  }
  if (fila.persona === 'Héctor Adolfo Aldana Reyes') {
    notas.push('Choque de partido: el Congreso y La Hora lo ubican en Vamos; la proclamación de 2027 es por TODOS.');
  }

  const nombre = fila.persona === 'Neto Bran' && !corto
    ? 'Ernest Steve Bran Montenegro (Neto Bran)'
    : fila.persona;
  const profesion = fila.persona === 'Héctor Adolfo Aldana Reyes' ? 'Abogado' : valor(base.profesion);
  const descripcion = corto
    ? `${fila.persona} figura en la proclamación del ${fecha || 'una fecha no cerrada'} como ${rol}. No hay inscripción ante el TSE en esta carga. sin más información pública.`
    : `${nombre} figura en la proclamación del ${fecha || 'una fecha no cerrada'} como ${rol}. ${profesion ? `Profesión registrada: ${profesion}. ` : ''}No hay inscripción ante el TSE en esta carga.`.replace(/\s+/g, ' ').trim();

  const details = {
    carga_2027: fila.persona,
    'Rol / función': rol,
    Cargo: valor(base.cargo_actual) || rol,
    Estado: 'Activo',
  };
  const nota = notas.filter(Boolean).join(' ');
  if (nota) details['Nota de revisión'] = nota;
  if (fecha) details['Periodo activo'] = { from: fecha, gran: 'DD' };
  const nacionalidad = valor(base.nacionalidad) || (c1.nacionalidad?.valor || '');
  if (nacionalidad) details.Nacionalidad = nacionalidad;
  if (profesion) details['Profesión'] = profesion;
  const nacimiento = valor(base.fecha_nacimiento) || valor(c1.fecha_nacimiento);
  if (nacimiento) details['Fecha de nacimiento'] = nacimiento;
  if (legal.valor) details['Situación legal'] = legal.valor;
  if (partido) {
    details.Partido = partido;
    details['Afiliación'] = partido;
  }
  const sesgoRaw = eje(
    fila.persona === 'Héctor Adolfo Aldana Reyes'
      ? {
          valor: 'derecha',
          base: 'Simpatía declarada por el movimiento MAGA, citada por La Hora.',
          url: 'https://lahora.gt/nacionales/hloarca/2026/12/01/reciclaje-politico-todos-lanza-a-ex-semilla-y-a-ex-vamos-en-casillas-metropolitanas',
          confianza: 'baja',
        }
      : base.eje_sesgo,
    ['Izquierda', 'Derecha'],
  );
  if (sesgoRaw) {
    details['Sesgo / posición'] = { value: sesgoRaw.value };
    notas.push(sesgoRaw.nota);
    details['Nota de revisión'] = notas.filter(Boolean).join(' ');
  }
  const social = eje(base.eje_social, ['Conservador', 'Progresista']);
  if (social) {
    details['Eje social'] = { value: social.value };
    notas.push(social.nota);
    details['Nota de revisión'] = notas.filter(Boolean).join(' ');
  }
  const economico = eje(base.eje_economico, ['Estatista', 'Mercado']);
  if (economico) {
    details['Eje económico'] = { value: economico.value };
    notas.push(economico.nota);
    details['Nota de revisión'] = notas.filter(Boolean).join(' ');
  }

  const progresiones = [];
  const vistas = new Set();
  for (const p of base.progresiones || []) {
    const titulo = String(p.titulo || '').slice(0, 300);
    const cuando = String(p.fecha || '').slice(0, 20);
    const clave = `${titulo}|${cuando}`;
    if (!titulo || vistas.has(clave)) continue;
    vistas.add(clave);
    progresiones.push({
      titulo,
      fecha: cuando || null,
      fuente: (p.url || fuente || '').slice(0, 500),
      tipo: /proclam/i.test(titulo) ? 'nombramiento' : 'otro',
    });
  }

  const fotoUrl = valor(base.foto) || valor(c1.foto);
  const fotoFuente = urlDe(base.foto) || urlDe(c1.foto) || fotoUrl;
  const fotoOk = /wikimedia\.org|congreso\.gob\.gt/.test(fotoUrl);

  return {
    persona: fila.persona,
    nombre,
    modo: YA_TIENE.has(fila.persona) ? 'completar' : 'crear',
    dudoso: DUDOSOS.has(fila.persona),
    corto,
    partido: fila.partido,
    partido_ref: partido || null,
    descripcion,
    details,
    progresiones,
    foto: fotoOk ? { url: fotoUrl, url_origen: fotoFuente } : null,
    no_unir_a_otra_ficha: DUDOSOS.has(fila.persona),
  };
}

const plan = roster.map(armar);
writeFileSync(join(root, 'salida/plan-carga.json'), JSON.stringify({
  generado: '2026-12-06',
  cuenta: 'personal',
  partidos_usados: PARTIDOS,
  nota_partidos: 'Cabal: se usa «Cabal (CABAL)», la ficha con Tipo de entidad y Sector / ámbito. No se fusiona con «CABAL». VIVA: se usa «Visión con Valores (VIVA)», la ficha con esos campos. No se fusiona con «Partido Político Visión con Valores - VIVA».',
  conteo: {
    completar: plan.filter((p) => p.modo === 'completar').length,
    crear: plan.filter((p) => p.modo === 'crear').length,
    cortas: plan.filter((p) => p.corto).length,
    con_foto: plan.filter((p) => p.foto).length,
  },
  personas: plan,
}, null, 2));
console.log(JSON.stringify({
  personas: plan.length,
  completar: plan.filter((p) => p.modo === 'completar').length,
  crear: plan.filter((p) => p.modo === 'crear').length,
  cortas: plan.filter((p) => p.corto).length,
}, null, 2));
