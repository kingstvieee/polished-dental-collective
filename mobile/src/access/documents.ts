import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export async function pickCredential() {
  const selected = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf', copyToCacheDirectory: true, base64: false,
  });
  if (selected.canceled) return null;
  const item = selected.assets[0];
  if (Platform.OS === 'web') {
    if (!item.file || item.file.size > 10 * 1024 * 1024) throw Error('Choose a PDF up to 10 MB');
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(Error('Could not read PDF'));
      reader.readAsDataURL(item.file!);
    });
  }
  try {
    const file = await FileSystem.getInfoAsync(item.uri);
    if (!file.exists || file.size > 10 * 1024 * 1024) throw Error('Choose a PDF up to 10 MB');
    return await FileSystem.readAsStringAsync(item.uri, { encoding: FileSystem.EncodingType.Base64 });
  } finally {
    await FileSystem.deleteAsync(item.uri, { idempotent: true }).catch(() => {});
  }
}

export async function openCredential(document: string) {
  if (Platform.OS === 'web') {
    const bytes = Uint8Array.from(atob(document), char => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const link = globalThis.document.createElement('a');
    link.href = url;
    link.download = 'CYNDENTE-credential.pdf';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  if (!FileSystem.cacheDirectory || !await Sharing.isAvailableAsync()) throw Error('PDF viewer unavailable');
  const path = FileSystem.cacheDirectory + 'cyndente-credential-' + Date.now() + '.pdf';
  try {
    await FileSystem.writeAsStringAsync(path, document, { encoding: FileSystem.EncodingType.Base64 });
    await Sharing.shareAsync(path, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Open credential PDF' });
  } finally {
    await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});
  }
}
