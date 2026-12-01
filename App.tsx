import React, { useState } from 'react';
import { View, StatusBar } from 'react-native';
import Arrival, { type Action } from './mobile/src/startup/Arrival';
import Network from './mobile/src/access/Network';

export default function App() {
  const [entry, setEntry] = useState<Action | null>(null);
  return <View style={{ flex: 1, backgroundColor: entry ? '#E8D6C2' : '#1A1A1A' }}>
    <StatusBar hidden={!entry} />
    {entry ? <Network entrance={entry} back={() => setEntry(null)} /> : <Arrival onAction={setEntry} />}
  </View>;
}
