import React, { useState } from 'react';
import { SafeAreaView } from 'react-native';
import Arrival, { type Action } from './mobile/src/startup/Arrival';
import Network from './mobile/src/access/Network';

export default function App() {
  const [entry, setEntry] = useState<Action | null>(null);
  return <SafeAreaView style={{ flex: 1, backgroundColor: '#f5f2eb' }}>
    {entry ? <Network entrance={entry} back={() => setEntry(null)} /> : <Arrival onAction={setEntry} />}
  </SafeAreaView>;
}
