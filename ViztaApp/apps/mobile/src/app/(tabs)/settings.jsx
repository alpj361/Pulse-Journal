import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Linking,
  InteractionManager,
} from 'react-native';
import { useState, useCallback, useRef, useEffect } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import appConfig from '../../../app.json';
import GlassCard from '../../components/GlassCard';
import { INK, ACCENT, chipStyle } from '../../components/theme';
import { PAPEL } from '../../components/codex/Papel';
import MorphingInfinity from '../../components/MorphingInfinity';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  LogOut,
  CheckCircle,
  BookOpen,
  FileText,
  User,
  Globe,
  ChevronDown,
  ChevronUp,
  X,
  Mail,
  Heart,
} from 'lucide-react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { usePulseConnectionStore } from '../../state/pulseConnectionStore';
import { appleDisponible } from '../../utils/appleAuth';
import * as Notifications from 'expo-notifications';
import { Avatar, AvatarBuilderModal } from '../../components/avatar';
import SeccionPlan from '../../components/ajustes/SeccionPlan';
import SeccionPerfil from '../../components/ajustes/SeccionPerfil';
import { puedeColaborar } from '../../components/colaboradores/piezas';
import { FUNCIONES } from '../../config/funciones';
import SeccionUso from '../../components/ajustes/SeccionUso';
import EliminarCuenta from '../../components/ajustes/EliminarCuenta';
import SeccionAnalisisAutomatico from '../../components/ajustes/SeccionAnalisisAutomatico';
import SeccionEtiquetasAutomaticas from '../../components/ajustes/SeccionEtiquetasAutomaticas';
import SeccionChangelog from '../../components/ajustes/SeccionChangelog';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * La versión, leída de `app.json` en vez de escrita a mano acá.
 *
 * Estaba fija como `'V.005'` — un string suelto sin relación con el
 * `app.json` real, que para cuando se encontró este archivo ya iba tres
 * versiones adelante (0.0.3 en el proyecto nativo, 0.0.5 en `app.json`, y esto
 * en pantalla diciendo la cuarta cosa). Cada subida de versión iba a requerir
 * acordarse de este archivo también, y ese acordarse es justo lo que fallaba.
 * Leyéndola de `Constants.expoConfig`, hay un solo lugar que declara la
 * versión y todos los demás la reflejan.
 */
// `0.0.9` se muestra V.009; `0.0.9.1`, V.0091; `0.0.9.9.1`, V.0099.1. Del cuarto
// número en adelante es de los archivos y no llega al build: iOS no acepta más de
// tres números en la versión, así que el build nativo sale de `ios.version` y
// `android.version` en `app.json`.
const [, , menor = '0', parche = '', ...resto] = appConfig.expo.version.split('.');
const APP_VERSION = `V.${menor.padStart(3, '0')}${parche}${resto.map((n) => `.${n}`).join('')}`;

function formatDate(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  return d.toLocaleDateString('es-GT', { day: 'numeric', month: 'long', year: 'numeric' });
}

