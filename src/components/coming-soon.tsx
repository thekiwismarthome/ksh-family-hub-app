import { View } from 'react-native';
import { Body, Card, Screen, Title } from './ui';

/** A part of the hub that is built in a later stage. */
export function ComingSoon({ title, what, back }: { title: string; what: string; back?: () => void }) {
  return (
    <Screen title={title} back={back}>
      <View style={{ padding: 16 }}>
        <Card style={{ gap: 8 }}>
          <Title>Coming soon</Title>
          <Body muted>{what}</Body>
        </Card>
      </View>
    </Screen>
  );
}
