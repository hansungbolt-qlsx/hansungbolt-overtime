import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth-server';
import DashboardHeader from '@/components/DashboardHeader';
import LineKiemKeView from '@/components/LineKiemKeView';
import TaiBanMoi from '@/components/TaiBanMoi';
import { canKiemKeLine } from '@/lib/line-kk';

// Kiểm kê Line (anh Hữu 30/12/2026): tài khoản qlsx là admin nên vào ở đây; anh Cường vào tab "Kiểm kê Line" ở /register.
export default async function KiemKeLinePage() {
  const session = await getSession();
  if (!session) redirect('/login');
  if (!canKiemKeLine(session)) redirect(session.role === 'admin' ? '/dashboard' : '/register');

  return (
    <main className="min-h-screen bg-brand-pattern p-3 md:p-8">
      <TaiBanMoi />
      <div className="max-w-3xl mx-auto">
        <DashboardHeader fullName={session.fullName} active="line_kk" username={session.username} />
        <div className="max-w-lg mx-auto"><LineKiemKeView /></div>
      </div>
    </main>
  );
}
