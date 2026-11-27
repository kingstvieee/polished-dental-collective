import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { Button, Header, Input, styles } from '../access/Controls';
import { openCredential } from '../access/documents';
import type { Request } from '../access/api';

export type Review = {
  id: string; profile: Record<string, string>; status: string; kind: string;
  credential_id?: string; verified_at?: string;
};
type Run = (action: () => Promise<void>) => void;
const decisions = [['approved', 'Approve'], ['moreInformation', 'Request more information'],
  ['declined', 'Decline'], ['revoked', 'Revoke']] as const;

function Record({ item, request, run, refresh }: { item: Review; request: Request; run: Run; refresh: () => Promise<void> }) {
  const [reason, setReason] = useState('');
  return <View style={styles.card}>
    <Text>{item.profile.practice ?? item.profile.name} · {item.kind} · {item.status}</Text>
    {Object.entries(item.profile).map(([name, value]) => <Text key={name}>{name} · {value}</Text>)}
    {item.credential_id && <Button label="Open private credential PDF" onPress={() => run(async () => {
      const data = await request<{ document: string }>('/credentials/read', { id: item.credential_id });
      await openCredential(data.document);
    })} />}
    {item.credential_id && !item.verified_at && <Button label="Confirm credential verified" onPress={() => run(async () => {
      await request('/owner/verify', { memberId: item.id, documentId: item.credential_id });
      await refresh();
    })} />}
    {item.verified_at && <Text>Credential verified</Text>}
    <Input label="Decision reason" value={reason} onChangeText={setReason} />
    {decisions.filter(([status]) => status !== 'approved' || item.verified_at).map(([decision, label]) =>
      <Button key={decision} label={label} onPress={() => run(async () => {
        await request('/owner/decision', { memberId: item.id, decision, reason });
        setReason('');
        await refresh();
      })} />)}
  </View>;
}

export default function ReviewInbox({ records, ...props }: { records: Review[]; request: Request; run: Run; refresh: () => Promise<void> }) {
  return <View style={{ gap: 12 }}>
    <Header>Private owner review inbox</Header>
    {records.length === 0 && <Text>No registrations to review.</Text>}
    {records.map(item => <Record key={item.id} item={item} {...props} />)}
  </View>;
}
