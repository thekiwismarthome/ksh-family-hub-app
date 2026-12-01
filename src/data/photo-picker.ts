// Choosing a picture of someone: from the phone's photos (which includes cloud photo apps) or the camera, cut square and made small.
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { PHOTO_SIZE, photoData } from '@/core/pictures';

/** The picture as a small data: address, or null if the person changed their mind. Throws with words to show if it cannot be done. */
export async function choosePhoto(from: 'library' | 'camera'): Promise<string | null> {
  if (from === 'camera') {
    const allowed = await ImagePicker.requestCameraPermissionsAsync();
    if (!allowed.granted) throw new Error('The app is not allowed to use the camera. You can allow it in the phone’s settings.');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
  const result = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const side = Math.min(asset.width, asset.height);
  const rendered = await ImageManipulator.manipulate(asset.uri)
    .crop({ originX: Math.floor((asset.width - side) / 2), originY: Math.floor((asset.height - side) / 2), width: side, height: side })
    .resize({ width: PHOTO_SIZE, height: PHOTO_SIZE })
    .renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
  const photo = photoData(saved.base64);
  if (!photo) throw new Error('That picture could not be used. Try another one.');
  return photo;
}
