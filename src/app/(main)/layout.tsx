import { AppShell } from "@/components/AppShell";
import { MeProvider } from "@/components/MeProvider";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <MeProvider>
      <AppShell>{children}</AppShell>
    </MeProvider>
  );
}
