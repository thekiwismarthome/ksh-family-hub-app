import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { Linking, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Button, Title } from '@/components/ui';
import { useTheme } from '@/theme/theme';
import { Text } from '@/components/text';

const QR_WHY = "The camera is only used to read the QR code on the hub's settings page. Nothing is recorded.";

/** The camera, full screen, looking for a QR code (or, with `product`, a shop barcode). `onCode` runs once for each code
 *  it reads; Cancel or the back button closes it. */
export function QrScanner({ visible, onCode, onClose, hint, product }: { visible: boolean; onCode(text: string): void; onClose(): void; hint: string; product?: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, ask] = useCameraPermissions();
  const last = useRef<string>('');
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {permission?.granted ? (
          <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: product ? ['ean13', 'ean8', 'upc_a', 'upc_e'] : ['qr'] }}
            onBarcodeScanned={e => { if (e.data && e.data !== last.current) { last.current = e.data; onCode(e.data); } }} />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14, backgroundColor: t.bg }}>
            <MaterialCommunityIcons name="camera-outline" size={48} color={t.muted} />
            <Title>Camera needed</Title>
            <Body muted style={{ textAlign: 'center' }}>{product ? 'The camera is only used to read the barcode on a product. Nothing is recorded.' : QR_WHY}</Body>
            {permission && !permission.canAskAgain
              ? <Button label="Open the app's settings" onPress={() => { void Linking.openSettings(); }} />
              : <Button label="Allow the camera" onPress={() => { void ask(); }} />}
          </View>
        )}
        {permission?.granted ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: product ? 280 : 240, height: product ? 150 : 240, borderRadius: 24, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' }} />
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16, marginTop: 18, textAlign: 'center', paddingHorizontal: 30, textShadowColor: '#000', textShadowRadius: 6 }}>{hint}</Text>
          </View>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={() => { last.current = ''; onClose(); }}
          style={{ position: 'absolute', top: insets.top + 12, left: 14, width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
          <MaterialCommunityIcons name="close" size={28} color="#fff" />
        </Pressable>
      </View>
    </Modal>
  );
}
