import { Navbar } from "@/components/Navbar";
import { InstructorHeatmap } from "@/components/InstructorHeatmap";

export default function InstructorDashboardPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#0B0F17]">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <InstructorHeatmap />
      </main>
    </div>
  );
}
