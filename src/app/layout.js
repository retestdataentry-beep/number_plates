import './globals.css';
import AppShell from '@/components/AppShell';

export const metadata = {
  title: 'Number Plates Manager',
  description: 'Test ride number plate allocation, tracking, and history management backed by Google Sheets.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