// ─── Modal de login ───────────────────────────────────────────────────────────
function LoginModal({ visible, onClose, onSuccess }) {
  const insets = useSafeAreaInsets();
  const { isConnecting, error, connect, clearError } = usePulseConnectionStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleClose = () => {
    clearError();
    setEmail('');
    setPassword('');
    setShowPassword(false);
    onClose();
  };

  const handleConnect = async () => {
    if (!email.trim() || !password.trim()) return;
    clearError();
    const ok = await connect(email.trim(), password);
    if (ok) {
      handleClose();
      onSuccess?.();
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(28,43,34,0.28)', justifyContent: 'flex-end' }}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />

          <View style={{
            backgroundColor: PAPEL,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            borderTopWidth: 1,
            borderColor: 'rgba(28,43,34,0.08)',
            paddingBottom: insets.bottom + 24,
          }}>
            {/* Handle + close */}
            <View style={{ alignItems: 'center', paddingTop: 12, marginBottom: 8 }}>
              <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(28,43,34,0.15)' }} />
            </View>

            <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
              {/* Header */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
                <View>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: INK.title }}>
                    Iniciar sesión
                  </Text>
                  <Text style={{ fontSize: 13, color: INK.meta, marginTop: 3 }}>
                    Portal Web · Vizta
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={handleClose}
                  style={{
                    width: 34, height: 34, borderRadius: 17,
                    backgroundColor: 'rgba(28,43,34,0.05)',
                    alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  <X size={17} color={INK.meta} />
                </TouchableOpacity>
              </View>

              {/* Email */}
              <View style={{ marginBottom: 12 }}>
                <Text style={{ fontSize: 11, color: INK.meta, fontWeight: '700', letterSpacing: 0.5, marginBottom: 8 }}>
                  CORREO ELECTRÓNICO
                </Text>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: 'rgba(255,255,255,0.85)',
                  borderRadius: 13,
                  borderWidth: 1,
                  borderColor: 'rgba(28,43,34,0.12)',
                  paddingHorizontal: 14,
                  height: 50,
                }}>
                  <User size={16} color={INK.faint} />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="tu@correo.com"
                    placeholderTextColor={INK.faint}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={{ flex: 1, color: INK.title, fontSize: 15, marginLeft: 10 }}
                  />
                </View>
              </View>

              {/* Password */}
              <View style={{ marginBottom: 20 }}>
                <Text style={{ fontSize: 11, color: INK.meta, fontWeight: '700', letterSpacing: 0.5, marginBottom: 8 }}>
                  CONTRASEÑA
                </Text>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: 'rgba(255,255,255,0.85)',
                  borderRadius: 13,
                  borderWidth: 1,
                  borderColor: 'rgba(28,43,34,0.12)',
                  paddingHorizontal: 14,
                  height: 50,
                }}>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    placeholderTextColor={INK.faint}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={{ flex: 1, color: INK.title, fontSize: 15 }}
                  />
                  <TouchableOpacity onPress={() => setShowPassword((v) => !v)} style={{ padding: 4 }}>
                    {showPassword
                      ? <EyeOff size={18} color={INK.faint} />
                      : <Eye size={18} color={INK.faint} />
                    }
                  </TouchableOpacity>
                </View>
              </View>

              {/* Error */}
              {error ? (
                <View style={{
                  backgroundColor: 'rgba(239,68,68,0.1)',
                  borderRadius: 10,
                  padding: 12,
                  marginBottom: 16,
                  borderWidth: 1,
                  borderColor: 'rgba(239,68,68,0.2)',
                }}>
                  <Text style={{ fontSize: 13, color: ACCENT.red.ink, lineHeight: 18 }}>{error}</Text>
                </View>
              ) : null}

              {/* Connect button */}
              <TouchableOpacity
                onPress={handleConnect}
                disabled={isConnecting || !email.trim() || !password.trim()}
                style={{
                  backgroundColor:
                    isConnecting || !email.trim() || !password.trim()
                      ? 'rgba(28,43,34,0.25)'
                      : INK.title,
                  borderRadius: 14,
                  paddingVertical: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {isConnecting ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <MorphingInfinity size={18} color="#FFFFFF" />
                    <Text style={{ fontSize: 15, fontWeight: '700', color: '#FFFFFF', marginLeft: 10 }}>
                      Conectando...
                    </Text>
                  </View>
                ) : (
                  <Text style={{ fontSize: 15, fontWeight: '700', color: '#FFFFFF' }}>
                    Conectar
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ─── Modal de Términos y Condiciones ─────────────────────────────────────────
function TermsModal({ visible, onClose }) {
  const insets = useSafeAreaInsets();

  const sections = [
    {
      title: '1. Sobre Vizta',
      content:
        'Vizta es una herramienta digital hecha por StandAtPD, un colectivo diseñador de herramientas digitales enfocado en la comunicación. Es una aplicación de noticias e información pública para usuarios en Guatemala y Centroamérica. Su uso es gratuito y no requiere registro.',
    },
    {
      title: '2. Uso de la aplicación',
      content:
        'Al usar la app, aceptas utilizarla de forma legal y responsable. Está diseñada para informar, no para sustituir criterio profesional en ningún ámbito.',
    },
    {
      title: '3. Contenido y pluralidad',
      content:
        'El contenido mostrado en Vizta proviene de diferentes medios de comunicación y fuentes públicas de la web. Esta información no garantiza ser la verdad absoluta — su propósito es ofrecer distintos puntos de vista para que el usuario forme su propio criterio. No nos hacemos responsables por la veracidad del contenido de terceros.',
    },
    {
      title: '4. Curación de fuentes',
      content:
        'El contenido se cuida y selecciona a partir de medios y fuentes ampliamente reconocidos en el país. Si deseas sugerir un medio adicional, puedes solicitarlo escribiéndonos a contacto@standatpd.com — toda solicitud será revisada y deberá ser aprobada antes de ser integrada.',
    },
    {
      title: '5. Propiedad intelectual',
      content:
        'El diseño, marca, código y funcionalidades propias de Vizta son creación de nuestro equipo. El contenido de noticias pertenece a sus respectivos autores y medios. Queda prohibida la reproducción comercial sin autorización.',
    },
    {
      title: '6. Privacidad',
      content:
        'Vizta no recopila datos personales de usuarios sin cuenta. Si conectas el Portal Web, se usa tu correo electrónico únicamente para autenticación. No compartimos datos con terceros con fines comerciales.',
    },
    {
      title: '7. Búsqueda con Inteligencia Artificial',
      content:
        'Vizta incluye una función de búsqueda de personas en el Codex mediante inteligencia artificial. Al ingresar un nombre, este se envía como consulta a motores de búsqueda e IA para obtener información pública disponible en internet. El nombre ingresado se usa exclusivamente para ejecutar la búsqueda y no se almacena ni asocia a tu perfil. Los resultados provienen de fuentes públicas y no garantizamos su exactitud.',
    },
    {
      title: '8. Posts y guardado de contenido',
      content:
        'Vizta permite guardar artículos y enlaces como posts en tu perfil. Esta función actúa como un marcador personal (bookmark) de contenido web. Los posts que guardes se almacenan asociados a tu cuenta en el Portal Web si estás conectado. Puedes eliminarlos en cualquier momento. No vendemos ni compartimos esta información con terceros.',
    },
    {
      title: '9. Sin suscripciones',
      content:
        'Vizta no ofrece ni cobra suscripciones. Todas las funciones de la app son completamente gratuitas. El Portal Web es una herramienta separada en acceso cerrado para periodistas y comunicadores.',
    },
    {
      title: '10. Limitación de responsabilidad',
      content:
        'No garantizamos disponibilidad continua del servicio. La app se ofrece "tal como está". No somos responsables por decisiones tomadas basadas en el contenido de la aplicación.',
    },
    {
      title: '11. Cambios en los términos',
      content:
        'Podemos actualizar estos términos en cualquier momento. Los cambios se notificarán mediante actualizaciones de la app. El uso continuado de Vizta implica la aceptación de los términos vigentes.',
    },
    {
      title: '12. Contacto',
      content:
        'Para dudas o consultas sobre estos términos, escríbenos a: contacto@standatpd.com',
    },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(28,43,34,0.28)', justifyContent: 'flex-end' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={{
          backgroundColor: PAPEL,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          borderTopWidth: 1,
          borderColor: 'rgba(28,43,34,0.08)',
          maxHeight: '90%',
          paddingBottom: insets.bottom + 16,
        }}>
          {/* Handle */}
          <View style={{ alignItems: 'center', paddingTop: 12, marginBottom: 4 }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(28,43,34,0.15)' }} />
          </View>

          {/* Header */}
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 24,
            paddingTop: 12,
            paddingBottom: 16,
            borderBottomWidth: 1,
            borderColor: 'rgba(28,43,34,0.08)',
          }}>
            <View>
              <Text style={{ fontSize: 20, fontWeight: '800', color: INK.title }}>
                Términos y Condiciones
              </Text>
              <Text style={{ fontSize: 12, color: INK.faint, marginTop: 3 }}>
                Vizta · StandAtPD
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={{
                width: 34, height: 34, borderRadius: 17,
                backgroundColor: 'rgba(28,43,34,0.05)',
                alignItems: 'center', justifyContent: 'center',
              }}
            >
              <X size={17} color={INK.meta} />
            </TouchableOpacity>
          </View>

          {/* Content */}
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 32 }}
            showsVerticalScrollIndicator={false}
          >
            <Text style={{ fontSize: 12, color: INK.meta, marginBottom: 20, lineHeight: 18 }}>
              Última actualización: abril 2026 · Versión Alpha
            </Text>

            {sections.map((section, i) => (
              <View key={i} style={{ marginBottom: 20 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: INK.title, marginBottom: 6 }}>
                  {section.title}
                </Text>
                <Text style={{ fontSize: 14, color: INK.meta, lineHeight: 22 }}>
                  {section.content}
                </Text>
              </View>
            ))}

            <View style={{
              backgroundColor: ACCENT.neutral.tint,
              borderRadius: 12,
              padding: 14,
              borderWidth: 1,
              borderColor: 'rgba(28,43,34,0.08)',
              marginTop: 4,
            }}>
              <Text style={{ fontSize: 12, color: INK.meta, lineHeight: 18, textAlign: 'center' }}>
                Al usar Vizta aceptas estos términos.{'\n'}
                <Text style={{ color: INK.title }}>contacto@standatpd.com</Text>
              </Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ─── Modal de Política de Privacidad ─────────────────────────────────────────
