import React from 'react';
import { View, Text } from 'react-native';
import { Button, Header, styles } from '../access/Controls';

const plans = [
  { id: 'essential', price: 50, scope: '1 post' },
  { id: 'enhanced', price: 110, scope: '2 posts' },
  { id: 'signature', price: 300, scope: '3 posts + 1 short recruitment video' },
];
export default function Packages({ checkout }: { checkout: (plan: string) => void }) {
  return <View style={{ gap: 12 }}>
    <Header>Dental office packages</Header>
    <Text>Approved recruiter access remains free.</Text>
    {plans.map(({ id, price, scope }) => <View key={id} style={styles.card}>
      <Text>CAD ${price}/month</Text><Text>{scope}</Text>
      <Button label={`Subscribe for CAD $${price}/month`} onPress={() => checkout(id)} />
    </View>)}
  </View>;
}
