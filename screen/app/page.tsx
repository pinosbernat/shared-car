import { Page } from '../components/page';
import { readSources } from '../lib/migrations';

export default async function Home() {
	return <Page sources={await readSources()} />;
}
