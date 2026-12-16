import { useState } from 'react';
import { Alert, Platform, Text, TouchableOpacity, View } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Trash2 } from 'lucide-react-native';
import { supabase } from '../../utils/supabase';
import { usePulseConnectionStore } from '../../state/pulseConnectionStore';
import { ACCENT } from '../theme';
import MorphingInfinity from '../MorphingInfinity';

/**
 * Si la cuenta entró con Apple, pide a Apple un código nuevo para revocar el
 * acceso (Apple lo exige al eliminar la cuenta). Si la persona cancela el
 * diálogo de Apple o no aplica, se sigue sin código: la cuenta igual se borra.
 */
async function codigoDeApple() {
  if (Platform.OS !== 'ios') return null;
  try {
    const { data } = await supabase.auth.getUser();
    const conApple = (data?.user?.identities || []).some((i) => i.provider === 'apple');
    if (!conApple || !(await AppleAuthentication.isAvailableAsync())) return null;
    const credencial = await AppleAuthentication.signInAsync({ requestedScopes: [] });
    return credencial?.authorizationCode || null;
  } catch {
    return null;
  }
}

/**
 * Eliminar la cuenta, desde la app (lo pide Apple: guía 5.1.1(v)).
 *
 * Dos confirmaciones: la primera explica qué se pierde, la segunda es el sí
 * definitivo. El borrado lo hace la función `eliminar-cuenta`: revoca el acceso
 * con Apple, borra la base (`eliminar_mi_cuenta`, solo la cuenta de quien
 * llama) y los archivos en Storage; después se cierra la sesión.
 *
 * La cuenta es la misma del Portal web: borrarla aquí la borra también allá.
 */
export default function EliminarCuenta() {
  const disconnect = usePulseConnectionStore((s) => s.disconnect);
  const [borrando, setBorrando] = useState(false);

  const borrar = async () => {
    setBorrando(true);
    try {
      const appleAuthorizationCode = await codigoDeApple();
      const { data, error } = await supabase.functions.invoke('eliminar-cuenta', {
        body: appleAuthorizationCode ? { appleAuthorizationCode } : {},
      });
      if (error || !data?.ok) throw error || new Error(data?.error || 'sin_respuesta');
      await disconnect();
      Alert.alert('Cuenta eliminada', 'La cuenta y sus datos se borraron.');
    } catch (e) {
      console.warn('[EliminarCuenta] falló:', e?.message);
      Alert.alert('No se pudo eliminar la cuenta', 'Intenta de nuevo en un momento.');
    } finally {
      setBorrando(false);
    }
  };

  const confirmarDefinitivo = () =>
    Alert.alert('¿Eliminar la cuenta?', 'Esta acción no se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: borrar },
    ]);

  const pedir = () =>
    Alert.alert(
      'Eliminar cuenta',
      'Se borran la cuenta, las notas con sus fotos y audios, los posts guardados con su análisis y las preferencias. La misma cuenta del Portal web también se elimina.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Continuar', style: 'destructive', onPress: confirmarDefinitivo },
      ]
    );

  return (
    <View style={{ marginTop: 14, alignItems: 'center' }}>
      <TouchableOpacity
        onPress={pedir}
        disabled={borrando}
        accessibilityRole="button"
        accessibilityLabel="Eliminar cuenta"
        style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, opacity: borrando ? 0.6 : 1 }}
      >
        {borrando ? <MorphingInfinity size={15} color={ACCENT.red.ink} /> : <Trash2 size={14} color={ACCENT.red.ink} />}
        <Text style={{ fontSize: 13, fontWeight: '600', color: ACCENT.red.ink, marginLeft: 6 }}>
          {borrando ? 'Eliminando…' : 'Eliminar cuenta'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}
