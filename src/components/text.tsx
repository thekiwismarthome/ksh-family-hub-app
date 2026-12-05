// Text and TextInput in the app's typeface: Inter 4.1 (SIL Open Font License, assets/fonts/), the same as the
// Family Hub in Home Assistant. Use these instead of the ones from 'react-native'.
//
// On Android the expo-font plugin (app.json) builds the font into the app as a family named "Inter" with every weight
// from 100 to 900 drawn from one variable file, so fontWeight works as usual. The file holds Latin letters, numbers
// and common symbols; emoji and other scripts come from the phone's own fonts.
import type { ComponentRef, Ref } from 'react';
import { Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from 'react-native';

export const FONT_FAMILY = 'Inter';
const base = { fontFamily: FONT_FAMILY } as const;

export function Text({ style, ...props }: TextProps & { ref?: Ref<ComponentRef<typeof RNText>> }) {
  return <RNText {...props} style={[base, style]} />;
}

export function TextInput({ style, ...props }: TextInputProps & { ref?: Ref<ComponentRef<typeof RNTextInput>> }) {
  return <RNTextInput {...props} style={[base, style]} />;
}
