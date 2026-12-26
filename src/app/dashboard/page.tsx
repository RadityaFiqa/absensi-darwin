import { redirect } from 'next/navigation';

// The dashboard home lives at "/"; /dashboard only groups its sub-pages.
export default function DashboardIndex() {
  redirect('/');
}
