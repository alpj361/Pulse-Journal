// Eliminar la cuenta de quien llama (guía 5.1.1(v) de Apple).
//
// Orden:
//   1. Quién es: el JWT de la llamada. Solo se borra esa cuenta.
//   2. Qué archivos tiene en Storage (`archivos_de_cuenta`), antes de que el
//      borrado de la base deje de saber cuáles eran.
//   3. Si entró con Apple y la app manda un `authorizationCode` recién pedido,
//      se canjea por un refresh token y se revoca en Apple. Sin las claves de
//      Apple configuradas, este paso se salta y el resto sigue.
//   4. La base: `eliminar_mi_cuenta()`, llamada como el usuario.
//   5. Los archivos. Si alguno falla, la cuenta ya está borrada: se registra
//      y no se le muestra error a la persona.
//
// Secretos opcionales para el paso 3: APPLE_TEAM_ID, APPLE_KEY_ID,
// APPLE_PRIVATE_KEY (el .p8 completo), APPLE_CLIENT_ID (bundle id).

import { createClient } from 'npm:@supabase/supabase-js@2';
import { SignJWT, importPKCS8 } from 'npm:jose@5';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const responder = (status: number, cuerpo: Record<string, unknown>) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function revocarApple(codigo: string): Promise<'revocado' | 'sin_claves' | 'fallo'> {
  const teamId = Deno.env.get('APPLE_TEAM_ID');
  const keyId = Deno.env.get('APPLE_KEY_ID');
  const clave = Deno.env.get('APPLE_PRIVATE_KEY');
  const clientId = Deno.env.get('APPLE_CLIENT_ID') ?? 'com.standatpd.vizta';
  if (!teamId || !keyId || !clave) return 'sin_claves';

  try {
    const privada = await importPKCS8(clave.replace(/\\n/g, '\n'), 'ES256');
    const secreto = await new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: keyId })
      .setIssuer(teamId)
      .setSubject(clientId)
      .setAudience('https://appleid.apple.com')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privada);

    const canje = await fetch('https://appleid.apple.com/auth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: secreto,
        code: codigo,
        grant_type: 'authorization_code',
      }),
    });
    const tokens = await canje.json();
    const token = tokens.refresh_token ?? tokens.access_token;
    if (!canje.ok || !token) {
      console.warn('[eliminar-cuenta] canje con Apple falló:', canje.status, tokens.error);
      return 'fallo';
    }

    const revoca = await fetch('https://appleid.apple.com/auth/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: secreto,
        token,
        token_type_hint: tokens.refresh_token ? 'refresh_token' : 'access_token',
      }),
    });
    if (!revoca.ok) {
      console.warn('[eliminar-cuenta] revocación en Apple falló:', revoca.status);
      return 'fallo';
    }
    return 'revocado';
  } catch (e) {
    console.warn('[eliminar-cuenta] Apple:', (e as Error).message);
    return 'fallo';
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return responder(405, { error: 'metodo' });

  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return responder(401, { error: 'sin_sesion' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const comoUsuario = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // 1. Quién es.
  const { data: quien, error: errorQuien } = await comoUsuario.auth.getUser();
  const usuario = quien?.user;
  if (errorQuien || !usuario) return responder(401, { error: 'sin_sesion' });

  let cuerpo: { appleAuthorizationCode?: string } = {};
  try {
    cuerpo = await req.json();
  } catch {
    // Sin cuerpo: no hay código de Apple.
  }

  // 2. Sus archivos, antes de borrar la base.
  const { data: archivos, error: errorArchivos } = await admin.rpc('archivos_de_cuenta', { uid: usuario.id });
  if (errorArchivos) console.warn('[eliminar-cuenta] lista de archivos:', errorArchivos.message);

  // 3. Apple.
  const conApple = (usuario.identities ?? []).some((i) => i.provider === 'apple');
  let apple: string = conApple ? 'sin_codigo' : 'no_aplica';
  if (conApple && cuerpo.appleAuthorizationCode) apple = await revocarApple(cuerpo.appleAuthorizationCode);

  // 4. La base.
  const { error: errorBorrado } = await comoUsuario.rpc('eliminar_mi_cuenta');
  if (errorBorrado) {
    console.error('[eliminar-cuenta] base:', errorBorrado.message);
    return responder(500, { error: 'no_se_borro' });
  }

  // 5. Los archivos, por bucket y en tandas.
  const porBucket = new Map<string, string[]>();
  for (const a of (archivos ?? []) as { bucket: string; ruta: string }[]) {
    if (!porBucket.has(a.bucket)) porBucket.set(a.bucket, []);
    porBucket.get(a.bucket)!.push(a.ruta);
  }
  let borrados = 0;
  for (const [bucket, rutas] of porBucket) {
    for (let i = 0; i < rutas.length; i += 100) {
      const tanda = rutas.slice(i, i + 100);
      const { error } = await admin.storage.from(bucket).remove(tanda);
      if (error) console.warn(`[eliminar-cuenta] ${bucket}:`, error.message);
      else borrados += tanda.length;
    }
  }

  console.log(`[eliminar-cuenta] cuenta borrada; archivos ${borrados}; apple ${apple}`);
  return responder(200, { ok: true, archivos: borrados, apple });
});
