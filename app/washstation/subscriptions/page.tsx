import { WashStationLayout } from '@/components/washstation/WashStationLayout';
import { SubscriptionsContent } from '@/components/washstation/pages/SubscriptionsContent';

export default function POSDashboard() {
  return (
    <WashStationLayout title="Subscriptions">
      <SubscriptionsContent />
    </WashStationLayout>
  );
}
