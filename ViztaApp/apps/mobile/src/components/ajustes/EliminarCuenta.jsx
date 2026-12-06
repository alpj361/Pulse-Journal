import { useState } from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { supabase } from '../../utils/supabase';
import { usePulseConnectionStore } from '../../state/pulseConnectionStore';
import { ACCENT } from '../theme';
import MorphingInfinity from '../MorphingInfinity';

/**
 * Eliminar la cuenta, desde la app (lo pide Apple: guía 5.1.1(v)).
 *
 * Dos confirmaciones: la primera explica qué se pierde, la segunda es el sí
 * definitivo. El borrado lo hace la base (`eliminar_mi_cuenta`), que solo
 * actúa sobre la cuenta de quien la llama; después se cierra la sesión.
 *
 * La cuenta es la misma del Portal web: borrarla aquí la borra también allá.
 */
export default function EliminarCuenta() {
  const disconnect = usePulseConnectionStore((s) => s.disconnect);
  const [borrando, setBorrando] = useState(false);

  const borrar = async () => {
    setBorrando(true);
    try {
      const { error } = await supabase.rpc('eliminar_mi_cuenta');
      if (error) throw error;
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
      'Se borran la cuenta, las notas, los posts guardados con su análisis y las preferencias. La misma cuenta del Portal web también se elimina.',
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
