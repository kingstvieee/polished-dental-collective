import React, { useCallback, useRef, useState } from 'react';
import { ImageBackground, ScrollView, Text, View, StyleSheet } from 'react-native';
const atrium = require('../startup/assets/CYNDENTE_Atrium.jpg');
import type { Action } from '../startup/Arrival';
import ReviewInbox, { type Review } from '../owner/ReviewInbox';
import Dashboard, { type DashboardData, type Kind } from './Dashboard';
import Registration from './Registration';
import { apiRequest, type Request } from './api';
import { Button, Header, Input, styles } from './Controls';
import { pickCredential } from './documents';

type Account = { kind?: Kind; status?: string; role: string; keyVerified: boolean; email: string };
const base = process.env.EXPO_PUBLIC_CYNDENTE_API_URL ?? '';

export default function Network({ entrance, back }: { entrance: Action; back: () => void }) {
  const kind: Kind = ['request-key', 'employer-signin'].includes(entrance) ? 'employer' : 'professional';
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [token, setToken] = useState('');
  const [account, setAccount] = useState<Account>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardData>();
  const [reviews, setReviews] = useState<Review[]>([]);
  const lock = useRef(false);
  const request: Request = useCallback((path, body) => apiRequest(base, path, token, body), [token]);

  async function refresh(using = request) {
    let member: Account;
    try {
      member = await using<Account>('/me');
    } catch (error) {
      setAccount(undefined);
      setDashboard(undefined);
      setReviews([]);
      throw error;
    }
    setAccount(member);
    if (member.role === 'owner') setReviews(await using<Review[]>('/owner/inbox'));
    else if (member.status === 'approved' && (member.kind === 'professional' || member.keyVerified)) {
      setDashboard(await using<DashboardData>('/dashboard'));
    } else setDashboard(undefined);
  }

  function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setStatus('');
    void action().catch(error => setStatus(error instanceof Error ? error.message : 'Request failed'))
      .finally(() => { lock.current = false; setBusy(false); });
  }

  return <ImageBackground source={atrium} resizeMode="cover" style={{ flex: 1 }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.screen, { paddingTop: 64, paddingBottom: 48 }]}>
    <View style={room.glass}>
    <Button label={token ? 'Sign out' : 'Return to entrance'} onPress={() => run(async () => {
      if (token) {
        try { await request('/auth/signout', {}); }
        finally { back(); }
      } else back();
    })} />
    {!token && <>
      <Header>{kind === 'employer' ? 'Employer access' : 'Professional access'}</Header>
      <Input label="Email address" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <Button label={sent ? 'Resend sign-in code' : 'Send sign-in code'} onPress={() => run(async () => {
        await request('/auth/request', { email }); setSent(true); setStatus('Check your email for a sign-in code.');
      })} />
      {sent && <>
        <Input label="Email sign-in code" autoCapitalize="none" autoCorrect={false} secureTextEntry value={code} onChangeText={setCode} />
        <Button label="Sign in" onPress={() => run(async () => {
          const response = await request<{ token: string }>('/auth/signin', { code: code.trim() });
          setToken(response.token);
          setCode('');
          await refresh((path, body) => apiRequest(base, path, response.token, body));
        })} />
      </>}
    </>}
    {token && <Button label="Refresh account" onPress={() => run(() => refresh())} />}
    {account && account.role === 'owner' && <ReviewInbox records={reviews} request={request} run={run} refresh={refresh} />}
    {account && account.role !== 'owner' && <>
      {!account.kind && <Registration kind={kind} onSubmit={profile => run(async () => {
        await request('/register', { kind, profile }); await refresh();
      })} />}
      {['pending', 'moreInformation'].includes(account.status ?? '') && <>
        <Header>{account.status === 'pending' ? 'Pending owner review' : 'More information required'}</Header>
        <Text>{account.kind === 'professional' ? 'Upload your professional credential as a PDF.' : 'Upload proof of hiring authority as a PDF.'}</Text>
        <Button label="Choose credential PDF" onPress={() => run(async () => {
          const document = await pickCredential();
          if (!document) return;
          await request('/credentials', { document });
          await refresh();
          setStatus('Credential submitted for review.');
        })} />
      </>}
      {['declined', 'revoked'].includes(account.status ?? '') && <Text>Network access is locked · {account.status}</Text>}
      {account.kind === 'employer' && account.status === 'approved' && !account.keyVerified && <>
        <Header>Employer access code</Header>
        <Input label="Employer access code" autoCapitalize="none" autoCorrect={false} secureTextEntry value={code} onChangeText={setCode} />
        <Button label="Unlock employer access" onPress={() => run(async () => {
          await request('/employer/unlock', { code: code.trim() }); setCode(''); await refresh();
        })} />
      </>}
      {dashboard && account.kind && <Dashboard kind={account.kind} data={dashboard} request={request} run={run} refresh={refresh} />}
    </>}
    <Text accessibilityLiveRegion="polite">{busy ? 'Working…' : status}</Text>
    </View>
  </ScrollView>
  </ImageBackground>;
}

const room = StyleSheet.create({ glass: { padding: 20, gap: 12, borderRadius: 28, borderWidth: 1, borderColor: '#FFF4E5', backgroundColor: 'rgba(255,248,239,0.88)' } });
