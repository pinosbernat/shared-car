import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { texts } from '../content/texts';
import './page.css';

/** Inside the page, so that it works in any folder. */
const icon = `data:image/svg+xml,${encodeURIComponent(
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#143d37" d="M0 0h24v24H0z"/><path fill="#f7c548" d="M0 0h7v13H0z"/><path fill="#ef9068" d="M7 0h10v13H7z"/><path fill="#bccac8" d="M17 0h7v13h-7z"/></svg>`,
)}`;

export const metadata: Metadata = {
	title: texts.title,
	description: texts.description,
	icons: { icon },
};
export const viewport: Viewport = { themeColor: '#f3f0da' };

export default function Layout({ children }: { children: ReactNode }) {
	return (
		<html lang="en">
			<body>{children}</body>
		</html>
	);
}
