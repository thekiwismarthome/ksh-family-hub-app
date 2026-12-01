import { useWindowDimensions } from 'react-native';

/** A tablet (or an unfolded phone): room for the side menu and the wider layouts, like the hub in Home Assistant. */
export function useWide(): boolean {
  const { width, height } = useWindowDimensions();
  return Math.min(width, height) >= 600;
}
