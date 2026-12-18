import "@/components/nps/nps.css";
import { GoalsPanel } from "@/components/money-tools/GoalsPanel";
import { MoneyToolsTabs } from "@/components/money-tools/MoneyToolsTabs";
import { PositionSizePanel } from "@/components/money-tools/PositionSizePanel";
import { RemindersPanel } from "@/components/money-tools/RemindersPanel";
import { ReportsPanel } from "@/components/money-tools/ReportsPanel";
import { TaxPanel } from "@/components/money-tools/TaxPanel";
import { PageHeader } from "@/components/PageHeader";
import { loadForSession } from "@/lib/auth/dal";
import { getMoneyToolsData } from "@/lib/money-tools/data";

export default async function MoneyToolsPage() {
  const [, d] = await loadForSession((me) => getMoneyToolsData(me.userId));
  return (
    <>
      <PageHeader title="Money Tools" subtitle="Goals, due dates, yearly tax summary, position size and one-tap reports" />
      <MoneyToolsTabs
        panels={{
          goals: <GoalsPanel goals={d.goals} profiles={d.profiles} available={d.goalsAvailable} today={d.today} />,
          reminders: <RemindersPanel reminders={d.reminders} profiles={d.profiles} available={d.remindersAvailable} today={d.today} />,
          tax: <TaxPanel years={d.tax} empty={d.taxEmpty} />,
          size: <PositionSizePanel />,
          reports: <ReportsPanel years={d.tax} />,
        }}
      />
    </>
  );
}
