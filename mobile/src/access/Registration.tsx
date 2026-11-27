import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Header, Input } from './Controls';

const labels = {
  name: 'Full name', profession: 'Profession', jurisdiction: 'Licensing jurisdiction',
  experience: 'Professional experience', practice: 'Practice name', address: 'Practice address',
  authority: 'Hiring authority',
};
export default function Registration({ kind, onSubmit }: {
  kind: 'professional' | 'employer';
  onSubmit: (data: Record<string, string>) => void;
}) {
  const fields = kind === 'professional' ? ['name', 'profession', 'jurisdiction', 'experience'] as const
    : ['practice', 'address', 'name', 'authority'] as const;
  const [data, setData] = useState<Record<string, string>>({});
  return <View style={{ gap: 12 }}>
    <Header>Request network access</Header>
    {fields.map(field => <Input key={field} label={labels[field]} value={data[field] ?? ''}
      onChangeText={value => setData(previous => ({ ...previous, [field]: value }))} />)}
    <Button label="Continue to credential submission" onPress={() => onSubmit(data)} />
  </View>;
}
