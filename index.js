import 'expo-router/entry';
// Defines the background check for new versions. It has to be loaded here, with the entry, so that Android can run it with no screen showing.
import './src/data/update-notice';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { widgetTaskHandler } from './src/widget/task-handler';

registerWidgetTaskHandler(widgetTaskHandler);
