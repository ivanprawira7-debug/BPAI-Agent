import { AuthPage } from "@/components/auth/AuthPage";

export default function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return <AuthPage mode="login" searchParams={searchParams} />;
}
