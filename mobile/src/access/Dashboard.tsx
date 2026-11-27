import React, { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import Packages from '../employer/Packages';
import { Button, Header, Input, openHttps, styles } from './Controls';
import type { Request } from './api';

export type Kind = 'professional' | 'employer';
type Details = { title: string; profession: string; city: string; description: string; video?: string };
type Job = { id: string; details: Details; active?: boolean };
type Application = { id?: string; job_id?: string; title: string; stage: string; name?: string; profession?: string };
type Match = { id: string; profession: string; city: string; skills?: string[] };
export type DashboardData = {
  jobs: Job[]; applications: Application[];
  profile?: { city?: string; skills?: string[]; discoverable: boolean };
  subscription?: { plan: string | null; paid_until: string; posts: number; videos: number; manageable: boolean } | null;
};
type Props = {
  data: DashboardData; request: Request; run: (action: () => Promise<void>) => void; refresh: () => Promise<void>;
};
const fields = [['title', 'Job title'], ['profession', 'Profession'], ['city', 'City'],
  ['description', 'Description'], ['video', 'Recruitment video HTTPS URL (optional)']] as const;

function JobCard({ job, children, run }: { job: Job; children?: React.ReactNode; run: Props['run'] }) {
  return <View style={styles.card}>
    <Text>{job.details.title}</Text>
    <Text>{job.details.profession} · {job.details.city}{job.active === false ? ' · Closed' : ''}</Text>
    <Text>{job.details.description}</Text>
    {job.details.video && <Button label="Open recruitment video" onPress={() => run(() => openHttps(job.details.video!))} />}
    {children}
  </View>;
}

function Professional({ data, request, run, refresh }: Props) {
  const [city, setCity] = useState(data.profile?.city ?? '');
  const [skills, setSkills] = useState(data.profile?.skills?.join(', ') ?? '');
  const [discoverable, setDiscoverable] = useState(data.profile?.discoverable ?? false);
  return <>
    <Header>Professional dashboard</Header>
    <View style={styles.card}>
      <Input label="City" value={city} onChangeText={setCity} />
      <Input label="Skills, separated by commas" value={skills} onChangeText={setSkills} />
      <Text>Allow approved employers to match my profession, city and skills</Text>
      <Switch accessibilityLabel="Candidate matching visibility" value={discoverable} onValueChange={setDiscoverable} />
      <Button label="Save candidate preferences" onPress={() => run(async () => {
        await request('/professional/availability', { city, skills, discoverable });
        await refresh();
      })} />
    </View>
    <Header>Open listings</Header>
    {data.jobs.length === 0 && <Text>No open listings.</Text>}
    {data.jobs.map(job => <JobCard key={job.id} job={job} run={run}>
      {!data.applications.some(application => application.job_id === job.id) &&
        <Button label="Apply" onPress={() => run(async () => { await request('/jobs/apply', { id: job.id }); await refresh(); })} />}
    </JobCard>)}
    <Header>My applications</Header>
    {data.applications.length === 0 && <Text>No applications submitted.</Text>}
    {data.applications.map(application => <Text key={application.job_id}>{application.title} · {application.stage}</Text>)}
  </>;
}

function Employer({ data, request, run, refresh }: Props) {
  const [details, setDetails] = useState<Partial<Details>>({});
  const [matches, setMatches] = useState<{ job: string; candidates: Match[] }>();
  const bill = (path: string, body: object) => run(async () => openHttps((await request<{ url: string }>(path, body)).url));
  return <>
    <Header>Employer dashboard</Header>
    {data.subscription?.plan && <Text>{data.subscription.plan} · {data.subscription.posts} posts used · {data.subscription.videos} videos used</Text>}
    {data.subscription?.manageable && <Button label="Manage subscription" onPress={() => bill('/billing/portal', {})} />}
    {!data.subscription?.plan && <Packages checkout={plan => bill('/billing/checkout', { plan })} />}
    <View style={styles.card}>
      <Header>Publish a listing</Header>
      {fields.map(([field, label]) => <Input key={field} label={label} value={details[field] ?? ''}
        onChangeText={value => setDetails(current => ({ ...current, [field]: value }))} />)}
      <Button label="Publish listing" onPress={() => run(async () => {
        await request('/jobs', details); setDetails({}); await refresh();
      })} />
    </View>
    <Header>My listings</Header>
    {data.jobs.length === 0 && <Text>No listings published.</Text>}
    {data.jobs.map(job => <JobCard key={job.id} job={job} run={run}>
      {job.active && <Button label="Close listing" onPress={() => run(async () => {
        await request('/jobs/close', { id: job.id }); await refresh();
      })} />}
      <Button label="Find matching candidates" onPress={() => run(async () => {
        setMatches({ job: job.id, candidates: await request<Match[]>('/jobs/matches', { id: job.id }) });
      })} />
      {matches?.job === job.id && (matches.candidates.length
        ? matches.candidates.map(candidate => <Text key={candidate.id}>{candidate.profession} · {candidate.city} · {candidate.skills?.join(', ')}</Text>)
        : <Text>No opted-in candidates match.</Text>)}
    </JobCard>)}
    <Header>Applications</Header>
    {data.applications.length === 0 && <Text>No applications received.</Text>}
    {data.applications.map(item => <View key={item.id} style={styles.card}>
      <Text>{item.title} · {item.name} · {item.profession} · {item.stage}</Text>
      {['reviewing', 'shortlisted', 'declined', 'hired'].filter(stage => stage !== item.stage).map(stage =>
        <Button key={stage} label={`Set stage to ${stage}`} onPress={() => run(async () => {
          await request('/applications/stage', { id: item.id, stage }); await refresh();
        })} />)}
    </View>)}
  </>;
}
export default function Dashboard({ kind, ...props }: Props & { kind: Kind }) {
  return kind === 'professional' ? <Professional {...props} /> : <Employer {...props} />;
}