function PrivacyModal({ visible, onClose }) {
  const insets = useSafeAreaInsets();

  const sections = [
    {
      title: '1. Sin recopilación de datos',
      content:
        'Vizta no recopila, almacena ni comparte datos personales de sus usuarios. No usamos cookies de rastreo, no tenemos analíticas de comportamiento ni vendemos información a terceros.',
    },
    {
      title: '2. Uso sin cuenta',
      content:
        'Todas las funciones principales de Vizta son accesibles sin necesidad de crear una cuenta o proporcionar ningún dato personal.',
    },
    {
      title: '3. Portal Web',
      content:
        'El Portal Web es la plataforma de donde nació Vizta. Es un servicio con sus propios términos y condiciones de uso, independientes a los de esta app. Si decides conectarlo, tu correo electrónico se usa únicamente para autenticarte. Puedes desconectarte en cualquier momento desde Ajustes.',
    },
    {
      title: '4. Posts y bookmarks',
      content:
        'Si guardas artículos o enlaces como posts desde la app, estos se almacenan en tu cuenta del Portal Web (si estás conectado). Esta información es exclusivamente tuya: no la compartimos con terceros ni la usamos con fines publicitarios. Puedes eliminar tus posts en cualquier momento.',
    },
    {
      title: '5. Vizta Chat',
      content:
        'Las consultas que realizas en el chat de IA se envían a servicios externos de inteligencia artificial para generar respuestas. Estas consultas se usan únicamente para procesar tu pregunta puntual y no se asocian a tu identidad. Si tienes el Portal Web conectado, el chat puede guardar contexto de conversaciones anteriores para mejorar tus respuestas futuras. Puedes desconectar el Portal Web en cualquier momento desde Ajustes para borrar este contexto.',
    },
    {
      title: '6. Memoria de conversación',
      content:
        'Si estás conectado al Portal Web, Vizta puede conservar un historial resumido de tus conversaciones con la IA para personalizar futuras respuestas. Este historial está asociado únicamente a tu cuenta y no se comparte con terceros. Puedes eliminar este contexto desconectando tu cuenta desde Ajustes.',
    },
    {
      title: '7. Notificaciones',
      content:
        'Vizta puede solicitarte permiso para enviarte notificaciones push. Si aceptas, se genera un token de dispositivo que se usa exclusivamente para enviar notificaciones de la app. Este token no se vende ni comparte con terceros. Puedes revocar este permiso en cualquier momento desde la configuración de tu dispositivo.',
    },
    {
      title: '8. Contenido de terceros',
      content:
        'La app muestra contenido proveniente de medios de comunicación externos. Estos medios pueden tener sus propias políticas de privacidad. Vizta no tiene control sobre el contenido ni las prácticas de esos sitios.',
    },
    {
      title: '9. Cambios a esta política',
      content:
        'Esta política puede actualizarse conforme Vizta expanda sus funcionalidades. Cualquier cambio relevante en el manejo de datos será notificado mediante una actualización de la app. Te recomendamos revisar esta sección periódicamente.',
    },
    {
      title: '10. Contacto',
      content:
        'Si tienes preguntas sobre privacidad, escríbenos a: contacto@standatpd.com',
    },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(28,43,34,0.28)', justifyContent: 'flex-end' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={{
          backgroundColor: PAPEL,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          borderTopWidth: 1,
          borderColor: 'rgba(16,185,129,0.2)',
          maxHeight: '90%',
          paddingBottom: insets.bottom + 16,
        }}>
          {/* Handle */}
          <View style={{ alignItems: 'center', paddingTop: 12, marginBottom: 4 }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(28,43,34,0.15)' }} />
          </View>

          {/* Header */}
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 24,
            paddingTop: 12,
            paddingBottom: 16,
            borderBottomWidth: 1,
            borderColor: 'rgba(28,43,34,0.08)',
          }}>
            <View>
              <Text style={{ fontSize: 20, fontWeight: '800', color: INK.title }}>
                Política de Privacidad
              </Text>
              <Text style={{ fontSize: 12, color: INK.faint, marginTop: 3 }}>
                Vizta · StandAtPD
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={{
                width: 34, height: 34, borderRadius: 17,
                backgroundColor: 'rgba(28,43,34,0.05)',
                alignItems: 'center', justifyContent: 'center',
              }}
            >
              <X size={17} color={INK.meta} />
            </TouchableOpacity>
          </View>

          {/* Content */}
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 32 }}
            showsVerticalScrollIndicator={false}
          >
            <Text style={{ fontSize: 12, color: INK.meta, marginBottom: 20, lineHeight: 18 }}>
              Última actualización: abril 2026 · Versión Alpha
            </Text>

            {/* Highlight box */}
            <View style={{
              backgroundColor: 'rgba(16,185,129,0.08)',
              borderRadius: 12,
              padding: 14,
              borderWidth: 1,
              borderColor: 'rgba(16,185,129,0.2)',
              marginBottom: 24,
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: 10,
            }}>
              <Text style={{ fontSize: 18 }}>🔒</Text>
              <Text style={{ fontSize: 13, color: 'rgba(110,231,183,0.9)', lineHeight: 20, flex: 1, fontWeight: '600' }}>
                Vizta no recopila ni vende datos personales. Tu privacidad es una prioridad.
              </Text>
            </View>

            {sections.map((section, i) => (
              <View key={i} style={{ marginBottom: 20 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: ACCENT.green.ink, marginBottom: 6 }}>
                  {section.title}
                </Text>
                <Text style={{ fontSize: 14, color: INK.meta, lineHeight: 22 }}>
                  {section.content}
                </Text>
              </View>
            ))}

            <View style={{
              backgroundColor: 'rgba(16,185,129,0.06)',
              borderRadius: 12,
              padding: 14,
              borderWidth: 1,
              borderColor: 'rgba(16,185,129,0.15)',
              marginTop: 4,
            }}>
              <Text style={{ fontSize: 12, color: INK.meta, lineHeight: 18, textAlign: 'center' }}>
                ¿Tienes preguntas sobre tu privacidad?{'\n'}
                <Text style={{ color: ACCENT.green.ink }}>contacto@standatpd.com</Text>
              </Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ─── Modal de Apoyo ───────────────────────────────────────────────────────────
function SupportModal({ visible, onClose }) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(28,43,34,0.28)', justifyContent: 'flex-end' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={{
          backgroundColor: PAPEL,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          borderTopWidth: 1,
          borderColor: 'rgba(244,114,182,0.2)',
          maxHeight: '90%',
          paddingBottom: insets.bottom + 16,
        }}>
          {/* Handle */}
          <View style={{ alignItems: 'center', paddingTop: 12, marginBottom: 4 }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(28,43,34,0.15)' }} />
          </View>

          {/* Header */}
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 24,
            paddingTop: 12,
            paddingBottom: 16,
            borderBottomWidth: 1,
            borderColor: 'rgba(28,43,34,0.08)',
          }}>
            <View>
              <Text style={{ fontSize: 20, fontWeight: '800', color: INK.title }}>
                Apoyo
              </Text>
              <Text style={{ fontSize: 12, color: INK.faint, marginTop: 3 }}>
                Únete a la misión
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={{
                width: 34, height: 34, borderRadius: 17,
                backgroundColor: 'rgba(28,43,34,0.05)',
                alignItems: 'center', justifyContent: 'center',
              }}
            >
              <X size={17} color={INK.meta} />
            </TouchableOpacity>
          </View>

          {/* Content */}
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: 32 }}
            showsVerticalScrollIndicator={false}
          >
            {/* Icon */}
            <View style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              backgroundColor: 'rgba(244,114,182,0.12)',
              borderWidth: 1,
              borderColor: 'rgba(244,114,182,0.25)',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 20,
            }}>
              <Heart size={24} color={ACCENT.pink.ink} />
            </View>

            <Text style={{ fontSize: 15, color: INK.body, lineHeight: 26, marginBottom: 28 }}>
              Siempre estamos buscando personas que nos apoyen a lograr la misión de diversificar los puntos de vista y poder tener una amplia variedad de noticias.{'\n\n'}
              Si deseas colaborar, no dudes en escribirnos con tus datos y razón de interés.
            </Text>

            {/* Account info */}
            <View style={{
              backgroundColor: ACCENT.neutral.tint,
              borderRadius: 14,
              padding: 16,
              marginBottom: 24,
              borderWidth: 1,
              borderColor: 'rgba(28,43,34,0.08)',
            }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: INK.title, letterSpacing: 0.5, marginBottom: 8 }}>
                ¿CÓMO PUEDO CREAR UNA CUENTA?
              </Text>
              <Text style={{ fontSize: 13, color: INK.body, lineHeight: 20 }}>
                Vizta es gratuita y no requiere cuenta. El Portal Web funciona por invitación, pero cualquier usuario puede registrarse y solicitar acceso en:
              </Text>
              <TouchableOpacity
                onPress={() => Linking.openURL('https://jornal.standatpd.com')}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginTop: 12,
                  gap: 6,
                }}
              >
                <Globe size={13} color={INK.title} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: INK.title }}>
                  jornal.standatpd.com
                </Text>
              </TouchableOpacity>
            </View>

            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              marginTop: 4,
            }}>
              <Mail size={14} color="rgba(244,114,182,0.6)" />
              <Text style={{ fontSize: 13, color: INK.body, lineHeight: 20 }}>
                Escríbenos a{' '}
                <Text style={{ color: ACCENT.pink.ink, fontWeight: '700' }}>contacto@standatpd.com</Text>
              </Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ─── FAQ Item colapsable ──────────────────────────────────────────────────────
function FaqItem({ question, children }) {
  const [open, setOpen] = useState(false);

  return (
    <GlassCard radius={16}>
      <TouchableOpacity
        onPress={() => setOpen((v) => !v)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          padding: 18,
        }}
        activeOpacity={0.7}
      >
        <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: INK.title, lineHeight: 20 }}>
          {question}
        </Text>
        {open
          ? <ChevronUp size={17} color={INK.meta} />
          : <ChevronDown size={17} color={INK.meta} />
        }
      </TouchableOpacity>

      {open && (
        <View style={{
          paddingHorizontal: 18,
          paddingBottom: 18,
          borderTopWidth: 1,
          borderColor: 'rgba(28,43,34,0.08)',
        }}>
          {children}
        </View>
      )}
    </GlassCard>
  );
}

// ─── Pantalla principal ───────────────────────────────────────────────────────
export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { isConnected, connectedUser, connectedAt, disconnect, connectWithApple } =
    usePulseConnectionStore();

  // El botón de Apple solo existe si el dispositivo puede mostrarlo. En un
  // iPad viejo o en Android no aparece nada, en vez de un botón que al tocarlo
  // falla.
  const [hayApple, setHayApple] = useState(false);
  useEffect(() => {
    let vivo = true;
    appleDisponible()
      .then((ok) => vivo && setHayApple(ok))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [avatarConfig, setAvatarConfig] = useState(null);
  const [showAvatarBuilder, setShowAvatarBuilder] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('@pulzos_avatar').then(json => {
      if (json) setAvatarConfig(JSON.parse(json));
    });
  }, []);


  const initials = connectedUser?.email
    ? connectedUser.email.slice(0, 2).toUpperCase()
    : '??';

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="dark" />

      <LoginModal
        visible={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onSuccess={() => setShowLoginModal(false)}
      />

      <TermsModal
        visible={showTermsModal}
        onClose={() => setShowTermsModal(false)}
      />

      <PrivacyModal
        visible={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
      />

      <SupportModal
        visible={showSupportModal}
        onClose={() => setShowSupportModal(false)}
      />

      <AvatarBuilderModal
        visible={showAvatarBuilder}
        onClose={() => setShowAvatarBuilder(false)}
        onSave={async (cfg) => {
          await AsyncStorage.setItem('@pulzos_avatar', JSON.stringify(cfg));
          setAvatarConfig(cfg);
        }}
        initialConfig={avatarConfig}
        seed={connectedUser?.email}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: insets.top + 20,
          // Lo último sube por encima del orbe, que flota sobre la página.
          paddingBottom: insets.bottom + 140,
          paddingHorizontal: 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Volver ──
          *
          * Ajustes es una pestaña, no una pila, así que no hay gesto de
          * deslizar desde el borde que la cierre: sin este botón se entra y no
          * se sale. Va arriba a la izquierda, donde iOS pone el retorno en
          * cualquier pantalla que se haya abierto encima de otra.
          *
          * `canGoBack` antes de `back`: si alguien llegara acá sin historial
          * —un enlace directo, un reinicio en esta ruta— `back()` no haría
          * nada y el botón sería decorativo. El feed es el destino de reposo,
          * así que ahí cae. */}
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Volver al feed"
          style={({ pressed }) => ({
            alignSelf: 'flex-start',
            marginBottom: 14,
            marginLeft: -6,
            padding: 6,
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <ArrowLeft size={24} color={INK.title} strokeWidth={2.2} />
        </Pressable>

        {/* ── Header + versión ── */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 32 }}>
          <View>
            <Text style={{ fontSize: 32, fontWeight: '800', color: INK.title, letterSpacing: -0.5 }}>
              Ajustes
            </Text>
            <Text style={{ fontSize: 15, color: INK.meta, marginTop: 4 }}>
              Vizta App
            </Text>
          </View>
          <View style={{
            ...chipStyle(ACCENT.neutral.tint, 'rgba(28,43,34,0.12)'),
            borderRadius: 10,
            paddingHorizontal: 12,
            paddingVertical: 6,
            marginTop: 6,
          }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: INK.title, letterSpacing: 0.5 }}>
              {APP_VERSION}
            </Text>
          </View>
        </View>

        {/* ── Visión ── */}
        <View style={{ marginBottom: 24 }}>
          <GlassCard radius={20} accent={INK.body} wash="rgba(28,43,34,0.025)">
            <View style={{ padding: 22 }}>
              <Text style={{
                fontSize: 13,
                color: INK.body,
                lineHeight: 22,
                fontStyle: 'italic',
              }}>
                "Vizta es una herramienta nacida de la conexión entre la tecnología y la comunicación, espacios para empoderar la fiscalización y co-existencia de diferentes medios de noticias. La información es pública y siempre deberá de serlo."
              </Text>
            </View>
          </GlassCard>
        </View>

        {/* ── Portal Web: conectado o botón ── */}
        <View style={{ marginBottom: 24 }}>
          <Text style={{ fontSize: 12, color: INK.meta, fontWeight: '700', letterSpacing: 0.5, marginBottom: 12 }}>
            PORTAL WEB
          </Text>

          {isConnected ? (
            /* Estado conectado */
            <GlassCard radius={20} accent={ACCENT.green.ink} wash="rgba(22,163,74,0.05)">
              <View style={{ padding: 20 }}>
                {/* Avatar row */}
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
                  <TouchableOpacity
                    onPress={() => setShowAvatarBuilder(true)}
                    style={{ marginRight: 12 }}
                    activeOpacity={0.8}
                  >
                    <Avatar
                      seed={connectedUser?.email}
                      config={avatarConfig}
                      size={44}
                      showBorder={false}
                    />
                    <View style={{
                      position: 'absolute', bottom: -2, right: -2,
                      width: 18, height: 18, borderRadius: 9,
                      backgroundColor: INK.title,
                      alignItems: 'center', justifyContent: 'center',
                      borderWidth: 1.5, borderColor: '#FFFFFF',
                    }}>
                      <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800', lineHeight: 14 }}>+</Text>
                    </View>
                  </TouchableOpacity>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: INK.title }} numberOfLines={1}>
                      {connectedUser?.email}
                    </Text>
                    {connectedUser?.role === 'admin' && (
                      <Text style={{ fontSize: 12, color: INK.title, marginTop: 2 }}>
                        Administrador
                      </Text>
                    )}
                  </View>
                  <View style={{
                    ...chipStyle(ACCENT.green.tint, 'rgba(22,163,74,0.24)'),
                    paddingHorizontal: 9,
                  }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: ACCENT.green.ink }}>Activo</Text>
                  </View>
                </View>

                {connectedAt && (
                  <Text style={{ fontSize: 12, color: INK.faint, marginBottom: 16 }}>
                    Conectado desde el {formatDate(connectedAt)}
                  </Text>
                )}

                {/* Unlocked. La lista nombra el wiki y el Codex: sin espacios no se muestra. */}
                {FUNCIONES.espacios ? (
                <View style={{
                  backgroundColor: 'rgba(28,43,34,0.04)',
                  borderRadius: 12,
                  padding: 14,
                  marginBottom: 16,
                  borderWidth: 1,
                  borderColor: 'rgba(28,43,34,0.07)',
                }}>
                  <Text style={{ fontSize: 11, color: INK.meta, fontWeight: '700', letterSpacing: 0.5, marginBottom: 10 }}>
                    EN LA APP TIENES ACCESO A:
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 7 }}>
                    <CheckCircle size={14} color={ACCENT.green.ink} />
                    <BookOpen size={13} color={INK.title} style={{ marginLeft: 8 }} />
                    <Text style={{ fontSize: 13, color: INK.body, marginLeft: 6 }}>Wiki personal</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <CheckCircle size={14} color={ACCENT.green.ink} />
                    <FileText size={13} color={INK.title} style={{ marginLeft: 8 }} />
                    <Text style={{ fontSize: 13, color: INK.body, marginLeft: 6 }}>Codex de documentos</Text>
                  </View>
                </View>
                ) : null}

                <TouchableOpacity
                  onPress={() => {
                    console.log('[Settings] Cerrar sesión pressed');
                    // Run disconnect AFTER all pending interactions/animations finish
                    // to prevent expo-router crash when tab href changes mid-render
                    InteractionManager.runAfterInteractions(() => {
                      console.log('[Settings] InteractionManager fired → calling disconnect()');
                      disconnect();
                    });
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: ACCENT.red.tint,
                    borderRadius: 12,
                    paddingVertical: 13,
                    borderWidth: 1,
                    borderColor: 'rgba(220,38,38,0.2)',
                  }}
                >
                  <LogOut size={15} color={ACCENT.red.ink} />
                  <Text style={{ fontSize: 14, fontWeight: '700', color: ACCENT.red.ink, marginLeft: 7 }}>
                    Cerrar sesión
                  </Text>
                </TouchableOpacity>

                <EliminarCuenta />
              </View>
            </GlassCard>
          ) : (
            /* Entrar. Dos puertas a lo mismo: Apple crea una cuenta de solo
               móvil (`user_type: 'phone'`), el Portal es para quien ya tiene
               cuenta en la web. */
            <View style={{ gap: 12 }}>
              {hayApple ? (
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                  buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                  cornerRadius={18}
                  style={{ width: '100%', height: 54 }}
                  onPress={() => {
                    connectWithApple();
                  }}
                />
              ) : null}

              <TouchableOpacity
              onPress={() => setShowLoginModal(true)}
              activeOpacity={0.85}
              style={{
                borderRadius: 18,
                overflow: 'hidden',
                shadowColor: '#1E3326',
                shadowOpacity: 0.28,
                shadowRadius: 16,
                shadowOffset: { width: 0, height: 8 },
                elevation: 6,
              }}
            >
              <LinearGradient
                colors={['#4A7A59', '#2F5640']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 18, gap: 10 }}
              >
                <Globe size={20} color="#fff" />
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#fff', letterSpacing: 0.2 }}>
                  Conectar con Portal Web
                </Text>
              </LinearGradient>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ── Planes: un menú plegado más, como los de abajo. Sin muro de
             pago: se vende acá, donde se viene a ver la cuenta.

             Solo para cuentas Beta con sesión. Quien entra a probar —sin
             cuenta, o con una cuenta Alpha— no ve nada que comprar: la app
             se prueba sin que nadie le ofrezca un plan. ── */}
        {/* Nombre y usuario: con eso te encuentran para colaborar. */}
        {FUNCIONES.colaboraciones && isConnected && puedeColaborar(connectedUser) ? <SeccionPerfil /> : null}
        {FUNCIONES.compras && isConnected && /^beta$/i.test(connectedUser?.user_type || '') ? <SeccionPlan /> : null}
        {FUNCIONES.uso ? <SeccionUso /> : null}
        {/* Lo mismo que tocar el ojo en cada post, sin tocarlo. */}
        <SeccionAnalisisAutomatico />
        {/* Qué etiqueta el servidor solo; sin detectores para la cuenta, no aparece. */}
        <SeccionEtiquetasAutomaticas />
        {/* Qué cambió en cada versión. Vacío hasta que haya entradas. */}
        <SeccionChangelog />

        {/* ── FAQ ── */}
        <View style={{ marginBottom: 8 }}>
          <Text style={{ fontSize: 12, color: INK.meta, fontWeight: '700', letterSpacing: 0.5, marginBottom: 12 }}>
            PREGUNTAS FRECUENTES
          </Text>

          <FaqItem question="¿Qué es el Portal Web?">
            <Text style={{ fontSize: 14, color: INK.body, lineHeight: 22, marginTop: 12 }}>
              Es una herramienta en estado de prueba cerrada para periodistas y comunicadores.
            </Text>
            <Text style={{ fontSize: 14, color: INK.body, lineHeight: 22, marginTop: 8 }}>
              Si deseas acceso, no dudes en contactarnos y contarnos por qué te gustaría colaborar con nuestro proyecto.
            </Text>
            <TouchableOpacity
              onPress={() => Linking.openURL('mailto:contacto@standatpd.com?subject=Solicitud%20de%20acceso%20al%20Portal%20Web')}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                marginTop: 16,
                backgroundColor: ACCENT.neutral.tint,
                borderRadius: 10,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderWidth: 1,
                borderColor: 'rgba(28,43,34,0.12)',
                alignSelf: 'flex-start',
              }}
            >
              <Mail size={14} color={INK.title} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: INK.title, marginLeft: 7 }}>
                contacto@standatpd.com
              </Text>
            </TouchableOpacity>
          </FaqItem>

          <View style={{ marginTop: 10 }}>
            <FaqItem question="¿Cómo puedo crear una cuenta?">
              <Text style={{ fontSize: 14, color: INK.body, lineHeight: 22, marginTop: 12 }}>
                Vizta es de acceso completamente gratuito y no requiere cuenta para usar la aplicación.
              </Text>
              <Text style={{ fontSize: 14, color: INK.body, lineHeight: 22, marginTop: 8 }}>
                El Portal Web — herramienta avanzada para periodistas y comunicadores — funciona por invitación. Sin embargo, cualquier usuario puede registrarse y solicitar acceso desde nuestro sitio web.
              </Text>
              <TouchableOpacity
                onPress={() => Linking.openURL('https://jornal.standatpd.com')}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginTop: 16,
                  backgroundColor: ACCENT.neutral.tint,
                  borderRadius: 10,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderWidth: 1,
                  borderColor: 'rgba(28,43,34,0.12)',
                  alignSelf: 'flex-start',
                }}
              >
                <Globe size={14} color={INK.title} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: INK.title, marginLeft: 7 }}>
                  jornal.standatpd.com
                </Text>
              </TouchableOpacity>
            </FaqItem>
          </View>
        </View>

        {/* ── Legal ── */}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <TouchableOpacity
            onPress={() => setShowTermsModal(true)}
            activeOpacity={0.7}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 14,
              borderRadius: 14,
              backgroundColor: 'rgba(255,255,255,0.55)',
              borderWidth: 1,
              borderColor: 'rgba(28,43,34,0.09)',
            }}
          >
            <FileText size={14} color={INK.meta} />
            <Text style={{ fontSize: 12, fontWeight: '600', color: INK.body, marginLeft: 7 }}>
              Términos y Condiciones
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setShowPrivacyModal(true)}
            activeOpacity={0.7}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 14,
              borderRadius: 14,
              backgroundColor: 'rgba(255,255,255,0.55)',
              borderWidth: 1,
              borderColor: 'rgba(28,43,34,0.09)',
            }}
          >
            <Text style={{ fontSize: 14 }}>🔒</Text>
            <Text style={{ fontSize: 12, fontWeight: '600', color: INK.body, marginLeft: 7 }}>
              Privacidad
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── Apoyo ── */}
        <TouchableOpacity
          onPress={() => setShowSupportModal(true)}
          activeOpacity={0.7}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 10,
            paddingVertical: 14,
            borderRadius: 14,
            backgroundColor: ACCENT.pink.tint,
            borderWidth: 1,
            borderColor: 'rgba(219,39,119,0.18)',
          }}
        >
          <Heart size={14} color={ACCENT.pink.ink} />
          <Text style={{ fontSize: 12, fontWeight: '600', color: ACCENT.pink.ink, marginLeft: 7 }}>
            Apoyo
          </Text>
        </TouchableOpacity>

      </ScrollView>
    </View>
  );
}
